/**
 * levelExam.js — 📝 2027 코리언클릭 2단계: 레벨별 종합 시험 (순수 로직 · 브라우저/노드 공용)
 *
 * 6개 영역 × 20문항 = 120문항 (약 30~35분) · 외부 유료 API·AI 0원
 *   1) 단어 체크 (어휘량 추정)   — 4지선다 (verb_typing · wrong_sentence 은행)
 *   2) 그림·문장 타이핑          — 그림 낱말 + 문장 속 동사 타이핑 (image_word_typing · sentence_transform)
 *   3) 문장 나열                 — 문장 조각 순서 (sentence_order)
 *   4) 빈칸 채우기               — 4지선다 (fill_blank)
 *   5) 듣기 객관식               — TTS 로 듣고 4지선다 (listening)
 *   6) 말하기 따라 읽기          — 브라우저 음성인식 + 미지원 시 자기확인 (sentence_order 문장)
 *
 * · 고정 더미 금지: 시도(attempt)마다 seed 로 문제은행에서 새로 출제한다(같은 seed 면 같은 시험 → 이어 풀기 가능).
 * · 모든 객관식 문항은 정답이 정확히 1개가 되도록 만들고, 만들 때 검증한다.
 * · 채점: 120문항 → 100점 환산 → K1 입문 / K2 초급 / K3 초중급 / K4 중급 / K5 중상급 / K6 고급.
 *   통과 기준: 종합 60점 이상 (= K3 초중급 이상).
 *
 * 이 파일은 Firestore·브라우저에 의존하지 않는다(테스트에서 그대로 import).
 */
import {
  SPEECH_PASS_SCORE,
  extractTenseVerb,
  hashSeed,
  isOrderCorrect,
  isTypingCorrect,
  kstDay,
  mulberry32,
  normalizeAnswerText,
  speechSimilarity,
} from "./autoStudy.js";

export const EXAM_AREA_SIZE = 20;
export const EXAM_TOTAL = 120;
export const EXAM_MINUTES = 35;
export const EXAM_PASS_SCORE = 60;

export const EXAM_AREAS = [
  { id: "vocab", emoji: "📖", titleKey: "p16.levelExam.areaVocab", descKey: "p16.levelExam.areaVocabDesc" },
  { id: "typing", emoji: "⌨️", titleKey: "p16.levelExam.areaTyping", descKey: "p16.levelExam.areaTypingDesc" },
  { id: "order", emoji: "🧩", titleKey: "p16.levelExam.areaOrder", descKey: "p16.levelExam.areaOrderDesc" },
  { id: "blank", emoji: "✏️", titleKey: "p16.levelExam.areaBlank", descKey: "p16.levelExam.areaBlankDesc" },
  { id: "listening", emoji: "🎧", titleKey: "p16.levelExam.areaListening", descKey: "p16.levelExam.areaListeningDesc" },
  { id: "speak", emoji: "🎤", titleKey: "p16.levelExam.areaSpeak", descKey: "p16.levelExam.areaSpeakDesc" },
];

export const GRADE_BANDS = [
  { id: "K1", min: 0, max: 39, label: "입문", nameKey: "p16.levelExam.gradeK1" },
  { id: "K2", min: 40, max: 59, label: "초급", nameKey: "p16.levelExam.gradeK2" },
  { id: "K3", min: 60, max: 69, label: "초중급", nameKey: "p16.levelExam.gradeK3" },
  { id: "K4", min: 70, max: 79, label: "중급", nameKey: "p16.levelExam.gradeK4" },
  { id: "K5", min: 80, max: 89, label: "중상급", nameKey: "p16.levelExam.gradeK5" },
  { id: "K6", min: 90, max: 100, label: "고급", nameKey: "p16.levelExam.gradeK6" },
];

/** 100점 환산 점수 → K 등급 (K1~K6) */
export function gradeForScore(score100) {
  const s = Math.max(0, Math.min(100, Math.round(Number(score100) || 0)));
  const band = GRADE_BANDS.find((b) => s >= b.min && s <= b.max) || GRADE_BANDS[0];
  return { id: band.id, label: band.label, nameKey: band.nameKey, min: band.min, max: band.max, index: GRADE_BANDS.indexOf(band) };
}

export function isExamPassed(score100) {
  return (Number(score100) || 0) >= EXAM_PASS_SCORE;
}

/** 120문항 정답 수 → 100점 환산 */
export function score100Of(correct, total = EXAM_TOTAL) {
  if (!total) return 0;
  return Math.round((Number(correct) || 0) / total * 100);
}

/* ───────────── 시도(attempt) · seed ───────────── */

export function makeAttemptId(nowMs = Date.now(), rand = Math.random) {
  const t = Number(nowMs).toString(36);
  const r = Math.floor(rand() * 0xffffff).toString(36).padStart(4, "0");
  return `ex${t}${r}`;
}

/** 시도마다 다른 시험 — 같은 attemptId 면 언제든 같은 120문항이 다시 만들어진다(이어 풀기) */
export function examSeed(uid, attemptId) {
  return hashSeed(`level-exam|${uid || "guest"}|${attemptId || "0"}`);
}

/* ───────────── 유틸 ───────────── */

function shuffled(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function uniqBy(list, keyFn) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const k = keyFn(item);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

function fillBlankSentence(sentence, answer) {
  const s = String(sentence || "").trim();
  const a = String(answer || "").trim();
  if (!a) return s;
  const i = s.indexOf(a);
  if (i < 0) return s;
  return `${s.slice(0, i)}___${s.slice(i + a.length)}`;
}

/* ───────────── 영역별 문제 만들기 ───────────── */

/** 1) 단어 체크 — 4지선다 어휘 (영어 뜻 → 한국어 단어 / 뜻·발음 → 바른 낱말). 정답 정확히 1개. */
export function buildVocabQuestions({ verbRows = [], wrongRows = [], rnd, count = EXAM_AREA_SIZE }) {
  const half = Math.ceil(count / 2);
  const out = [];

  // (a) verb_typing: "to speak" → 한국어 동사 (보기 4개 = 정답 1 + 다른 동사 3)
  const verbs = uniqBy(
    (verbRows || []).filter((r) => r && r.verb_prompt && r.answer && String(r.answer).trim()),
    (r) => String(r.answer).trim()
  );
  const verbPool = shuffled(verbs, rnd);
  const verbAnswers = verbs.map((r) => String(r.answer).trim());
  for (const row of verbPool) {
    if (out.length >= half) break;
    const answer = String(row.answer).trim();
    const distractors = shuffled(
      uniqBy(verbAnswers.filter((a) => normalizeAnswerText(a) !== normalizeAnswerText(answer)), (a) => a),
      rnd
    ).slice(0, 3);
    if (distractors.length < 3) continue;
    const options = shuffled([answer, ...distractors], rnd);
    if (options.filter((o) => normalizeAnswerText(o) === normalizeAnswerText(answer)).length !== 1) continue;
    out.push({
      id: `vocab:verb:${row.code || answer}`,
      area: "vocab",
      type: "choice",
      sub: "vocab_verb",
      prompt: String(row.verb_prompt).trim(),
      options,
      answer,
      meaning: "",
      hint: "",
    });
  }

  // (b) wrong_sentence: 뜻·발음 설명 → 바른 한국어 낱말 (보기 4개, 정답 정확히 1개인 행만)
  const wsPool = shuffled(
    (wrongRows || []).filter((r) => {
      if (!r || !r.instruction || !r.corrected_sentence || !Array.isArray(r.options) || r.options.length !== 4) return false;
      const opts = r.options.map((o) => normalizeAnswerText(o));
      if (new Set(opts).size !== 4) return false;
      return opts.filter((o) => o === normalizeAnswerText(r.corrected_sentence)).length === 1;
    }),
    rnd
  );
  for (const row of wsPool) {
    if (out.length >= count) break;
    out.push({
      id: `vocab:ws:${row.code || row.corrected_sentence}`,
      area: "vocab",
      type: "choice",
      sub: "vocab_word",
      prompt: String(row.instruction).trim(),
      options: shuffled(row.options.map((o) => String(o)), rnd),
      answer: String(row.corrected_sentence).trim(),
      meaning: String(row.translation || ""),
      hint: "",
    });
  }

  return out.slice(0, count);
}

/** 2) 그림·문장 타이핑 — 그림 낱말 10 + 문장 속 동사(현재·과거·미래) 10 */
export function buildTypingQuestions({ imageRows = [], transformRows = [], rnd, count = EXAM_AREA_SIZE }) {
  const half = Math.ceil(count / 2);
  const out = [];

  // (a) 그림 낱말 타이핑 — 서로 다른 그림에서 하나씩
  const imgPool = uniqBy(
    (imageRows || []).filter((r) => r && r.image_url && Array.isArray(r.words) && r.words.length),
    (r) => r.question_code || r.common_image_key || r.image_url
  );
  for (const row of shuffled(imgPool, rnd)) {
    if (out.length >= half) break;
    const words = row.words.map((w) => String(w || "").trim()).filter(Boolean);
    if (!words.length) continue;
    const word = words[Math.floor(rnd() * words.length)];
    if (!word) continue;
    const aliases = row.aliases && Array.isArray(row.aliases[word]) ? row.aliases[word] : [];
    const others = shuffled(words.filter((w) => w !== word), rnd).slice(0, Math.min(3, Math.max(0, words.length - 1)));
    out.push({
      id: `typing:img:${row.question_code || row.common_image_key}:${word}`,
      area: "typing",
      type: "typing",
      sub: "picture",
      imageUrl: row.image_url,
      prompt: "",
      answer: word,
      accepted: [word, ...aliases],
      hintWords: shuffled([word, ...others], rnd),
      meaning: "",
      hint: "",
    });
  }

  // (b) 문장 속 동사 타이핑 — sentence_transform (현재·과거·미래를 돌아가며)
  const rows = (transformRows || []).filter((r) => r && r.current && r.past && r.future);
  const tenses = ["current", "past", "future"];
  const pool = shuffled(rows, rnd);
  let t = 0;
  for (const row of pool) {
    if (out.length >= count) break;
    const tense = tenses[t % 3];
    const full = String(row[tense] || "").trim();
    const answer = extractTenseVerb(full);
    if (!answer || !full.endsWith(answer)) continue;
    t += 1;
    out.push({
      id: `typing:tense:${row.code || row.base}:${tense}`,
      area: "typing",
      type: "typing",
      sub: "sentence",
      tense,
      prompt: fillBlankSentence(full, answer),
      answer,
      accepted: [answer, answer.replace(/\s+/g, "")],
      hint: String(row.base || ""),
      meaning: String(row[`${tense}_en`] || row.base_en || ""),
      full,
    });
  }

  return shuffled(out, rnd).slice(0, count);
}

/** 3) 문장 나열 — sentence_order (조각 3개 이상) */
export function buildOrderQuestions({ orderRows = [], rnd, count = EXAM_AREA_SIZE, excludeIds = [] }) {
  const exclude = new Set(excludeIds || []);
  const pool = shuffled(
    (orderRows || []).filter((r) => r && r.answer && Array.isArray(r.correctOrder) && r.correctOrder.length >= 3),
    rnd
  );
  const out = [];
  for (const row of pool) {
    if (out.length >= count) break;
    const id = `order:${row.code || row.answer}`;
    if (exclude.has(id)) continue;
    const correct = row.correctOrder.map((x) => String(x));
    let chips = shuffled(correct, rnd);
    if (chips.join("|") === correct.join("|")) chips = [...chips.slice(1), chips[0]];
    out.push({
      id,
      area: "order",
      type: "order",
      prompt: "",
      tokens: chips,
      correctOrder: correct,
      answer: String(row.answer),
      acceptedAnswers: Array.isArray(row.accepted_answers) ? row.accepted_answers : [],
      meaning: String(row.meaning || ""),
    });
  }
  return out;
}

/** 4) 빈칸 채우기 — fill_blank (문장의 정답 자리를 ___ 로 비우고 4지선다) */
export function buildBlankQuestions({ fillRows = [], rnd, count = EXAM_AREA_SIZE }) {
  const pool = shuffled(
    (fillRows || []).filter((r) => {
      if (!r || !r.sentence || !r.key || !Array.isArray(r.wrongs) || r.wrongs.length < 3) return false;
      if (!String(r.sentence).includes(String(r.key))) return false;
      const opts = [r.key, ...r.wrongs.slice(0, 3)].map((o) => normalizeAnswerText(o));
      return new Set(opts).size === 4;
    }),
    rnd
  );
  const out = [];
  for (const row of pool) {
    if (out.length >= count) break;
    out.push({
      id: `blank:${row.code || row.sentence}`,
      area: "blank",
      type: "choice",
      sub: "blank",
      prompt: fillBlankSentence(row.sentence, row.key),
      sentence: String(row.sentence),
      options: shuffled([row.key, ...row.wrongs.slice(0, 3)].map((o) => String(o)), rnd),
      answer: String(row.key),
      meaning: String(row.meaning || ""),
      hint: String(row.hint || ""),
    });
  }
  return out;
}

/** 5) 듣기 객관식 — listening (TTS 로 들려주고 4지선다, 정답은 들려준 말) */
export function buildListeningQuestions({ listenRows = [], rnd, count = EXAM_AREA_SIZE }) {
  const pool = shuffled(
    (listenRows || []).filter((r) => {
      if (!r || !r.sentence || !Array.isArray(r.options) || r.options.length !== 4) return false;
      const opts = r.options.map((o) => normalizeAnswerText(o));
      if (new Set(opts).size !== 4) return false;
      return opts.filter((o) => o === normalizeAnswerText(r.sentence)).length === 1;
    }),
    rnd
  );
  const seen = new Set();
  const out = [];
  for (const row of pool) {
    if (out.length >= count) break;
    const s = String(row.sentence).trim();
    if (seen.has(normalizeAnswerText(s))) continue;
    seen.add(normalizeAnswerText(s));
    out.push({
      id: `listen:${row.code || s}`,
      area: "listening",
      type: "listening",
      prompt: "",
      sentence: s,
      options: shuffled(row.options.map((o) => String(o)), rnd),
      answer: s,
      meaning: String(row.meaning || ""),
      hint: "",
    });
  }
  return out;
}

/** 6) 말하기 따라 읽기 — 문장 나열 은행의 자연스러운 문장 (문장 나열과 겹치지 않게) */
export function buildSpeakQuestions({ orderRows = [], rnd, count = EXAM_AREA_SIZE, excludeSentences = [] }) {
  const exclude = new Set((excludeSentences || []).map((s) => normalizeAnswerText(s)));
  const pool = shuffled(
    (orderRows || []).filter((r) => {
      if (!r || !r.answer) return false;
      const len = String(r.answer).trim().length;
      return len >= 6 && len <= 42;
    }),
    rnd
  );
  const seen = new Set();
  const out = [];
  for (const row of pool) {
    if (out.length >= count) break;
    const sentence = String(row.answer).trim();
    const key = normalizeAnswerText(sentence);
    if (seen.has(key) || exclude.has(key)) continue;
    seen.add(key);
    out.push({
      id: `speak:${row.code || sentence}`,
      area: "speak",
      type: "speak",
      sentence,
      meaning: String(row.meaning || ""),
    });
  }
  return out;
}

/* ───────────── 120문항 시험 한 벌 ───────────── */

/**
 * @param {object} args { level: 'beginner'|'intermediate', seed:number, banks }
 *   banks = { vbBeginner, vbIntermediate, wsBeginner, wsIntermediate, iwBeginner,
 *             stBeginner, stIntermediate, soBeginner, soIntermediate,
 *             fbBeginner, fbIntermediate, lsBeginner, lsIntermediate }
 */
export function buildLevelExam({ level = "beginner", seed = 1, banks = {} } = {}) {
  const lvl = level === "intermediate" ? "intermediate" : "beginner";
  const rnd = mulberry32((hashSeed(`level-exam-bank|${seed}`) ^ (lvl === "intermediate" ? 0x9e3779b9 : 0)) >>> 0);

  // 중급은 중급 은행(문항이 충분하면 중급만), 부족하면 초급으로 채운다.
  const pick = (intRows, begRows, need = EXAM_AREA_SIZE * 2) => {
    const a = Array.isArray(intRows) ? intRows : [];
    const b = Array.isArray(begRows) ? begRows : [];
    if (lvl === "intermediate") return a.length >= need ? a : [...a, ...b];
    return b;
  };

  const vocab = buildVocabQuestions({
    verbRows: pick(banks.vbIntermediate, banks.vbBeginner),
    wrongRows: pick(banks.wsIntermediate, banks.wsBeginner),
    rnd,
  });
  const typing = buildTypingQuestions({
    imageRows: banks.iwBeginner || [],
    transformRows: pick(banks.stIntermediate, banks.stBeginner),
    rnd,
  });
  const orderRows = pick(banks.soIntermediate, banks.soBeginner);
  const order = buildOrderQuestions({ orderRows, rnd });
  const usedSentences = order.map((q) => q.answer);
  const blank = buildBlankQuestions({
    fillRows: pick(banks.fbIntermediate, banks.fbBeginner),
    rnd,
  });
  const listening = buildListeningQuestions({
    listenRows: pick(banks.lsIntermediate, banks.lsBeginner),
    rnd,
  });
  const speak = buildSpeakQuestions({ orderRows, rnd, excludeSentences: usedSentences });

  const areas = [
    { id: "vocab", questions: vocab },
    { id: "typing", questions: typing },
    { id: "order", questions: order },
    { id: "blank", questions: blank },
    { id: "listening", questions: listening },
    { id: "speak", questions: speak },
  ].map((a) => ({
    ...a,
    meta: EXAM_AREAS.find((m) => m.id === a.id),
    expected: EXAM_AREA_SIZE,
  }));

  let no = 0;
  areas.forEach((a) => {
    a.questions = a.questions.map((q) => ({ ...q, area: a.id, no: no++ }));
  });

  return {
    level: lvl,
    seed,
    total: no,
    areas,
  };
}

/** 120문항을 한 줄로 펼친 배열 (번호 = index) */
export function flattenExam(exam) {
  return (exam?.areas || []).flatMap((a) => a.questions || []);
}

/* ───────────── 채점 ───────────── */

/** 객관식·듣기·빈칸(choice) 판정 — 정답 텍스트와 같은지(공백·기호 무시) */
export function isChoiceQCorrect(q, choice) {
  if (!q || choice == null) return false;
  return normalizeAnswerText(choice) === normalizeAnswerText(q.answer) && normalizeAnswerText(choice) !== "";
}

/**
 * 문항 하나 채점.
 * @param {object} q 문항
 * @param {any} value 학생 응답
 *   choice/listening → 보기 문자열
 *   typing → 입력 문자열
 *   order → 고른 조각 배열
 *   speak → { mode:'mic', heard:'…' } | { mode:'self' }
 */
export function gradeQuestion(q, value) {
  if (!q || value == null) return false;
  if (q.type === "choice" || q.type === "listening") return isChoiceQCorrect(q, value);
  if (q.type === "typing") return isTypingCorrect(value, q.accepted && q.accepted.length ? q.accepted : [q.answer]);
  if (q.type === "order") return isOrderCorrect(Array.isArray(value) ? value : [], q);
  if (q.type === "speak") {
    if (value && typeof value === "object") {
      if (value.mode === "self") return true;
      if (value.mode === "mic") return speechSimilarity(value.heard || "", q.sentence || "") >= SPEECH_PASS_SCORE;
      if (typeof value.heard === "string") return speechSimilarity(value.heard || "", q.sentence || "") >= SPEECH_PASS_SCORE;
    }
    if (typeof value === "string") return speechSimilarity(value, q.sentence || "") >= SPEECH_PASS_SCORE;
    return false;
  }
  return false;
}

/**
 * 시험 전체 채점 — answers = { [qid]: value }
 * @returns {{ total, correct, score100, grade, passed, areas, wrongIds }}
 */
export function gradeLevelExam(exam, answers = {}) {
  const list = flattenExam(exam);
  const byArea = {};
  EXAM_AREAS.forEach((a) => { byArea[a.id] = { id: a.id, correct: 0, total: 0, answered: 0 }; });
  let correct = 0;
  const wrongIds = [];
  list.forEach((q) => {
    const slot = byArea[q.area] || (byArea[q.area] = { id: q.area, correct: 0, total: 0, answered: 0 });
    slot.total += 1;
    const value = answers[q.id];
    if (value !== undefined && value !== null && value !== "") slot.answered += 1;
    if (gradeQuestion(q, value)) {
      correct += 1;
      slot.correct += 1;
    } else if (q.type !== "speak") {
      // 말하기는 자기확인도 정답 처리되므로 제외 — 오답 복습 대상은 객관식·타이핑·나열만
      wrongIds.push(q.id);
    }
  });
  const total = list.length || EXAM_TOTAL;
  const score100 = score100Of(correct, total);
  const grade = gradeForScore(score100);
  const areas = EXAM_AREAS.map((a) => {
    const s = byArea[a.id] || { correct: 0, total: 0, answered: 0 };
    return {
      id: a.id,
      correct: s.correct,
      total: s.total,
      answered: s.answered,
      accuracy: s.total ? Math.round((s.correct / s.total) * 100) : 0,
    };
  });
  return {
    total,
    correct,
    score100,
    grade,
    passed: isExamPassed(score100),
    areas,
    wrongIds,
  };
}

/* ───────────── 이어 풀기 진행률 ───────────── */

export function examProgress(exam, answers = {}) {
  const list = flattenExam(exam);
  let answered = 0;
  let cursor = list.length;
  for (let i = 0; i < list.length; i += 1) {
    const v = answers[list[i].id];
    const has = v !== undefined && v !== null && !(typeof v === "string" && v === "");
    if (has) answered += 1;
    else if (cursor === list.length) cursor = i;
  }
  return { answered, total: list.length || EXAM_TOTAL, cursor, done: answered >= list.length && list.length > 0 };
}

/** 서버에 남기지 않고 화면에만 쓰는 요약(기록 카드·관리자용) */
export function summarizeResult(result) {
  if (!result) return null;
  return {
    score100: Number(result.score100) || 0,
    grade: String(result.grade || "K1"),
    gradeLabel: String(result.grade_label || ""),
    passed: !!result.passed,
    correct: Number(result.correct) || 0,
    total: Number(result.total) || EXAM_TOTAL,
    finishedAt: result.finished_at || "",
  };
}

export { kstDay };
