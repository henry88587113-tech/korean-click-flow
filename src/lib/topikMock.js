/**
 * topikMock.js — 🏛️ 말문클릭 TOPIK 실전 모의 시험장 순수 로직 (브라우저·노드 공용 · ₩0)
 *
 * 실제 TOPIK 구성
 *   · TOPIK I  (1·2급)  : 듣기 30문항/40분(100점) + 읽기 40문항/60분(100점) = 100분 / 200점
 *                         → 80점+ 1급 · 140점+ 2급 · 미만 불합격(부족 점수 표시)
 *   · TOPIK II (3~6급)  : 듣기 50문항/60분(100점) + 읽기 50문항/70분(100점) + 쓰기 4문항/50분(100점) = 180분 / 300점
 *                         → 120점+ 3급 · 150점+ 4급 · 190점+ 5급 · 230점+ 6급 · 미만 불합격
 *   · 하프 진단(모바일 완주용)
 *       TOPIK I : 듣기 10 + 읽기 10 (25분)  → 200점 환산 '추정'
 *       TOPIK II: 듣기 10 + 읽기 10 + 쓰기 2 (30분) → 300점 환산 '추정'
 *
 * 출제
 *   · 기존 문제은행(public/content/kcf-bank/*.json · 총 10,836문항) + TOPIK 문제은행(koreanTopikQuestions.js)
 *     + TOPIK II 쓰기 문제은행(topikMockWriting.js)에서 영역·유형별 자동 조합.
 *   · 고정 더미 금지: 시도(attemptId)마다 seed 로 새로 뽑고, 같은 seed 면 같은 시험(이어 풀기).
 *   · 모든 객관식 문항은 정답이 정확히 1개(보기 중복 0)가 되도록 만들 때 검증한다.
 *   · 외부 유료 AI·API 호출 없음 — 채점·해설·환산 모두 이 파일에서 끝난다.
 *
 * 이 파일은 Firestore·브라우저에 의존하지 않는다(테스트에서 그대로 import).
 */
import { TOPIK_QUESTIONS } from "../data/koreanTopikQuestions.js";
import { TOPIK_MOCK_WRITING } from "../data/topikMockWriting.js";
import { hashSeed, mulberry32, normalizeAnswerText } from "./autoStudy.js";

/* ─────────────────────────── 시험 구성 ─────────────────────────── */

export const MOCK_MODES = ["full", "half"];

export const MOCK_LEVELS = [
  {
    id: "topik1",
    gradeHint: "1·2급",
    maxScore: 200,
    // 급수 컷 (높은 급수부터) — 실제 TOPIK I: 80점 1급, 140점 2급
    grades: [
      { id: "2급", min: 140 },
      { id: "1급", min: 80 },
    ],
    sections: {
      full: [
        { id: "listening", minutes: 40, count: 30 },
        { id: "reading", minutes: 60, count: 40 },
      ],
      half: [
        { id: "listening", minutes: 10, count: 10 },
        { id: "reading", minutes: 15, count: 10 },
      ],
    },
  },
  {
    id: "topik2",
    gradeHint: "3~6급",
    maxScore: 300,
    // 실제 TOPIK II: 120점 3급, 150점 4급, 190점 5급, 230점 6급
    grades: [
      { id: "6급", min: 230 },
      { id: "5급", min: 190 },
      { id: "4급", min: 150 },
      { id: "3급", min: 120 },
    ],
    sections: {
      full: [
        { id: "listening", minutes: 60, count: 50 },
        { id: "reading", minutes: 70, count: 50 },
        { id: "writing", minutes: 50, count: 4 },
      ],
      half: [
        { id: "listening", minutes: 10, count: 10 },
        { id: "reading", minutes: 12, count: 10 },
        { id: "writing", minutes: 8, count: 2 },
      ],
    },
  },
];

export const MOCK_TYPES = ["listening", "vocab", "blank", "order", "main", "match", "writing"];

export const MOCK_TYPE_LABEL_KEYS = {
  listening: "p17.topikMock.typeListening",
  vocab: "p17.topikMock.typeVocab",
  blank: "p17.topikMock.typeBlank",
  order: "p17.topikMock.typeOrder",
  main: "p17.topikMock.typeMain",
  match: "p17.topikMock.typeMatch",
  writing: "p17.topikMock.typeWriting",
};

export const MOCK_SECTION_LABEL_KEYS = {
  listening: "p17.topikMock.secListening",
  reading: "p17.topikMock.secReading",
  writing: "p17.topikMock.secWriting",
};

export const MOCK_SECTION_EMOJI = { listening: "🎧", reading: "📖", writing: "✍️" };

/** 출제에 쓰는 문제은행 파일 키 (페이지에서 지연 로드) */
export const MOCK_BANK_KEYS = ["listening", "fill_blank", "sentence_order"];

export function getMockLevel(levelId) {
  return MOCK_LEVELS.find((l) => l.id === levelId) || MOCK_LEVELS[0];
}

export function normalizeMockLevel(levelId) {
  return levelId === "topik2" ? "topik2" : "topik1";
}

export function normalizeMockMode(mode) {
  return mode === "half" ? "half" : "full";
}

export function mockSectionPlan(levelId, mode) {
  const lv = getMockLevel(levelId);
  return lv.sections[normalizeMockMode(mode)] || lv.sections.full;
}

export function mockTotalMinutes(levelId, mode) {
  return mockSectionPlan(levelId, mode).reduce((s, sec) => s + (Number(sec.minutes) || 0), 0);
}

export function mockTotalQuestions(levelId, mode) {
  return mockSectionPlan(levelId, mode).reduce((s, sec) => s + (Number(sec.count) || 0), 0);
}

/* ─────────────────── 읽기 영역 유형별 출제 계획 ─────────────────── */
// [TOPIK 문제은행에서 뽑을 수, 일반 문제은행에서 변환해 채울 수]
const READING_PLAN = {
  topik1: {
    full: { vocab: [10, 0], blank: [5, 8], order: [4, 6], main: [3, 0], match: [4, 0] },
    half: { vocab: [2, 0], blank: [3, 0], order: [3, 0], main: [1, 0], match: [1, 0] },
  },
  topik2: {
    full: { vocab: [10, 0], blank: [10, 2], order: [8, 3], main: [8, 0], match: [9, 0] },
    half: { vocab: [2, 0], blank: [2, 0], order: [2, 0], main: [2, 0], match: [2, 0] },
  },
};

const LISTENING_PLAN = {
  topik1: { full: { beginner: 30 }, half: { beginner: 10 } },
  topik2: { full: { intermediate: 30, advanced: 20 }, half: { intermediate: 6, advanced: 4 } },
};

/* ─────────────────────────── 유틸 ─────────────────────────── */

function shuffle(list, rnd) {
  const out = [...(list || [])];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function sample(list, n, rnd) {
  const count = Math.max(0, Math.min(Number(n) || 0, (list || []).length));
  return shuffle(list, rnd).slice(0, count);
}

function uniqTexts(list) {
  const seen = new Set();
  const out = [];
  (list || []).forEach((raw) => {
    const t = String(raw ?? "").trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  });
  return out;
}

/** 보기가 2개 이상·중복 0·정답 1개 — 실패하면 null(그 문항은 쓰지 않는다) */
function makeChoice({ id, section, type, prompt, passage = "", options, answer, why, audioText = "", source = "" }) {
  const opts = uniqTexts(options);
  const ans = String(answer ?? "").trim();
  if (opts.length < 2 || !ans) return null;
  if (opts.filter((o) => o === ans).length !== 1) return null;
  return {
    id,
    section,
    type,
    kind: "choice",
    prompt: String(prompt || ""),
    passage: String(passage || ""),
    options: opts,
    answer: ans,
    why: String(why || ""),
    ...(audioText ? { audioText: String(audioText) } : {}),
    ...(source ? { source } : {}),
  };
}

/* ─────────────────────────── 듣기 ─────────────────────────── */

export const LISTEN_PROMPT = "잘 듣고, 들려주는 말과 같은 것을 고르십시오.";

function listeningRowValid(row) {
  if (!row || !row.sentence || !Array.isArray(row.options)) return false;
  const opts = uniqTexts(row.options);
  return opts.length === row.options.length && opts.length === 4 && opts.includes(String(row.sentence).trim());
}

function toListeningQuestion(row) {
  const sentence = String(row.sentence).trim();
  const why = `들려준 말: “${sentence}”${row.meaning ? `\n뜻: ${row.meaning}` : ""}`;
  return makeChoice({
    id: `lk:${row.code}`,
    section: "listening",
    type: "listening",
    prompt: LISTEN_PROMPT,
    options: row.options,
    answer: sentence,
    why,
    audioText: sentence,
    source: `listening:${row.code}`,
  });
}

function buildListening({ level, mode, rnd, banks }) {
  const ls = banks?.listening || {};
  const plan = LISTENING_PLAN[level][mode];
  const picked = [];
  Object.keys(plan).forEach((lv) => {
    const pool = (ls[lv] || []).filter(listeningRowValid);
    sample(pool, plan[lv], rnd).forEach((row) => {
      const q = toListeningQuestion(row);
      if (q) picked.push(q);
    });
  });
  return shuffle(picked, rnd);
}

/* ─────────────────────────── 읽기 ─────────────────────────── */

export const BLANK_PROMPT = "빈칸에 들어갈 말로 가장 알맞은 것을 고르십시오.";
export const ORDER_PROMPT = "다음 문장 조각을 올바른 순서로 배열하십시오.";

function fromTopikBank(row, rnd) {
  const id = `tm:${row.id}`;
  if (row.type === "order") {
    const correctOrder = Array.isArray(row.tokens) ? row.tokens.map((t) => String(t)) : [];
    if (correctOrder.length < 3) return null;
    if (correctOrder.join(" ") !== String(row.answer || "").trim()) return null;
    if (new Set(correctOrder).size !== correctOrder.length) return null;
    return {
      id,
      section: "reading",
      type: "order",
      kind: "order",
      prompt: String(row.question || ORDER_PROMPT),
      passage: row.passage ? String(row.passage) : "",
      tokens: orderChipsShuffled(correctOrder, rnd),
      correctOrder,
      answer: String(row.answer),
      why: String(row.why || ""),
      source: `topik:${row.id}`,
    };
  }
  return makeChoice({
    id,
    section: "reading",
    type: row.type,
    prompt: row.question,
    passage: row.passage || "",
    options: row.options,
    answer: row.answer,
    why: row.why,
    source: `topik:${row.id}`,
  });
}

function fromFillBlank(row) {
  const sentence = String(row?.sentence || "");
  const key = String(row?.key || "");
  if (!sentence || !key || !sentence.includes(key)) return null;
  const wrongs = Array.isArray(row.wrongs) ? row.wrongs : [];
  const passage = sentence.replace(key, "(  )");
  const why = `${row.hint ? `힌트: ${row.hint}\n` : ""}${row.meaning ? `뜻: ${row.meaning}\n` : ""}정답: ${key}`;
  const q = makeChoice({
    id: `fb:${row.code}`,
    section: "reading",
    type: "blank",
    prompt: BLANK_PROMPT,
    passage,
    options: [key, ...wrongs],
    answer: key,
    why,
    source: `fill_blank:${row.code}`,
  });
  return q;
}

function orderChipsShuffled(correctOrder, rnd) {
  if (correctOrder.length < 2) return correctOrder;
  for (let tries = 0; tries < 6; tries += 1) {
    const s = shuffle(correctOrder, rnd);
    if (s.join(" ") !== correctOrder.join(" ")) return s;
  }
  return [...correctOrder.slice(1), correctOrder[0]];
}

function fromSentenceOrder(row, rnd) {
  const correctOrder = Array.isArray(row?.correctOrder) ? row.correctOrder.map((t) => String(t)) : [];
  if (correctOrder.length < 3) return null;
  if (new Set(correctOrder).size !== correctOrder.length) return null;
  if (correctOrder.join(" ") !== String(row.answer || "").trim()) return null;
  return {
    id: `so:${row.code}`,
    section: "reading",
    type: "order",
    kind: "order",
    prompt: ORDER_PROMPT,
    passage: "",
    tokens: orderChipsShuffled(correctOrder, rnd),
    correctOrder,
    answer: String(row.answer),
    why: row.meaning ? `뜻: ${row.meaning}` : "",
    source: `sentence_order:${row.code}`,
  };
}

function buildReading({ level, mode, rnd, banks }) {
  const plan = READING_PLAN[level][mode];
  const topikByType = TOPIK_QUESTIONS?.[level] || {};
  const fillRows = ((banks?.fill_blank || {})[level === "topik1" ? "beginner" : "intermediate"] || []);
  const orderRows = ((banks?.sentence_order || {})[level === "topik1" ? "beginner" : "intermediate"] || []);
  const picked = [];
  const usedIds = new Set();

  Object.keys(plan).forEach((type) => {
    const [fromTopik, fromBank] = plan[type];
    const topikPool = (topikByType[type] || []).map((row) => fromTopikBank(row, rnd)).filter(Boolean);
    sample(topikPool, fromTopik, rnd).forEach((q) => {
      if (!usedIds.has(q.id)) { usedIds.add(q.id); picked.push(q); }
    });

    let need = fromBank;
    if (need > 0 && type === "blank") {
      const gen = fillRows.map(fromFillBlank).filter(Boolean);
      sample(gen, need, rnd).forEach((q) => {
        if (!usedIds.has(q.id)) { usedIds.add(q.id); picked.push(q); }
      });
    } else if (need > 0 && type === "order") {
      const gen = orderRows.map((r) => fromSentenceOrder(r, rnd)).filter(Boolean);
      sample(gen, need, rnd).forEach((q) => {
        if (!usedIds.has(q.id)) { usedIds.add(q.id); picked.push(q); }
      });
    }
  });

  return shuffle(picked, rnd);
}

/* ─────────────────────────── 쓰기 (TOPIK II) ─────────────────────────── */

export function toWritingQuestion(row) {
  if (!row || !row.id) return null;
  return {
    id: `wr:${row.id}`,
    section: "writing",
    type: "writing",
    kind: "writing",
    writingKind: row.kind,
    points: Number(row.points) || 0,
    minChars: Number(row.minChars) || 0,
    maxChars: Number(row.maxChars) || 0,
    prompt: String(row.prompt || ""),
    guide: Array.isArray(row.guide) ? row.guide.map(String) : [],
    keywords: Array.isArray(row.keywords) ? row.keywords.map(String) : [],
    modelAnswer: String(row.modelAnswer || ""),
    answer: "",
    why: Array.isArray(row.guide) ? row.guide.join(" / ") : "",
    source: `writing:${row.id}`,
  };
}

function buildWriting({ mode, rnd, writing }) {
  const src = writing || TOPIK_MOCK_WRITING;
  const shorts = src.short || [];
  const e53 = src.essay53 || [];
  const e54 = src.essay54 || [];
  let rows = [];
  if (normalizeMockMode(mode) === "full") {
    rows = [...sample(shorts, 2, rnd), ...sample(e53, 1, rnd), ...sample(e54, 1, rnd)];
  } else {
    rows = [...sample(shorts, 1, rnd), ...sample([...e53, ...e54], 1, rnd)];
  }
  return rows.map(toWritingQuestion).filter(Boolean);
}

/* ─────────────────────────── 시험 생성 ─────────────────────────── */

export function makeMockAttemptId(nowMs = Date.now(), rand = Math.random) {
  const t = Number(nowMs).toString(36);
  const r = Math.floor(rand() * 0xffffff).toString(36).padStart(4, "0");
  return `tmm${t}${r}`;
}

/** 시도마다 다른 시험 — 같은 attemptId 면 언제든 같은 시험이 다시 만들어진다(이어 풀기) */
export function mockSeed(uid, attemptId) {
  return hashSeed(`topik-mock|${uid || "guest"}|${attemptId || "0"}`);
}

/**
 * 모의 시험 1회 생성
 * @param {{level?:string, mode?:string, seed?:number, banks?:object, writing?:object}} opts
 */
export function buildMockExam({ level = "topik1", mode = "full", seed = 1, banks = {}, writing = TOPIK_MOCK_WRITING } = {}) {
  const lvId = normalizeMockLevel(level);
  const md = normalizeMockMode(mode);
  const lv = getMockLevel(lvId);
  const rnd = mulberry32(Number(seed) || 1);
  const plan = lv.sections[md];

  const sections = plan.map((sec) => {
    let questions = [];
    if (sec.id === "listening") questions = buildListening({ level: lvId, mode: md, rnd, banks });
    else if (sec.id === "reading") questions = buildReading({ level: lvId, mode: md, rnd, banks });
    else if (sec.id === "writing") questions = buildWriting({ mode: md, rnd, writing });
    return {
      id: sec.id,
      minutes: sec.minutes,
      count: sec.count,
      questions,
    };
  });

  return {
    level: lvId,
    mode: md,
    seed: Number(seed) || 1,
    maxScore: lv.maxScore,
    minutes: mockTotalMinutes(lvId, md),
    sections,
  };
}

/** 시험의 모든 문항을 펼친다 — section·번호(교시 안 1번부터)·전체 번호를 붙인다 */
export function flattenMock(exam) {
  const out = [];
  (exam?.sections || []).forEach((sec, si) => {
    (sec.questions || []).forEach((q, qi) => {
      out.push({ ...q, section: sec.id, sectionIndex: si, number: qi + 1, globalNumber: out.length + 1 });
    });
  });
  return out;
}

export function mockSectionQuestions(exam, sectionIndex) {
  return exam?.sections?.[sectionIndex]?.questions || [];
}

export function countMockAnswered(exam, answers = {}) {
  const flat = flattenMock(exam);
  let answered = 0;
  flat.forEach((q) => {
    const v = answers[q.id];
    if (q.kind === "writing") {
      if (String(v || "").trim()) answered += 1;
    } else if (v !== undefined && v !== null && String(v) !== "") {
      answered += 1;
    }
  });
  return { total: flat.length, answered, unanswered: flat.length - answered };
}

export function countSectionAnswered(sec, answers = {}) {
  const qs = sec?.questions || [];
  let answered = 0;
  qs.forEach((q) => {
    const v = answers[q.id];
    if (q.kind === "writing") {
      if (String(v || "").trim()) answered += 1;
    } else if (v !== undefined && v !== null && String(v) !== "") {
      answered += 1;
    }
  });
  return { total: qs.length, answered, unanswered: qs.length - answered };
}

/* ─────────────────────────── 채점 ─────────────────────────── */

export function isObjectiveCorrect(q, value) {
  if (!q) return false;
  if (q.kind === "order") {
    if (value === undefined || value === null) return false;
    const text = Array.isArray(value)
      ? value.map((i) => (q.tokens || [])[Number(i)] || "").join(" ")
      : String(value);
    return normalizeAnswerText(text) === normalizeAnswerText(q.answer);
  }
  if (q.kind === "choice") {
    if (value === undefined || value === null) return false;
    return String(value) === String(q.answer);
  }
  return false;
}

function normalizeKeyword(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s.,!?'"“”‘’~()\[\]\-·:;]/g, "");
}

/** 내 답안에 들어간 핵심어 — 자동으로 찾아 표시(₩0) */
export function matchedKeywords(answer, keywords) {
  const hay = normalizeKeyword(answer);
  return (keywords || []).filter((k) => {
    const needle = normalizeKeyword(k);
    return needle && hay.includes(needle);
  });
}

/**
 * 쓰기 1문항 채점 (핵심어 자기평가 루브릭 · ₩0)
 *   · 단답(51·52, 10점): 핵심어가 들어간 비율만큼 자동 점수
 *   · 설명문·논설문(53·54): 핵심어 비율 50% + 자기평가(상/중/하) 50%
 * @param {string} selfLevel 'high' | 'mid' | 'low' | undefined
 */
export function gradeWritingQuestion(q, answer, selfLevel) {
  const ans = String(answer || "").trim();
  const keywords = q?.keywords || [];
  const matched = ans ? matchedKeywords(ans, keywords) : [];
  const ratio = keywords.length ? matched.length / keywords.length : 0;
  if ((q?.writingKind || q?.kind) === "short") {
    const score = ans ? Math.round((Number(q.points) || 0) * ratio) : 0;
    return { score, max: Number(q.points) || 0, matched, keywordRatio: ratio, selfRatio: 0, answered: !!ans };
  }
  const selfRatio = selfLevel === "high" ? 1 : selfLevel === "mid" ? 0.6 : selfLevel === "low" ? 0.2 : 0;
  const score = ans ? Math.round((Number(q.points) || 0) * (ratio * 0.5 + selfRatio * 0.5)) : 0;
  return { score, max: Number(q.points) || 0, matched, keywordRatio: ratio, selfRatio, answered: !!ans };
}

/** 총점 → 예상 급수 · 합격 여부 · 다음 급수까지 부족 점수 */
export function mockGradeForScore(levelId, totalScore) {
  const lv = getMockLevel(levelId);
  const total = Math.max(0, Math.round(Number(totalScore) || 0));
  const achieved = lv.grades.find((g) => total >= g.min) || null;
  const above = lv.grades.filter((g) => g.min > total).sort((a, b) => a.min - b.min);
  const next = above[0] || null;
  return {
    grade: achieved ? achieved.id : null,
    passed: !!achieved,
    min: achieved ? achieved.min : null,
    nextGrade: next ? next.id : null,
    nextMin: next ? next.min : null,
    shortfall: next ? Math.max(0, next.min - total) : 0,
  };
}

/**
 * 시험 채점 → 결과 리포트
 * @param {object} exam buildMockExam 결과
 * @param {object} answers { [qid]: string } — 객관식은 보기 텍스트, 순서는 이어 붙인 문장, 쓰기는 답안 텍스트
 * @param {object} self { [qid]: 'high'|'mid'|'low' } — 쓰기 53·54 자기평가
 */
export function gradeMock(exam, answers = {}, self = {}) {
  const lv = getMockLevel(exam?.level);
  const sections = [];
  const items = [];
  const wrong = [];
  const typeMap = new Map();
  const writing = [];

  (exam?.sections || []).forEach((sec, si) => {
    let correct = 0;
    let raw = 0;
    let rawMax = 0;

    (sec.questions || []).forEach((q, qi) => {
      let ok = false;
      let userAnswer = "";
      let correctAnswer = "";
      let scoreOf = 0;

      if (q.kind === "writing") {
        const w = gradeWritingQuestion(q, answers[q.id] || "", self[q.id]);
        raw += w.score;
        rawMax += Number(q.points) || 0;
        ok = (Number(q.points) || 0) > 0 && w.score / q.points >= 0.6;
        if (ok) correct += 1;
        scoreOf = w.score;
        writing.push({
          id: q.id,
          number: qi + 1,
          sectionIndex: si,
          writingKind: q.writingKind,
          points: q.points,
          answer: String(answers[q.id] || ""),
          score: w.score,
          max: w.max,
          matched: w.matched,
          keywords: q.keywords,
          modelAnswer: q.modelAnswer,
          guide: q.guide,
          prompt: q.prompt,
          minChars: q.minChars,
          maxChars: q.maxChars,
        });
      } else if (q.kind === "order") {
        rawMax += 1;
        userAnswer = Array.isArray(answers[q.id])
          ? answers[q.id].map((i) => (q.tokens || [])[Number(i)] || "").join(" ")
          : String(answers[q.id] ?? "");
        correctAnswer = String(q.answer || "");
        ok = isObjectiveCorrect(q, answers[q.id]);
        if (ok) { correct += 1; raw += 1; }
        scoreOf = ok ? 1 : 0;
      } else {
        rawMax += 1;
        userAnswer = String(answers[q.id] ?? "");
        correctAnswer = String(q.answer || "");
        ok = isObjectiveCorrect(q, answers[q.id]);
        if (ok) { correct += 1; raw += 1; }
        scoreOf = ok ? 1 : 0;
      }

      const total = sec.questions.length;
      const type = q.kind === "writing" ? "writing" : q.type;
      const tm = typeMap.get(type) || { type, correct: 0, total: 0 };
      tm.total += 1;
      if (ok) tm.correct += 1;
      typeMap.set(type, tm);

      const item = {
        id: q.id,
        section: sec.id,
        sectionIndex: si,
        number: qi + 1,
        globalNumber: items.length + 1,
        type,
        kind: q.kind,
        prompt: q.prompt || "",
        passage: q.passage || "",
        options: q.options || [],
        tokens: q.tokens || [],
        correctOrder: q.correctOrder || [],
        audioText: q.audioText || "",
        userAnswer,
        correctAnswer,
        why: q.why || "",
        isCorrect: ok,
        score: scoreOf,
      };
      items.push(item);

      if (!ok && q.kind !== "writing") {
        wrong.push({
          id: q.id,
          section: sec.id,
          sectionIndex: si,
          number: qi + 1,
          type,
          kind: q.kind,
          prompt: q.prompt || "",
          passage: q.passage || "",
          options: q.options || [],
          tokens: q.tokens || [],
          correctOrder: q.correctOrder || [],
          audioText: q.audioText || "",
          userAnswer,
          correctAnswer,
          why: q.why || "",
        });
      }
      void total;
    });

    const maxSec = 100;
    const score = rawMax > 0 ? Math.round((raw / rawMax) * 100) : 0;
    sections.push({
      id: sec.id,
      correct,
      total: sec.questions.length,
      raw,
      rawMax,
      score,
      maxScore: maxSec,
      accuracy: sec.questions.length ? Math.round((correct / sec.questions.length) * 100) : 0,
    });
  });

  const totalScore = sections.reduce((s, x) => s + x.score, 0);
  const maxScore = Number(lv.maxScore) || 200;
  const grade = mockGradeForScore(lv.id, totalScore);
  const types = MOCK_TYPES.filter((t) => typeMap.has(t)).map((t) => {
    const tm = typeMap.get(t);
    return { type: t, correct: tm.correct, total: tm.total, accuracy: tm.total ? Math.round((tm.correct / tm.total) * 100) : 0 };
  });

  return {
    level: exam?.level,
    mode: exam?.mode,
    maxScore,
    totalScore,
    percent: maxScore ? Math.round((totalScore / maxScore) * 100) : 0,
    grade,
    sections,
    types,
    wrong,
    writing,
    items,
  };
}

/* ─────────────────────────── 표시 유틸 ─────────────────────────── */

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** 하프 진단 점수를 실제 점수처럼 보여 줄 때의 안내 — 항상 '환산 추정치'임을 함께 표시 */
export const HALF_SCORE_NOTE_KEY = "p17.topikMock.halfNoteResult";
