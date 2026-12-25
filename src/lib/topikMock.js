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
import { spreadChoiceOptions } from "./choiceSpread.js";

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

/* ───────────── 번호대별 공식 배점 (2점·3점·4점 차등 · 영역 합계 정확히 100점) ─────────────
 * 실제 TOPIK 지필(PBT) 배점
 *   · TOPIK I  듣기 30문항 : 3점×20 + 4점×10 = 100점
 *              읽기 40문항 : 2점×20 + 3점×20 = 100점
 *   · TOPIK II 듣기 50문항 : 2점×50 = 100점 · 읽기 50문항 : 2점×50 = 100점
 *              쓰기 4문항   : 10·10·30·50 = 100점
 *   · 하프 진단 : 같은 가중치를 10문항 기준으로 축약해 영역 합계가 정확히 100점이 되게 한다.
 *                  (TOPIK I 듣기 9·11점 / 읽기 8·12점 = 2:3 비율 유지 · TOPIK II 10점×10 = 100점)
 */
export function mockItemPoints(levelId, mode, sectionId, index, count = 0) {
  const lv = normalizeMockLevel(levelId);
  const md = normalizeMockMode(mode);
  if (sectionId === "writing") return 0; // 쓰기는 문항 데이터의 points(10·10·30·50)를 그대로 쓴다
  if (lv === "topik2") return md === "full" ? 2 : 10;
  if (md === "full") {
    if (sectionId === "listening") return index < 20 ? 3 : 4;
    return index < 20 ? 2 : 3;
  }
  const half = Math.max(1, Math.floor((Number(count) || 10) / 2));
  if (sectionId === "listening") return index < half ? 9 : 11;
  return index < half ? 8 : 12;
}

/** 영역 배점 규칙(번호대별) — 결과 리포트 안내용 */
export function mockPointBands(levelId, mode, sectionId, count) {
  const lv = normalizeMockLevel(levelId);
  const md = normalizeMockMode(mode);
  if (sectionId === "writing") return null;
  const n = Number(count) || mockTotalQuestions(lv, md);
  if (lv === "topik2") return md === "full" ? [{ points: 2, count: 50 }] : [{ points: 10, count: 10 }];
  if (md === "full") {
    if (sectionId === "listening") return [{ points: 3, count: 20 }, { points: 4, count: 10 }];
    return [{ points: 2, count: 20 }, { points: 3, count: 20 }];
  }
  const half = Math.max(1, Math.floor(n / 2));
  if (sectionId === "listening") return [{ points: 9, count: half }, { points: 11, count: n - half }];
  return [{ points: 8, count: half }, { points: 12, count: n - half }];
}

/* ───────────── 난이도 곡선 (앞=쉬운 기초 → 뒤=긴 지문·고급 추론) ───────────── */
export const MOCK_DIFFICULTY_TYPE_WEIGHT = {
  listening: 0, vocab: 1, blank: 2, order: 3, main: 4, match: 5, writing: 6,
};
const SRC_LEVEL_WEIGHT = { beginner: 0, topik1: 0, intermediate: 1, topik2: 2, advanced: 3 };

/** 문항 난이도 점수 — 유형 가중치 + 원문 레벨 + 지문·보기·음성 길이 */
export function mockDifficultyScore(q) {
  if (!q) return 0;
  const typeW = MOCK_DIFFICULTY_TYPE_WEIGHT[q.type] ?? 2;
  const levelW = SRC_LEVEL_WEIGHT[q.srcLevel || q.level || "beginner"] ?? 0;
  const passageLen = String(q.passage || "").length;
  const promptLen = String(q.prompt || "").length;
  const tokenLen = Array.isArray(q.tokens) ? q.tokens.reduce((s, t) => s + String(t).length, 0) : 0;
  const audioLen = String(q.audioText || "").length;
  const lengthW = Math.min(600, passageLen + promptLen + tokenLen * 2 + audioLen);
  return typeW * 1000 + levelW * 200 + lengthW;
}

function orderByDifficulty(list) {
  return (list || [])
    .map((q, i) => ({ q, i, d: mockDifficultyScore(q) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((x) => ({ ...x.q, difficulty: x.d }));
}

/* ─────────────────── 읽기 영역 유형별 출제 계획 ─────────────────── */
// [TOPIK 문제은행에서 뽑을 수, 일반 문제은행에서 변환해 채울 수]
//   · TOPIK II 는 50문항 전부 검수된 TOPIK II 문제은행(중급·고급 band)에서만 뽑는다 —
//     초급 일반 게임 은행 문항(짧은 3조각 문장·쉬운 빈칸)이 섞이지 않는다(2026-12-26 난이도 정렬).
//   · TOPIK I 은 초급 문제은행 + 일반 게임 은행(초급)에서 채운다.
const READING_PLAN = {
  topik1: {
    full: { vocab: [10, 0], blank: [5, 8], order: [4, 6], main: [3, 0], match: [4, 0] },
    half: { vocab: [2, 0], blank: [3, 0], order: [3, 0], main: [1, 0], match: [1, 0] },
  },
  topik2: {
    full: { vocab: [10, 0], blank: [12, 0], order: [11, 0], main: [8, 0], match: [9, 0] },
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

function toListeningQuestion(row, srcLevel = "") {
  const sentence = String(row.sentence).trim();
  const why = `들려준 말: “${sentence}”${row.meaning ? `\n뜻: ${row.meaning}` : ""}`;
  const q = makeChoice({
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
  return q ? { ...q, srcLevel: String(row.level || srcLevel || "") } : q;
}

function buildListening({ level, mode, rnd, banks }) {
  const ls = banks?.listening || {};
  const plan = LISTENING_PLAN[level][mode];
  const picked = [];
  Object.keys(plan).forEach((lv) => {
    const pool = (ls[lv] || []).filter(listeningRowValid);
    sample(pool, plan[lv], rnd).forEach((row) => {
      const q = toListeningQuestion(row, lv);
      if (q) picked.push(q);
    });
  });
  // 무작위 섞기 대신 쉬운 기초 → 어려운 고급 순서로 정렬(난이도 곡선)
  return orderByDifficulty(picked);
}

/* ─────────────────────────── 읽기 ─────────────────────────── */

export const BLANK_PROMPT = "빈칸에 들어갈 말로 가장 알맞은 것을 고르십시오.";
export const ORDER_PROMPT = "다음 문장 조각을 올바른 순서로 배열하십시오.";

/** 문항의 실제 난이도 구간(band) — beginner(1~2급) · intermediate(3~4급) · advanced(5~6급) */
export const MOCK_BANDS = ["beginner", "intermediate", "advanced"];
/** TOPIK II 모의시험 출제 허용 구간 — 초급(beginner) 절대 불가 */
export const MOCK_TOPIK2_BANDS = ["intermediate", "advanced"];

export function mockQuestionBand(q) {
  const b = String(q?.band || "").trim();
  if (b) return b;
  const lv = String(q?.level || q?.srcLevel || "");
  if (lv === "topik1" || lv === "beginner") return "beginner";
  if (lv === "advanced") return "advanced";
  return "intermediate";
}

/** 이 급수 모의시험에 이 문항을 넣어도 되는가 — TOPIK II 에는 초급 문항을 넣지 않는다 */
export function isBandAllowedForMock(band, levelId) {
  const lv = normalizeMockLevel(levelId);
  if (lv === "topik2") return MOCK_TOPIK2_BANDS.includes(String(band || ""));
  return String(band || "") === "beginner";
}

function fromTopikBank(row, rnd) {
  const id = `tm:${row.id}`;
  const srcLevel = mockQuestionBand(row);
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
      srcLevel,
      band: srcLevel,
      refId: String(row.id),
    };
  }
  const q = makeChoice({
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
  return q ? { ...q, srcLevel, band: srcLevel, refId: String(row.id) } : q;
}

function fromFillBlank(row, srcLevel = "") {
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
  return q ? { ...q, srcLevel: String(srcLevel || ""), band: String(srcLevel || "") } : q;
}

function orderChipsShuffled(correctOrder, rnd) {
  if (correctOrder.length < 2) return correctOrder;
  for (let tries = 0; tries < 6; tries += 1) {
    const s = shuffle(correctOrder, rnd);
    if (s.join(" ") !== correctOrder.join(" ")) return s;
  }
  return [...correctOrder.slice(1), correctOrder[0]];
}

function fromSentenceOrder(row, rnd, srcLevel = "") {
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
    srcLevel: String(srcLevel || ""),
    band: String(srcLevel || ""),
  };
}

function buildReading({ level, mode, rnd, banks }) {
  const plan = READING_PLAN[level][mode];
  const topikByType = TOPIK_QUESTIONS?.[level] || {};
  const bankLevel = level === "topik1" ? "beginner" : "intermediate";
  // 난이도 필터 — TOPIK II 에는 초급(beginner) 문항이 한 문제도 들어가지 않는다.
  const fillRows = ((banks?.fill_blank || {})[bankLevel] || []);
  const orderRows = ((banks?.sentence_order || {})[bankLevel] || []);
  const picked = [];
  const usedIds = new Set();

  Object.keys(plan).forEach((type) => {
    const [fromTopik, fromBank] = plan[type];
    const topikPool = (topikByType[type] || [])
      .filter((row) => isBandAllowedForMock(mockQuestionBand(row), level))
      .map((row) => fromTopikBank(row, rnd))
      .filter(Boolean);
    sample(topikPool, fromTopik, rnd).forEach((q) => {
      if (!usedIds.has(q.id)) { usedIds.add(q.id); picked.push(q); }
    });

    let need = fromBank;
    if (need > 0 && type === "blank") {
      const gen = fillRows.map((r) => fromFillBlank(r, bankLevel)).filter(Boolean);
      sample(gen, need, rnd).forEach((q) => {
        if (!usedIds.has(q.id)) { usedIds.add(q.id); picked.push(q); }
      });
    } else if (need > 0 && type === "order") {
      const gen = orderRows.map((r) => fromSentenceOrder(r, rnd, bankLevel)).filter(Boolean);
      sample(gen, need, rnd).forEach((q) => {
        if (!usedIds.has(q.id)) { usedIds.add(q.id); picked.push(q); }
      });
    }
  });

  // 무작위 섞기 대신 어휘 → 빈칸 → 순서 → 중심 생각 → 내용 일치(지문 길이 순) 난이도 곡선
  return orderByDifficulty(picked);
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
    // 번호대별 공식 배점 부여(쓰기는 문제 데이터의 points 10·10·30·50 그대로)
    // + 객관식 보기 셔플: 문제은행이 정답을 늘 ①에 두므로, 섞되 정답 위치는 ①~④에 고르게 퍼뜨린다.
    //   같은 seed → 같은 rnd → 같은 보기 순서(새로고침·이어 풀기에서도 보기가 바뀌지 않는다).
    if (sec.id !== "writing") {
      questions = spreadChoiceOptions(questions, rnd);
      questions = questions.map((q, qi) => ({
        ...q,
        points: mockItemPoints(lvId, md, sec.id, qi, questions.length),
      }));
    } else {
      questions = questions.map((q) => ({ ...q, difficulty: mockDifficultyScore(q) }));
    }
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
        const pt = Math.max(1, Number(q.points) || 1);
        rawMax += pt;
        userAnswer = Array.isArray(answers[q.id])
          ? answers[q.id].map((i) => (q.tokens || [])[Number(i)] || "").join(" ")
          : String(answers[q.id] ?? "");
        correctAnswer = String(q.answer || "");
        ok = isObjectiveCorrect(q, answers[q.id]);
        if (ok) { correct += 1; raw += pt; }
        scoreOf = ok ? pt : 0;
      } else {
        const pt = Math.max(1, Number(q.points) || 1);
        rawMax += pt;
        userAnswer = String(answers[q.id] ?? "");
        correctAnswer = String(q.answer || "");
        ok = isObjectiveCorrect(q, answers[q.id]);
        if (ok) { correct += 1; raw += pt; }
        scoreOf = ok ? pt : 0;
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
        points: q.kind === "writing" ? Number(q.points) || 0 : Math.max(1, Number(q.points) || 1),
        difficulty: Number(q.difficulty) || 0,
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
          points: q.kind === "writing" ? Number(q.points) || 0 : Math.max(1, Number(q.points) || 1),
          difficulty: Number(q.difficulty) || 0,
        });
      }
      void total;
    });

    // 번호대별 배점 묶음 (예: 듣기 3점×20 + 4점×10 = 100점)
    const bandMap = new Map();
    (sec.questions || []).forEach((q) => {
      const pt = q.kind === "writing" ? Number(q.points) || 0 : Math.max(1, Number(q.points) || 1);
      if (pt > 0) bandMap.set(pt, (bandMap.get(pt) || 0) + 1);
    });
    const pointsBands = [...bandMap.entries()].map(([points, count]) => ({ points, count })).sort((a, b) => a.points - b.points);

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
      pointsBands,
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

/* ─────────────────────────── 실제 응시 제보 보정표 ─────────────────────────── */

export const TOPIK_CALIBRATION_MIN_SAMPLES = 5;

function clampNum(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * 실제 TOPIK 응시 제보(N건)로 모의 점수 보정 추정치 계산 (순수 로직 · ₩0)
 *   · 같은 급수(TOPIK I 200 / TOPIK II 300) 제보만 사용
 *   · 표본 N < 5 → ready:false (보정 시작 안 함 · 더미 금지)
 *   · N ≥ 5 → 평균 차이(실제-모의 환산) + 95% 오차 범위(±)
 */
export function computeTopikCalibration(samples, levelId, mockScore) {
  const lv = normalizeMockLevel(levelId);
  const max = lv === "topik2" ? 300 : 200;
  const score = clampNum(Number(mockScore) || 0, 0, max);
  const rows = (Array.isArray(samples) ? samples : []).filter((s) => {
    if (!s || normalizeMockLevel(s.actual_level || s.actualLevel) !== lv) return false;
    const a = Number(s.actual_score ?? s.actualScore);
    const mm = Number(s.mock_score ?? s.mockScore);
    const mmMax = Number(s.mock_max ?? s.mockMax) || max;
    return Number.isFinite(a) && Number.isFinite(mm) && mmMax > 0 && a >= 0 && a <= max;
  });
  const n = rows.length;
  if (!n) return { n: 0, ready: false, estimate: null, low: null, high: null, margin: 0, meanDiff: 0, max };
  const diffs = rows.map((s) => {
    const a = clampNum(Number(s.actual_score ?? s.actualScore), 0, max);
    const mm = Number(s.mock_score ?? s.mockScore);
    const mmMax = Number(s.mock_max ?? s.mockMax) || max;
    const scaled = (mm / mmMax) * max;
    return a - scaled;
  });
  const meanDiff = diffs.reduce((a, b) => a + b, 0) / n;
  const variance = n > 1 ? diffs.reduce((a, b) => a + (b - meanDiff) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(Math.max(0, variance));
  const ready = n >= TOPIK_CALIBRATION_MIN_SAMPLES;
  const estimate = ready ? Math.round(clampNum(score + meanDiff, 0, max)) : null;
  const margin = ready ? Math.max(1, Math.round(1.96 * (sd / Math.sqrt(n)))) : 0;
  return {
    n,
    ready,
    estimate,
    margin,
    low: ready ? Math.max(0, estimate - margin) : null,
    high: ready ? Math.min(max, estimate + margin) : null,
    meanDiff: Math.round(meanDiff * 10) / 10,
    max,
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

/* ─────────────── 결과 → 약한 유형 맞춤 연습 게임 바로가기 (₩0 · 실존 라우트만) ───────────────
 * 결과 화면의 유형별 약점 그래프에서 약한 유형을 한 번 누르면 바로 그 유형의 말문클릭
 * 학습 게임으로 간다. 목적지는 App.jsx 에 실제로 등록된 해시 라우트만 쓴다.
 *   blank   → #/games/fill-blank/<난이도>
 *   order   → #/games/sentence-order/<난이도>
 *   listening → #/games/listening/<난이도>
 *   writing → #/games/listening-dictation/<난이도>
 *   vocab(어휘·문법) · main(중심 생각) · match(내용 일치) → #/topik-game/topik1 | topik2
 * 추천 난이도: TOPIK I → beginner/intermediate · TOPIK II → intermediate/advanced
 *   (정답률 60% 미만이면 한 단계 아래, 60% 이상이면 위 단계)
 */
export const MOCK_PRACTICE_THRESHOLD = 60;

export const MOCK_PRACTICE_GAMES = {
  listening: {
    gameKey: "p17.topikMock.practiceGameListening",
    routes: { beginner: "/games/listening/beginner", intermediate: "/games/listening/intermediate", advanced: "/games/listening/advanced" },
  },
  vocab: {
    gameKey: "p17.topikMock.practiceGameTopik",
    byLevel: { topik1: "/topik-game/topik1", topik2: "/topik-game/topik2" },
  },
  blank: {
    gameKey: "p17.topikMock.practiceGameBlank",
    routes: { beginner: "/games/fill-blank/beginner", intermediate: "/games/fill-blank/intermediate", advanced: "/games/fill-blank/advanced" },
  },
  order: {
    gameKey: "p17.topikMock.practiceGameOrder",
    routes: { beginner: "/games/sentence-order/beginner", intermediate: "/games/sentence-order/intermediate", advanced: "/games/sentence-order/advanced" },
  },
  main: {
    gameKey: "p17.topikMock.practiceGameTopik",
    byLevel: { topik1: "/topik-game/topik1", topik2: "/topik-game/topik2" },
  },
  match: {
    gameKey: "p17.topikMock.practiceGameTopik",
    byLevel: { topik1: "/topik-game/topik1", topik2: "/topik-game/topik2" },
  },
  writing: {
    gameKey: "p17.topikMock.practiceGameWriting",
    routes: { beginner: "/games/listening-dictation/beginner", intermediate: "/games/listening-dictation/intermediate", advanced: "/games/listening-dictation/advanced" },
  },
};

/** 추천 난이도 — TOPIK I 은 beginner/intermediate, TOPIK II 는 intermediate/advanced 안에서만 고른다 */
export function recommendPracticeDifficulty(levelId, accuracy) {
  const acc = Number(accuracy);
  const low = Number.isFinite(acc) ? acc < MOCK_PRACTICE_THRESHOLD : false;
  if (normalizeMockLevel(levelId) === "topik2") return low ? "intermediate" : "advanced";
  return low ? "beginner" : "intermediate";
}

/** 유형 1개 → 맞춤 연습 바로가기 링크 */
export function mockPracticeLink(type, levelId, accuracy) {
  const game = MOCK_PRACTICE_GAMES[type];
  if (!game) return null;
  const lv = normalizeMockLevel(levelId);
  const difficulty = recommendPracticeDifficulty(lv, accuracy);
  // 어휘·문법/중심 생각/내용 일치 → 같은 급수의 TOPIK 실전 게임(topik1 | topik2)
  // 나머지는 추천 난이도의 게임 라우트
  const route = game.byLevel ? game.byLevel[lv] : (game.routes[difficulty] || game.routes.beginner);
  return { type, difficulty, route, gameKey: game.gameKey };
}

/** 결과의 약한 유형 TOP N (정답률 낮은 순 · 100% 인 유형은 제외) → 맞춤 연습 링크 */
export function buildWeakPracticeLinks(result, limit = 3) {
  const lv = normalizeMockLevel(result?.level);
  const rows = (result?.types || []).filter(
    (ty) => ty && Number(ty.total) > 0 && Number(ty.accuracy) < 100 && MOCK_PRACTICE_GAMES[ty.type]
  );
  const sorted = [...rows].sort((a, b) =>
    a.accuracy - b.accuracy ||
    (b.total - b.correct) - (a.total - a.correct) ||
    MOCK_TYPES.indexOf(a.type) - MOCK_TYPES.indexOf(b.type)
  );
  return sorted.slice(0, Math.max(0, Number(limit) || 3)).map((ty) => {
    const link = mockPracticeLink(ty.type, lv, ty.accuracy);
    return { ...link, accuracy: ty.accuracy, correct: ty.correct, total: ty.total };
  });
}
