/**
 * autoStudy.js — 🎓 2027 코리언클릭 자동 학습 1단계 (순수 로직 · 브라우저/노드 공용)
 *
 * 외부 유료 API·AI 0원. 이미 있는 말문클릭 문제은행(public/content/kcf-bank/*.json)만
 * 규칙 기반으로 골라 "오늘의 15분 자동 코스" 3단계를 만든다.
 *
 *   Step 1 (5분) 그림·동사 타이핑   — 그림 단어 + 현재·과거·미래 시제 동사 (area: typing)
 *   Step 2 (5분) 문장 나열·만들기   — 문장 조각 나열 + 문장 연결 웹진 (#/sentence-guide) (area: sentence)
 *   Step 3 (5분) 듣고 따라 말하기   — 0.75배속 → 1배속 말하기 훈련 (area: speaking)
 *
 * 이 파일은 Firestore·브라우저에 의존하지 않는다(테스트에서 그대로 import).
 */

/* ───────────── 상수 ───────────── */

export const WEEKLY_GOAL = 3;

export const STUDY_LEVELS = [
  { id: "beginner", emoji: "🌱", label: "초급", nameKey: "p15.autoStudy.levelBeginner" },
  { id: "intermediate", emoji: "🚀", label: "중급", nameKey: "p15.autoStudy.levelIntermediate" },
];

/** 월요일 시작 ~ 일요일 끝 (JS Date.getDay: 0=일 … 6=토) */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DEFAULT_SCHEDULE = { level: "beginner", days: [1, 3, 5] };

export const COURSE_STEPS = [
  { step: 1, emoji: "⌨️", minutes: 5, area: "typing", titleKey: "p15.autoStudy.step1Title", descKey: "p15.autoStudy.step1Desc" },
  { step: 2, emoji: "🧩", minutes: 5, area: "sentence", titleKey: "p15.autoStudy.step2Title", descKey: "p15.autoStudy.step2Desc" },
  { step: 3, emoji: "🎤", minutes: 5, area: "speaking", titleKey: "p15.autoStudy.step3Title", descKey: "p15.autoStudy.step3Desc" },
];

export const AREA_KEYS = {
  typing: "p15.autoStudy.areaTyping",
  sentence: "p15.autoStudy.areaSentence",
  speaking: "p15.autoStudy.areaSpeaking",
};

export const MILESTONES = [
  { id: "m3", months: 3 },
  { id: "m6", months: 6 },
  { id: "m9", months: 9 },
  { id: "m12", months: 12 },
];

/** 개별 게임 → 성장 리포트 영역 */
export function areaOfGame(gameType) {
  const g = String(gameType || "").toLowerCase();
  if (["verb_typing", "typing", "image_word_typing", "image_scene_sentence", "initial_consonant_ai", "sentence_chain_ai"].includes(g)) return "typing";
  if (["sentence_order", "sentence_transform", "fill_blank", "wrong_sentence", "word_match", "word_puzzle", "word_rush"].includes(g)) return "sentence";
  if (["listening", "listening_dictation", "listen_repeat", "tikitaka", "topik_exam", "dictation"].includes(g)) return "speaking";
  return "";
}

/* ───────────── KST 날짜 유틸 ───────────── */

const pad2 = (n) => (n < 10 ? "0" : "") + n;

/** 한국 날짜 YYYY-MM-DD (KST) */
export function kstDay(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** KST 요일 (0=일 … 6=토) */
export function kstDow(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600 * 1000);
  return d.getUTCDay();
}

/** YYYY-MM-DD → UTC ms (그 날짜 00:00 UTC 기준, 날짜 차이 계산 전용) */
function dayKeyToUtcMs(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** b - a (일 수) */
export function daysBetween(aKey, bKey) {
  const a = dayKeyToUtcMs(aKey);
  const b = dayKeyToUtcMs(bKey);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

export function addDays(key, n) {
  const ms = dayKeyToUtcMs(key);
  if (!Number.isFinite(ms)) return key;
  const d = new Date(ms + Number(n) * 86400000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** 달 더하기 — 말일이 넘치면 그 달의 마지막 날로 자른다 (1/31 + 1개월 = 2/28) */
export function addMonths(key, months) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
  if (!m) return key;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1 + Number(months);
  const targetY = y + Math.floor(mo / 12);
  const targetM = ((mo % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetY, targetM + 1, 0)).getUTCDate();
  const day = Math.min(Number(m[3]), lastDay);
  return `${targetY}-${pad2(targetM + 1)}-${pad2(day)}`;
}

/** 이번 주(월~일) KST 날짜 7개 */
export function kstWeekDates(nowMs = Date.now()) {
  const today = kstDay(nowMs);
  const dow = kstDow(nowMs); // 0=일
  const back = (dow + 6) % 7; // 월요일까지 거리
  const monday = addDays(today, -back);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/* ───────────── 스케줄 ───────────── */

function sortDays(days) {
  return WEEKDAY_ORDER.filter((d) => (days || []).includes(d));
}

/** Firestore·localStorage 에서 읽은 값을 안전한 스케줄 모양으로 */
export function normalizeSchedule(raw) {
  if (!raw || typeof raw !== "object") return null;
  const level = STUDY_LEVELS.some((l) => l.id === raw.level) ? raw.level : "beginner";
  const rawDays = Array.isArray(raw.days) ? raw.days : [];
  const days = sortDays([...new Set(rawDays.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))]).slice(0, WEEKLY_GOAL);
  const start = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.start_date || "")) ? raw.start_date : "";
  return {
    level,
    days,
    start_date: start,
    created_at: String(raw.created_at || ""),
    updated_at: String(raw.updated_at || ""),
    valid: days.length === WEEKLY_GOAL,
  };
}

/** 요일 토글 — 3개가 이미 골라져 있으면 4번째는 막는다(blocked) */
export function toggleStudyDay(currentDays, day) {
  const d = Number(day);
  const list = sortDays([...new Set((currentDays || []).map(Number))]);
  if (list.includes(d)) return { days: list.filter((x) => x !== d), blocked: false };
  if (list.length >= WEEKLY_GOAL) return { days: list, blocked: true };
  return { days: sortDays([...list, d]), blocked: false };
}

/* ───────────── 결정적 난수 (같은 날·레벨·학생 = 같은 코스) ───────────── */

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rnd) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ───────────── 채점·정규화 ───────────── */

export function normalizeAnswerText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s.,!?~"'`()[\]]/g, "")
    .trim();
}

/** 타이핑 정답 판정 — 띄어쓰기·부호는 무시한다 (한국어 입문자 배려) */
export function isTypingCorrect(input, accepted) {
  const user = normalizeAnswerText(input);
  if (!user) return false;
  const list = Array.isArray(accepted) ? accepted : [accepted];
  return list.some((a) => normalizeAnswerText(a) === user);
}

/** 문장 나열 정답 판정 */
export function isOrderCorrect(selectedTokens, question) {
  const user = normalizeAnswerText((selectedTokens || []).join(" "));
  if (!user) return false;
  const targets = [question?.answer, ...(Array.isArray(question?.acceptedAnswers) ? question.acceptedAnswers : [])];
  return targets.filter(Boolean).some((t) => normalizeAnswerText(t) === user);
}

/** 말하기 유사도(0~1) — 글자 편집거리 기반. 0.6 이상이면 통과 */
export function speechSimilarity(heard, target) {
  const a = normalizeAnswerText(heard);
  const b = normalizeAnswerText(target);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  const prev = new Array(n + 1);
  const cur = new Array(n + 1);
  for (let j = 0; j <= n; j += 1) prev[j] = j;
  for (let i = 1; i <= m; i += 1) {
    cur[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j += 1) prev[j] = cur[j];
  }
  return 1 - prev[n] / Math.max(m, n);
}

export const SPEECH_PASS_SCORE = 0.6;

/* ───────────── 문제 만들기 (기존 문제은행 재사용) ───────────── */

/** 문장 맨 끝 동사 형태를 꺼낸다: "…먹을 거예요" → "먹을 거예요", "…먹어요" → "먹어요" */
export function extractTenseVerb(sentence) {
  const tokens = String(sentence || "").trim().replace(/[.!?]+$/g, "").split(/\s+/).filter(Boolean);
  if (!tokens.length) return "";
  const last = tokens[tokens.length - 1];
  if (tokens.length >= 2 && /(?:거예요|거야|거다|것이에요)$/.test(last)) return `${tokens[tokens.length - 2]} ${last}`;
  return last;
}

function buildBlanks(sentence, answer) {
  const s = String(sentence || "").trim();
  const a = String(answer || "").trim();
  if (!a || !s.endsWith(a)) return `${s.replace(a, "___")}`;
  const prefix = s.slice(0, s.length - a.length).trim();
  return `${prefix} ___`;
}

/** 동사 시제 타이핑 — sentence_transform 의 current/past/future 를 그대로 쓴다 */
export function buildTenseQuestions(rows, rnd, { perTense = 1 } = {}) {
  const tenses = ["current", "past", "future"];
  const list = Array.isArray(rows) ? rows.filter((r) => r && r.current && r.past && r.future) : [];
  if (!list.length) return [];
  const pool = shuffle(list, rnd);
  const out = [];
  tenses.forEach((tense, idx) => {
    for (let k = 0; k < perTense; k += 1) {
      const row = pool[(idx * perTense + k) % pool.length];
      const answer = extractTenseVerb(row[tense]);
      if (!answer) continue;
      const full = String(row[tense]).trim();
      out.push({
        id: `tense:${row.code || row.base}:${tense}`,
        type: "verb_tense",
        tense,
        prompt: buildBlanks(full, answer),
        answer,
        accepted: [answer, answer.replace(/\s+/g, "")],
        hint: `${row.base || ""}`,
        meaning: row[`${tense}_en`] || row.base_en || "",
        full,
      });
    }
  });
  return out;
}

/** 그림 단어 타이핑 — image_word_typing 의 그림·낱말 재사용 */
export function buildImageWordQuestions(rows, rnd, count = 2) {
  const list = Array.isArray(rows) ? rows.filter((r) => r && r.image_url && Array.isArray(r.words) && r.words.length) : [];
  if (!list.length) return [];
  const pool = shuffle(list, rnd);
  const out = [];
  for (const row of pool) {
    if (out.length >= count) break;
    const words = row.words.filter((w) => String(w || "").trim().length >= 1);
    if (!words.length) continue;
    const word = words[Math.floor(rnd() * words.length)];
    const aliases = row.aliases && Array.isArray(row.aliases[word]) ? row.aliases[word] : [];
    const others = shuffle(words.filter((w) => w !== word), rnd).slice(0, Math.min(3, Math.max(0, words.length - 1)));
    const hintWords = shuffle([word, ...others], rnd);
    out.push({
      id: `imgword:${row.question_code || row.common_image_key}:${word}`,
      type: "image_word",
      imageUrl: row.image_url,
      prompt: word.replace(/./g, "○"),
      answer: word,
      accepted: [word, ...aliases],
      hintWords,
      meaning: "",
    });
  }
  return out;
}

/** 문장 나열 — sentence_order 의 조각·정답 재사용 */
export function buildSentenceOrderQuestions(rows, rnd, count = 4) {
  const list = Array.isArray(rows)
    ? rows.filter((r) => r && Array.isArray(r.correctOrder) && r.correctOrder.length >= 3 && r.answer)
    : [];
  if (!list.length) return [];
  const pool = shuffle(list, rnd);
  const out = [];
  for (const row of pool) {
    if (out.length >= count) break;
    const correct = row.correctOrder.map((t) => String(t));
    let chips = shuffle(correct, rnd);
    if (chips.join("|") === correct.join("|") && chips.length > 1) chips = [...chips.slice(1), chips[0]];
    out.push({
      id: `order:${row.code || row.answer}`,
      type: "sentence_order",
      tokens: chips,
      correctOrder: correct,
      answer: String(row.answer),
      acceptedAnswers: Array.isArray(row.accepted_answers) ? row.accepted_answers : [],
      meaning: String(row.meaning || ""),
    });
  }
  return out;
}

/** 듣고 따라 말하기 — 문장 나열 은행의 자연스러운 문장 재사용 */
export function buildSpeakQuestions(rows, rnd, count = 3) {
  const list = Array.isArray(rows)
    ? rows.filter((r) => r && r.answer && String(r.answer).length >= 6 && String(r.answer).length <= 42)
    : [];
  if (!list.length) return [];
  const pool = shuffle(list, rnd);
  const seen = new Set();
  const out = [];
  for (const row of pool) {
    if (out.length >= count) break;
    const sentence = String(row.answer).trim();
    if (seen.has(sentence)) continue;
    seen.add(sentence);
    out.push({
      id: `speak:${row.code || sentence}`,
      type: "speak",
      sentence,
      meaning: String(row.meaning || ""),
    });
  }
  return out;
}

/**
 * 오늘의 15분 자동 코스 만들기 — 규칙 기반 · 같은 날·레벨·학생이면 항상 같은 코스.
 * @param {object} args { level, dateKey, uid, banks:{ imageWords, transforms, orderRows } }
 */
export function buildTodayCourse({ level = "beginner", dateKey = kstDay(), uid = "", banks = {} } = {}) {
  const lvl = level === "intermediate" ? "intermediate" : "beginner";
  const rnd = mulberry32(hashSeed(`${dateKey}|${lvl}|${uid || "guest"}`));

  const imageQs = buildImageWordQuestions(banks.imageWords || [], rnd, 2);
  const tenseRows = lvl === "intermediate" ? [].concat(banks.transformsIntermediate || [], banks.transforms || []) : (banks.transforms || []);
  const tenseQs = buildTenseQuestions(tenseRows, rnd, { perTense: 1 });
  const step1 = shuffle([...imageQs, ...tenseQs], rnd);

  const orderRows = lvl === "intermediate"
    ? [].concat(banks.orderRowsIntermediate || [], banks.orderRows || [])
    : (banks.orderRows || []);
  const step2 = buildSentenceOrderQuestions(orderRows, rnd, 4);
  const step3 = buildSpeakQuestions(shuffle(orderRows, rnd), rnd, 3);

  return {
    date: dateKey,
    level: lvl,
    steps: [
      { step: 1, kind: "typing", area: "typing", minutes: 5, questions: step1 },
      { step: 2, kind: "order", area: "sentence", minutes: 5, questions: step2 },
      { step: 3, kind: "speak", area: "speaking", minutes: 5, questions: step3 },
    ],
  };
}

/* ───────────── 학습 기록(log) 집계 ───────────── */

export const EMPTY_LOG = { start_date: "", entries: [] };

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** 기록 1건을 안전한 모양으로 */
export function normalizeLogEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim();
  if (!id) return null;
  const atMs = Date.parse(raw.at || "") || Date.now();
  const at = new Date(atMs).toISOString();
  const total = Math.max(0, Math.round(num(raw.total)));
  const correct = Math.min(total, Math.max(0, Math.round(num(raw.correct))));
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  const score = Math.max(0, Math.min(100, Math.round(num(raw.score != null ? raw.score : accuracy))));
  // 2단계: 그 날 틀린 문항(최대 5개)을 남겨 목요일 방탈출이 '오답 우선'으로 다시 낼 수 있게 한다.
  const wrong = Array.isArray(raw.wrong) ? raw.wrong.map(normalizeWrongItem).filter(Boolean).slice(0, 5) : [];
  return {
    id,
    at,
    date: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.date || "")) ? raw.date : kstDay(atMs),
    source: raw.source === "game" ? "game" : "course",
    game: String(raw.game || (raw.source === "game" ? "game" : "auto_course")),
    area: raw.area === "typing" || raw.area === "sentence" || raw.area === "speaking" ? raw.area : areaOfGame(raw.game),
    step: raw.step ? Math.max(1, Math.min(3, Math.round(num(raw.step)))) : 0,
    level: raw.level === "intermediate" ? "intermediate" : raw.level === "beginner" ? "beginner" : "",
    total,
    correct,
    accuracy,
    score,
    minutes: Math.max(1, Math.min(120, Math.round(num(raw.minutes) || 1))),
    ...(wrong.length ? { wrong } : {}),
  };
}

/** 오답 기록 1건(목요일 방탈출 출제용) — 작고 안전한 필드만 남긴다 */
export function normalizeWrongItem(raw) {
  if (!raw || typeof raw !== "object") return null;
  const str = (v, max = 160) => String(v == null ? "" : v).trim().slice(0, max);
  const answer = str(raw.answer, 80);
  if (!answer) return null;
  const type = str(raw.type, 24) || "typing";
  const item = {
    id: str(raw.id, 120),
    type,
    prompt: str(raw.prompt, 240),
    answer,
  };
  if (Array.isArray(raw.options) && raw.options.length) item.options = raw.options.slice(0, 4).map((o) => str(o, 80)).filter(Boolean);
  if (Array.isArray(raw.tokens) && raw.tokens.length) item.tokens = raw.tokens.slice(0, 8).map((t) => str(t, 40)).filter(Boolean);
  if (Array.isArray(raw.correctOrder) && raw.correctOrder.length) item.correctOrder = raw.correctOrder.slice(0, 8).map((t) => str(t, 40)).filter(Boolean);
  if (Array.isArray(raw.accepted) && raw.accepted.length) item.accepted = raw.accepted.slice(0, 4).map((a) => str(a, 80)).filter(Boolean);
  if (Array.isArray(raw.hintWords) && raw.hintWords.length) item.hintWords = raw.hintWords.slice(0, 5).map((a) => str(a, 40)).filter(Boolean);
  const hint = str(raw.hint, 120);
  if (hint) item.hint = hint;
  const meaning = str(raw.meaning, 200);
  if (meaning) item.meaning = meaning;
  const imageUrl = str(raw.imageUrl, 300);
  if (/^https:\/\//.test(imageUrl)) item.imageUrl = imageUrl;
  return item;
}

/** 기록 배열 합치기 — 같은 id 는 한 번만 (최신 at 우선) */
export function mergeEntries(a = [], b = []) {
  const map = new Map();
  [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].forEach((raw) => {
    const e = normalizeLogEntry(raw);
    if (!e) return;
    const prev = map.get(e.id);
    if (!prev || String(e.at) >= String(prev.at)) map.set(e.id, e);
  });
  return [...map.values()].sort((x, y) => String(x.at).localeCompare(String(y.at)));
}

/**
 * 기록 배열 → 날짜별 집계 (읽을 때마다 계산하므로 중복 합산이 없다).
 * days[date] = { total, correct, accuracy, minutes, count, steps:{1?,2?,3?}, areas:{typing?,sentence?,speaking?}, courseCompleted }
 */
export function aggregateLog(entries = [], startDate = "") {
  const list = mergeEntries(entries, []);
  const days = {};
  list.forEach((e) => {
    const d = days[e.date] || {
      date: e.date,
      total: 0,
      correct: 0,
      accuracy: 0,
      minutes: 0,
      count: 0,
      steps: {},
      areas: {},
      courseCompleted: false,
    };
    d.total += e.total;
    d.correct += e.correct;
    d.minutes += e.minutes;
    d.count += 1;
    if (e.area) {
      const a = d.areas[e.area] || { total: 0, correct: 0, count: 0, scoreSum: 0 };
      a.total += e.total;
      a.correct += e.correct;
      a.count += 1;
      a.scoreSum += e.score;
      d.areas[e.area] = a;
    }
    if (e.source === "course" && e.step) {
      const prev = d.steps[e.step];
      if (!prev || String(e.at) >= String(prev.at)) d.steps[e.step] = e;
    }
    d.accuracy = d.total > 0 ? Math.round((d.correct / d.total) * 100) : 0;
    d.courseCompleted = !!(d.steps[1] && d.steps[2] && d.steps[3]);
    days[e.date] = d;
  });
  const dateKeys = Object.keys(days).sort();
  const firstDate = startDate || (dateKeys[0] || "");
  return {
    start_date: firstDate,
    days,
    dateKeys,
    entries: list.slice(-1200),
    totals: {
      studyDays: dateKeys.length,
      courses: dateKeys.filter((k) => days[k].courseCompleted).length,
      questions: list.reduce((s, e) => s + e.total, 0),
      correct: list.reduce((s, e) => s + e.correct, 0),
      minutes: list.reduce((s, e) => s + e.minutes, 0),
    },
  };
}

/** 게임 결과(gameData) → learning_logs 기록 1건 (중복 없는 결정적 id) */
export function gameDataToLogEntry(gameData = {}) {
  const game = String(gameData.gameType || gameData.game || "game");
  const endedAt = gameData.endedAt || gameData.ended_at || new Date().toISOString();
  const atMs = Date.parse(endedAt) || Date.now();
  const sessionKey = String(
    gameData.clientLearningSessionId || gameData.client_learning_session_id || gameData.clientSessionId || gameData.client_session_id || `${game}:${endedAt}`
  );
  const records = Array.isArray(gameData.answerRecords) ? gameData.answerRecords : [];
  const total = Number(gameData.totalQuestions) || records.length || (Number(gameData.correctCount) || 0) + (Number(gameData.wrongCount) || 0);
  const correct = records.length ? records.filter((r) => r && r.isCorrect).length : Number(gameData.correctCount) || 0;
  let minutes = 1;
  const startMs = Date.parse(gameData.startedAt || gameData.started_at || "") || 0;
  if (startMs && atMs > startMs) minutes = Math.max(1, Math.round((atMs - startMs) / 60000));
  return normalizeLogEntry({
    id: `game:${sessionKey}`,
    at: new Date(atMs).toISOString(),
    date: kstDay(atMs),
    source: "game",
    game,
    area: areaOfGame(game),
    total,
    correct,
    accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    score: Number(gameData.score) || 0,
    minutes,
  });
}

/* ───────────── 주 3회 출석·이행 신호등 ───────────── */

function dayHasActivity(d) {
  return !!(d && (d.total > 0 || d.courseCompleted || d.count > 0));
}

/**
 * 이번 주(월~일) 출석 상태.
 *   🟢 green  : 지금까지 해야 할 요일을 모두 했어요 (정상)
 *   🟡 yellow : 오늘 할 차례 / 이번 주 첫 요일 전 (주의·대기)
 *   🔴 red    : 지나간 학습 요일을 빠졌어요 (미이행)
 *   none      : 스케줄 없음
 */
export function computeWeekStatus({ schedule = null, log = null, nowMs = Date.now() } = {}) {
  const sched = schedule && schedule.valid !== false ? normalizeSchedule(schedule) : null;
  if (!sched || !sched.valid) {
    return { status: "none", weekDates: kstWeekDates(nowMs), todayKey: kstDay(nowMs), scheduled: [], done: [], due: [], missed: [], doneCount: 0, dueCount: 0, goal: WEEKLY_GOAL, todayScheduled: false, todayDone: false };
  }
  const days = (log && log.days) || aggregateLog(log && log.entries ? log.entries : [], sched.start_date).days;
  const weekDates = kstWeekDates(nowMs);
  const today = kstDay(nowMs);
  const dowOf = (key) => {
    const ms = dayKeyToUtcMs(key);
    return new Date(ms).getUTCDay();
  };
  const scheduled = weekDates.filter((k) => sched.days.includes(dowOf(k)));
  const done = scheduled.filter((k) => k <= today && dayHasActivity(days[k]));
  const due = scheduled.filter((k) => k <= today);
  const missed = due.filter((k) => k < today && !dayHasActivity(days[k]));
  const todayScheduled = scheduled.includes(today);
  const todayDone = !!days[today] && dayHasActivity(days[today]);
  let status = "yellow";
  if (missed.length > 0) status = "red";
  else if (due.length > 0 && done.length === due.length) status = "green";
  else status = "yellow";
  return {
    status,
    weekDates,
    todayKey: today,
    scheduled,
    done,
    due,
    missed,
    doneCount: done.length,
    dueCount: due.length,
    goal: sched.days.length || WEEKLY_GOAL,
    todayScheduled,
    todayDone,
  };
}

export function trafficEmoji(status) {
  return status === "green" ? "🟢" : status === "yellow" ? "🟡" : status === "red" ? "🔴" : "⚪";
}

/* ───────────── 3·6·9·12개월 성장 리포트 ───────────── */

function summarizeRange(dateKeys, days) {
  const keys = (dateKeys || []).filter((k) => days[k]);
  let total = 0;
  let correct = 0;
  let courses = 0;
  let studyDays = 0;
  let minutes = 0;
  const areas = { typing: { total: 0, correct: 0, scoreSum: 0, count: 0 }, sentence: { total: 0, correct: 0, scoreSum: 0, count: 0 }, speaking: { total: 0, correct: 0, scoreSum: 0, count: 0 } };
  keys.forEach((k) => {
    const d = days[k];
    if (!d || d.total <= 0) return;
    studyDays += 1;
    total += d.total;
    correct += d.correct;
    minutes += d.minutes;
    if (d.courseCompleted) courses += 1;
    Object.keys(areas).forEach((a) => {
      const src = d.areas && d.areas[a];
      if (!src) return;
      areas[a].total += src.total;
      areas[a].correct += src.correct;
      areas[a].scoreSum += src.scoreSum;
      areas[a].count += src.count;
    });
  });
  const areaAvg = {};
  Object.keys(areas).forEach((a) => {
    areaAvg[a] = areas[a].total > 0 ? Math.round((areas[a].correct / areas[a].total) * 100) : null;
  });
  return {
    studyDays,
    courses,
    questions: total,
    correct,
    minutes,
    accuracy: total > 0 ? Math.round((correct / total) * 100) : null,
    areaAvg,
  };
}

/** 기간 안에서 앞부분(첫 7일)과 뒷부분(마지막 7일)을 비교해 정답률 변화·오답 감소율을 구한다. 실제 기록이 모자라면 null */
function computeChange(dateKeys, days) {
  const active = dateKeys.filter((k) => days[k] && days[k].total > 0);
  if (active.length < 2) return { earlyAcc: null, lateAcc: null, accuracyDelta: null, wrongReductionPct: null };
  const earlyKeys = active.slice(0, 7);
  const lateKeys = active.slice(-7);
  const earlySet = new Set(earlyKeys);
  let lateOnly = lateKeys.filter((k) => !earlySet.has(k));
  if (!lateOnly.length && active.length >= 4) {
    const half = Math.floor(active.length / 2);
    lateOnly = active.slice(half);
  }
  if (!lateOnly.length) return { earlyAcc: null, lateAcc: null, accuracyDelta: null, wrongReductionPct: null };
  const early = summarizeRange(earlyKeys, days);
  const late = summarizeRange(lateOnly, days);
  if (early.accuracy == null || late.accuracy == null) return { earlyAcc: null, lateAcc: null, accuracyDelta: null, wrongReductionPct: null };
  const earlyWrong = 100 - early.accuracy;
  const lateWrong = 100 - late.accuracy;
  return {
    earlyAcc: early.accuracy,
    lateAcc: late.accuracy,
    accuracyDelta: late.accuracy - early.accuracy,
    wrongReductionPct: earlyWrong > 0 ? Math.round(((earlyWrong - lateWrong) / earlyWrong) * 100) : null,
  };
}

/**
 * 시작일 기준 3·6·9·12개월 성장 리포트.
 *  · reached(도달)      : 기간이 지났다 → 그 기간의 실제 수치 + 변화
 *  · in_progress(진행 중): 지금 채우는 중인 첫 번째 목표 → 지금까지의 실제 수치
 *  · upcoming(예정)     : 아직 기간 전 → 수치 없음(가짜 숫자 금지), 예정 날짜만
 */
export function computeGrowthReport({ schedule = null, log = null, nowMs = Date.now() } = {}) {
  const sched = schedule ? normalizeSchedule(schedule) : null;
  const agg = aggregateLog(log && log.entries ? log.entries : [], (sched && sched.start_date) || (log && log.start_date) || "");
  const days = agg.days;
  const today = kstDay(nowMs);
  const earliest = agg.dateKeys[0] || "";
  const startDate = (sched && sched.start_date) || (log && log.start_date) || earliest || today;
  const dayIndex = Math.max(0, daysBetween(startDate, today));

  const milestones = MILESTONES.map((m) => {
    const date = addMonths(startDate, m.months);
    const totalDays = Math.max(1, daysBetween(startDate, date));
    const elapsedDays = Math.min(totalDays, Math.max(0, daysBetween(startDate, today)));
    const reached = today >= date;
    return { ...m, date, totalDays, elapsedDays, progressPct: Math.round((elapsedDays / totalDays) * 100), reached };
  });

  let firstUnreachedTaken = false;
  const out = milestones.map((m) => {
    let status;
    if (m.reached) status = "reached";
    else if (!firstUnreachedTaken) {
      status = "in_progress";
      firstUnreachedTaken = true;
    } else status = "upcoming";
    // reached 여부와 관계없이 "지금까지"의 실제 기록만 계산한다(예정 칸은 화면에서 숫자를 숨긴다).
    const windowEnd = m.reached ? m.date : today;
    const windowKeys = agg.dateKeys.filter((k) => k >= startDate && k <= windowEnd);
    const metrics = windowKeys.length ? summarizeRange(windowKeys, days) : summarizeRange([], days);
    const change = windowKeys.length ? computeChange(windowKeys, days) : { earlyAcc: null, lateAcc: null, accuracyDelta: null, wrongReductionPct: null };
    return {
      id: m.id,
      months: m.months,
      date: m.date,
      totalDays: m.totalDays,
      elapsedDays: m.elapsedDays,
      progressPct: m.progressPct,
      reached: m.reached,
      status,
      metrics,
      change,
    };
  });

  return {
    startDate,
    today,
    dayIndex,
    level: sched ? sched.level : "beginner",
    days: sched ? sched.days : [],
    milestones: out,
    current: summarizeRange(agg.dateKeys.filter((k) => k >= startDate), days),
    hasAnyData: agg.dateKeys.length > 0,
  };
}

/** 오늘의 코스 완료 상태 (my-learning 카드 표시용) */
export function todayCourseStatus(log = null, schedule = null, nowMs = Date.now()) {
  const today = kstDay(nowMs);
  const agg = log && log.days ? log : aggregateLog(log && log.entries ? log.entries : [], schedule && schedule.start_date);
  const d = agg.days ? agg.days[today] : null;
  const done = [1, 2, 3].filter((s) => d && d.steps && d.steps[s]);
  const activeStep = [1, 2, 3].find((s) => !done.includes(s)) || 4;
  return { today, doneSteps: done, doneCount: done.length, activeStep, courseCompleted: done.length === 3 };
}
