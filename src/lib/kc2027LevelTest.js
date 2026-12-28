/**
 * kc2027LevelTest.js — 📝 2027 코리언클릭 입학 레벨테스트(Pre) · 4주(Mid4) · 8주(Mid8) · 12주(Post12)
 *                      표준 시험지 `KC2027-STD-V1` (순수 모듈 · 브라우저/Node 공용 · import 없음 · ₩0)
 *
 * · 같은 form_id(`KC2027-STD-V1`) · 같은 difficulty(`standard`) · 같은 문제지 30문항을
 *   Pre → Mid 4주 → Mid 8주 → Post 12주 에 **똑같이** 다시 본다 → 동일 난이도 비교(향상 %p)가 성립한다.
 *   (research-engine `README_SCHEMA.md` §4.3 동일 난이도 비교 규칙: form_id 가 둘 다 있으면 같아야 비교)
 * · 문제는 기존 공개 문제은행(public/content/kcf-bank/*.json)에서만 만든다(새 콘텐츠 0 · 유료 API 0).
 *   - 어휘 10 (4지선다 · wrong_sentence)  : beginner 5 + intermediate 5
 *   - 빈칸 10 (4지선다 · fill_blank)      : beginner 5 + intermediate 5
 *   - 듣기  6 (4지선다 · listening, TTS)  : beginner 3 + intermediate 3
 *   - 나열  4 (조각 순서 · sentence_order) : beginner 2 + intermediate 2
 * · 모든 객관식 문항은 정답이 정확히 1개(정규화 기준 중복 0)인 행만 출제한다.
 * · 같은 form_id → 언제 풀어도 같은 30문항(시드 고정) = 동일 난이도 보장.
 */

export const KC2027_FORM_ID = "KC2027-STD-V1";
export const KC2027_DIFFICULTY = "standard";
export const KC2027_EXAM_ID = "kc2027-std-v1";
export const KC2027_TOTAL = 30;
export const KC2027_TIME_GUIDE_MIN = 15;
/** 30문항 기준 추천 반배정 컷 — 정확도 60% (= 18/30) 이상이면 중급반(INTERMEDIATE) 추천 */
export const KC2027_INTERMEDIATE_MIN_ACC = 60;

/** 2027 연구 표준 단계 (research-engine STAGES 와 같은 순서·이름) */
export const KC2027_STAGES = ["pre", "mid4", "mid8", "post12"];

/**
 * 개인 D-day 기준 권고 창 (Pre 응시일 = D0). research-engine 권고와 같은 결:
 *   pre D-14~D+7 (여기서는 첫 응시 후 D+13 까지 다시 보면 pre 를 덮어쓴다)
 *   mid4 D+14~D+41 · mid8 D+42~D+69 · post12 D+70 이후
 */
export const KC2027_STAGE_START_DAY = { pre: 0, mid4: 14, mid8: 42, post12: 70 };

/** 단계별 출제 비중 (beginner + intermediate = 합계) */
export const KC2027_BLUEPRINT = [
  { area: "vocab", kind: "choice", bank: "wrong_sentence", beginner: 5, intermediate: 5 },
  { area: "blank", kind: "choice", bank: "fill_blank", beginner: 5, intermediate: 5 },
  { area: "listen", kind: "listen", bank: "listening", beginner: 3, intermediate: 3 },
  { area: "order", kind: "order", bank: "sentence_order", beginner: 2, intermediate: 2 },
];

/* ───────────── 결정적 난수 · 정규화 (autoStudy.js 와 같은 규칙 · 복사본) ───────────── */
function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
export function normalizeAnswerText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s.,!?~"'`()[\]]/g, "")
    .trim();
}
function normKo(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

/* ───────────── 문제 만들기 ───────────── */

function validWrongSentenceRow(r) {
  if (!r || !r.corrected_sentence || !Array.isArray(r.options) || r.options.length !== 4) return false;
  const opts = r.options.map((o) => normalizeAnswerText(o));
  if (new Set(opts).size !== 4) return false;
  if (opts.filter((o) => o === normalizeAnswerText(r.corrected_sentence)).length !== 1) return false;
  return !!String(r.instruction || "").trim();
}

function validFillBlankRow(r) {
  if (!r || !r.sentence || !r.key || !Array.isArray(r.wrongs) || r.wrongs.length < 3) return false;
  const sentence = String(r.sentence);
  const key = String(r.key);
  if (!sentence.includes(key)) return false;
  if (!sentence.includes("___") && !(sentence.split(key).length >= 2 && sentence.indexOf(key) >= 0)) return false;
  const opts = [key, ...r.wrongs.slice(0, 3)].map((o) => normalizeAnswerText(o));
  return new Set(opts).size === 4;
}

function validListeningRow(r) {
  if (!r || !r.sentence || !Array.isArray(r.options) || r.options.length !== 4) return false;
  const opts = r.options.map((o) => normalizeAnswerText(o));
  if (new Set(opts).size !== 4) return false;
  return opts.filter((o) => o === normalizeAnswerText(r.sentence)).length === 1;
}

function validOrderRow(r) {
  if (!r || !r.answer || !Array.isArray(r.correctOrder) || r.correctOrder.length < 2) return false;
  const parts = r.correctOrder.map((x) => String(x || "").trim()).filter(Boolean);
  if (parts.length !== r.correctOrder.length) return false;
  if (new Set(parts.map(normalizeAnswerText)).size !== parts.length) return false; // 같은 조각 2개 → 채점 모호
  return parts.length <= 5;
}

/**
 * KC2027-STD-V1 표준 시험지 30문항을 만든다 (같은 formId → 같은 문제 · 같은 순서).
 * @param {object} banks { wrong_sentence:{beginner:[],intermediate:[]}, fill_blank:{...}, listening:{...}, sentence_order:{...} }
 * @param {{formId?:string}} opts
 * @returns {{form_id:string, difficulty:string, total:number, questions:object[]}}
 */
export function buildKc2027LevelTest(banks = {}, opts = {}) {
  const formId = String(opts.formId || KC2027_FORM_ID);
  const rnd = mulberry32(hashSeed(`kc2027-level-test|${formId}`));
  const questions = [];
  const seenPrompts = new Set();

  const rowsOf = (bankKey, level) => {
    const b = banks && banks[bankKey];
    const rows = b && Array.isArray(b[level]) ? b[level] : [];
    return rows.filter(Boolean);
  };

  for (const part of KC2027_BLUEPRINT) {
    for (const level of ["beginner", "intermediate"]) {
      const need = part[level];
      if (!need) continue;
      let pool;
      if (part.area === "vocab") pool = rowsOf(part.bank, level).filter(validWrongSentenceRow);
      else if (part.area === "blank") pool = rowsOf(part.bank, level).filter(validFillBlankRow);
      else if (part.area === "listen") pool = rowsOf(part.bank, level).filter(validListeningRow);
      else pool = rowsOf(part.bank, level).filter(validOrderRow);

      // 같은 파일 안의 중복 문장/문제는 한 번만 (결정적 순서 = 셔플된 풀에서 앞에서부터)
      const picked = [];
      for (const row of shuffled(pool, rnd)) {
        if (picked.length >= need) break;
        let q = null;
        if (part.area === "vocab") {
          const answer = normKo(row.corrected_sentence);
          const prompt = normKo(row.instruction);
          const dedupe = `vocab|${normalizeAnswerText(answer)}|${normalizeAnswerText(prompt)}`;
          if (seenPrompts.has(dedupe)) continue;
          seenPrompts.add(dedupe);
          const options = shuffled(row.options.map((o) => String(o)), rnd);
          q = {
            id: `vocab:${row.code || row.corrected_sentence}`,
            area: "vocab", kind: "choice", level,
            prompt, answer,
            options,
            meaning: String(row.translation || ""),
            hint: String(row.pronunciation || ""),
          };
        } else if (part.area === "blank") {
          const sentence = normKo(row.sentence);
          const key = normKo(row.key);
          const dedupe = `blank|${normalizeAnswerText(sentence)}`;
          if (seenPrompts.has(dedupe)) continue;
          seenPrompts.add(dedupe);
          const idx = sentence.indexOf(key);
          const cloze = `${sentence.slice(0, idx)}___${sentence.slice(idx + key.length)}`;
          const options = shuffled([key, ...row.wrongs.slice(0, 3).map((o) => String(o))], rnd);
          q = {
            id: `blank:${row.code || sentence}`,
            area: "blank", kind: "choice", level,
            prompt: cloze, answer: key,
            options,
            meaning: String(row.meaning || ""),
            hint: String(row.hint || ""),
          };
        } else if (part.area === "listen") {
          const sentence = normKo(row.sentence);
          const dedupe = `listen|${normalizeAnswerText(sentence)}`;
          if (seenPrompts.has(dedupe)) continue;
          seenPrompts.add(dedupe);
          const options = shuffled(row.options.map((o) => String(o)), rnd);
          q = {
            id: `listen:${row.code || sentence}`,
            area: "listen", kind: "listen", level,
            prompt: "", sentence, answer: sentence,
            options,
            meaning: String(row.meaning || ""),
          };
        } else if (part.area === "order") {
          const correct = row.correctOrder.map((x) => normKo(x));
          const answer = normKo(row.answer);
          const dedupe = `order|${normalizeAnswerText(answer)}`;
          if (seenPrompts.has(dedupe)) continue;
          seenPrompts.add(dedupe);
          let tokens = shuffled(correct, rnd);
          // 절대 정답 순서 그대로 나오지 않게 한 칸 회전
          if (tokens.join("|") === correct.join("|")) tokens = [...tokens.slice(1), tokens[0]];
          q = {
            id: `order:${row.code || answer}`,
            area: "order", kind: "order", level,
            prompt: "", tokens, correctOrder: correct, answer,
            meaning: String(row.meaning || ""),
          };
        }
        if (q) picked.push(q);
      }
      questions.push(...picked);
    }
  }

  // 영역 순서(어휘 → 빈칸 → 듣기 → 나열) 는 블루프린트 순서 그대로, 번호만 1..N
  const numbered = questions.map((q, i) => ({ ...q, no: i + 1 }));
  return { form_id: formId, difficulty: KC2027_DIFFICULTY, total: numbered.length, questions: numbered };
}

/** 문항 하나 채점 (choice/listen → 보기 문자열 · order → 고른 조각 배열) */
export function isKc2027AnswerCorrect(q, value) {
  if (!q) return false;
  if (q.kind === "order") {
    const user = normalizeAnswerText((Array.isArray(value) ? value : []).join(" "));
    if (!user) return false;
    return user === normalizeAnswerText(q.answer) || user === normalizeAnswerText((q.correctOrder || []).join(" "));
  }
  const user = normalizeAnswerText(value);
  return !!user && user === normalizeAnswerText(q.answer);
}

/** 30문항 채점 → { score, total, accuracy, wrong: n } (점수 = 맞힌 개수) */
export function gradeKc2027LevelTest(test, answers = {}) {
  const list = Array.isArray(test && test.questions) ? test.questions : [];
  let score = 0;
  for (const q of list) {
    if (isKc2027AnswerCorrect(q, answers ? answers[q.id] : undefined)) score += 1;
  }
  const total = list.length || KC2027_TOTAL;
  return { score, total, accuracy: accuracyOf(score, total), wrong: total - score };
}

/** 정확도 % (소수 1자리) */
export function accuracyOf(score, total) {
  const t = Number(total) || 0;
  if (!t) return 0;
  const v = (Number(score) || 0) / t * 100;
  return Math.round(Math.max(0, Math.min(100, v)) * 10) / 10;
}

/**
 * 점수 기준 추천 반배정 — BEGINNER | INTERMEDIATE (research-engine placement.class_id 대문자 표준).
 * 최종 반배정은 관리자가 바꿀 수 있다(placement.assigned_by = admin).
 */
export function recommendPlacement(accuracy) {
  const acc = Number(accuracy) || 0;
  return acc >= KC2027_INTERMEDIATE_MIN_ACC ? "INTERMEDIATE" : "BEGINNER";
}

/** 어떤 문자열이든 대문자 표준 반 코드로 (beginner/초급 → BEGINNER · intermediate/중급 → INTERMEDIATE · 없음 → "") */
export function normalizeClassId(value) {
  const s = String(value || "").trim().toUpperCase();
  if (!s) return "";
  if (s.includes("INT") || s.includes("중급") || s.startsWith("B1") || s.startsWith("B2")) return "INTERMEDIATE";
  if (s.includes("BEG") || s.includes("초급") || s.startsWith("A1") || s.startsWith("A2")) return "BEGINNER";
  return "";
}

/** 대문자 표준 반 → 기존 접수판 class_id (소문자) */
export function recruitClassIdOf(classId) {
  const c = normalizeClassId(classId);
  return c === "INTERMEDIATE" ? "intermediate" : c === "BEGINNER" ? "beginner" : "";
}

/**
 * 관리자가 접수판에서 반을 바꿀 때 함께 저장할 placement 패치 (최종 반배정은 관리자 변경 가능).
 *  · 반 선택을 비우면 class_id만 비운다(placement 는 건드리지 않음).
 *  · 반을 고르면 class_id(기존 접수판) + placement(assigned_by: admin · basis: admin_manual) 를 함께 기록해
 *    이후 학생이 Pre 를 다시 봐도 자동 배정(level_test_auto)이 관리자 배정을 덮어쓰지 않는다.
 */
export function adminPlacementPatch(classId, assignedBy = "admin", nowIso = new Date().toISOString()) {
  const value = String(classId || "");
  if (!value) return { class_id: "" };
  const cid = normalizeClassId(value);
  return {
    class_id: value,
    placement: {
      class_id: cid || String(value).toUpperCase(),
      assigned_at: nowIso,
      assigned_by: String(assignedBy || "admin"),
      basis: "admin_manual",
    },
  };
}

const DAY_MS = 86400000;

/**
 * Pre 응시 시각 기준 오늘 풀어야 할 단계.
 *  · Pre 없음 → pre
 *  · Pre 후 D+13 이내 → pre (다시 보면 마지막 결과로 덮어쓰기)
 *  · D+14~41 → mid4 · D+42~69 → mid8 · D+70~ → post12
 * @returns {{stage:string, daysSincePre:number|null, startDay:number, nextStage:string, daysToNextStage:number|null}}
 */
export function stageForNow(preTakenAt, nowMs = Date.now()) {
  const preMs = preTakenAt ? Date.parse(preTakenAt) : NaN;
  if (!Number.isFinite(preMs)) {
    return { stage: "pre", daysSincePre: null, startDay: 0, nextStage: "mid4", daysToNextStage: KC2027_STAGE_START_DAY.mid4 };
  }
  const days = Math.max(0, Math.floor((Number(nowMs) - preMs) / DAY_MS));
  let stage = "pre";
  if (days >= KC2027_STAGE_START_DAY.post12) stage = "post12";
  else if (days >= KC2027_STAGE_START_DAY.mid8) stage = "mid8";
  else if (days >= KC2027_STAGE_START_DAY.mid4) stage = "mid4";
  const order = KC2027_STAGES;
  const idx = order.indexOf(stage);
  const nextStage = idx >= 0 && idx + 1 < order.length ? order[idx + 1] : "";
  const daysToNextStage = nextStage ? Math.max(0, KC2027_STAGE_START_DAY[nextStage] - days) : null;
  return { stage, daysSincePre: days, startDay: KC2027_STAGE_START_DAY[stage], nextStage, daysToNextStage };
}

/** KST(UTC+9) 오프셋이 붙은 ISO 8601 문자열 (예: 2027-01-05T09:12:00+09:00) */
export function kstIsoNow(ms = Date.now()) {
  const d = new Date(Number(ms) + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}+09:00`;
}

/**
 * research-engine `student_history.level_tests[stage]` 에 저장할 레코드 (README_SCHEMA §4.3).
 * 개인정보·답안 원문은 넣지 않는다(점수 숫자만).
 */
export function buildLevelTestRecord({ stage, score, total, accuracy, takenAt, elapsedSec, examId } = {}) {
  const t = Number(total) || KC2027_TOTAL;
  const s = Math.max(0, Math.min(t, Math.round(Number(score) || 0)));
  const acc = accuracy != null && Number.isFinite(Number(accuracy))
    ? Math.round(Number(accuracy) * 10) / 10
    : accuracyOf(s, t);
  const rec = {
    score: s,
    total: t,
    accuracy: acc,
    form_id: KC2027_FORM_ID,
    difficulty: KC2027_DIFFICULTY,
    taken_at: String(takenAt || kstIsoNow()),
    stage: String(stage || "pre"),
    exam_id: String(examId || KC2027_EXAM_ID),
  };
  const sec = Math.round(Number(elapsedSec) || 0);
  if (sec > 0) rec.elapsed_sec = Math.min(7200, sec);
  return rec;
}
