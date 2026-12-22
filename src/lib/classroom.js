/**
 * classroom.js — 🎓 말문클릭 교실 · 💡 4칸 불빛 순서 공부 길 (2027 Auto-Linked Classroom)
 *
 * - `말문클릭`(korean-click-flow) = 공부하는 곳 (교재·웹진·복습·불빛길·관리자)
 * - `말문 월드`(malmun-3d-town)   = 3D 게임·시험 보는 곳 (카훗처럼 혼자 문제풀이 → 스탬프)
 *
 * 두 사이트는 같은 도메인(https://henry88587113-tech.github.io) 아래에 있어
 * localStorage 를 공유한다 → 이메일 없이도 안전하게(0원) 스탬프를 건네받는 다리(bridge)로 쓴다.
 *   · korean-click-flow → 말문 월드 : URL 쿼리 + `mm_classroom_ctx_v1`
 *   · 말문 월드 → korean-click-flow : `mm_classroom_stamps_v1` 대기열 → 마이페이지에서 Firestore 로 동기화
 * 어디에도 이메일·이름은 넣지 않는다(URL·공개 읽기 컬렉션에 개인정보 0).
 */

export const MALMUN_WORLD_URL = "https://henry88587113-tech.github.io/malmun-3d-town/";
export const CLASSROOM_RETURN_URL =
  "https://henry88587113-tech.github.io/korean-click-flow/#/my-learning";

export const CLASSROOM_BRIDGE_KEYS = {
  ctx: "mm_classroom_ctx_v1",
  queue: "mm_classroom_stamps_v1",
};

export const CLASSROOM_STEP_COUNT = 4;
export const CLASSROOM_WEEK_COUNT = 5;

/** 교실 정의 — 주 1~5주차 교재(실제 교재 라이브러리 slug) + 말문 월드 테마 */
export const CLASSROOM_CLASSES = [
  {
    id: "beginner",
    emoji: "🌱",
    levelRange: "Lv.1~5",
    nameKey: "p11.classroom.classBeginner",
    subKey: "p11.classroom.classBeginnerSub",
    accent: "#16a34a",
    weeks: [
      { week: 1, theme: "cafe", emoji: "☕", bookSlug: "korean-basics-1", bookKey: "p11.classroom.bookB1" },
      { week: 2, theme: "conv", emoji: "🏪", bookSlug: "malmun-book-8b8129", bookKey: "p11.classroom.bookB2" },
      { week: 3, theme: "cafe", emoji: "☕", bookSlug: "beginner-korean-3-basic-sentence-practice", bookKey: "p11.classroom.bookB3" },
      { week: 4, theme: "conv", emoji: "🏪", bookSlug: "beginner-korean-4-past-tense-speaking-practice", bookKey: "p11.classroom.bookB4" },
      { week: 5, theme: "cafe", emoji: "☕", bookSlug: "beginner-korean-5-everyday-verb-practice", bookKey: "p11.classroom.bookB5" },
    ],
  },
  {
    id: "intermediate",
    emoji: "🚀",
    levelRange: "Lv.6~10",
    nameKey: "p11.classroom.classIntermediate",
    subKey: "p11.classroom.classIntermediateSub",
    accent: "#4f46e5",
    weeks: [
      { week: 1, theme: "hospital", emoji: "🏥", bookSlug: "korean-conversation-2", bookKey: "p11.classroom.bookI1" },
      { week: 2, theme: "subway", emoji: "🚇", bookSlug: "malmun-book-a59c3c", bookKey: "p11.classroom.bookI2" },
      { week: 3, theme: "hospital", emoji: "🏥", bookSlug: "korean-beginner-1-listen-repeat", bookKey: "p11.classroom.bookI3" },
      { week: 4, theme: "subway", emoji: "🚇", bookSlug: "malmoonclick-korean-listening-speaking-2", bookKey: "p11.classroom.bookI4" },
      { week: 5, theme: "hospital", emoji: "🏥", bookSlug: "korean-topik-listening", bookKey: "p11.classroom.bookI5" },
    ],
  },
];

export const CLASSROOM_THEME_KEYS = {
  cafe: "p11.classroom.themeCafe",
  conv: "p11.classroom.themeConv",
  hospital: "p11.classroom.themeHospital",
  subway: "p11.classroom.themeSubway",
};

export const CLASSROOM_STEP_KEYS = [
  { step: 1, emoji: "📖", titleKey: "p11.classroom.step1", descKey: "p11.classroom.step1d" },
  { step: 2, emoji: "🎮", titleKey: "p11.classroom.step2", descKey: "p11.classroom.step2d" },
  { step: 3, emoji: "🔁", titleKey: "p11.classroom.step3", descKey: "p11.classroom.step3d" },
  { step: 4, emoji: "🎓", titleKey: "p11.classroom.step4", descKey: "p11.classroom.step4d" },
];

export function getClassDef(classId) {
  return CLASSROOM_CLASSES.find((c) => c.id === classId) || null;
}

export function getWeekDef(classId, week) {
  const cls = getClassDef(classId);
  if (!cls) return null;
  return cls.weeks.find((w) => Number(w.week) === Number(week)) || null;
}

export function themeKeyOf(theme) {
  return CLASSROOM_THEME_KEYS[theme] || CLASSROOM_THEME_KEYS.cafe;
}

export function themeEmojiOf(theme) {
  return { cafe: "☕", conv: "🏪", hospital: "🏥", subway: "🚇" }[theme] || "☕";
}

/* ───────────── 안전한 익명 학생 ID (이메일·uid 노출 금지) ───────────── */

function djb2(str, seed = 5381) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) h = ((Math.imul(h, 33) + str.charCodeAt(i)) >>> 0);
  return h.toString(36);
}

/** Firebase uid → 공개되어도 안전한 불투명 sid (되돌릴 수 없는 해시, 이메일 없음) */
export function classroomSid(uid) {
  const raw = String(uid || "");
  if (!raw) return "";
  return `c${djb2(`${raw}#malmun-classroom-α`)}${djb2(`${raw}#malmun-classroom-β`, 7919)}`;
}

/* ───────────── 말문 월드 링크 · 다리(bridge) 컨텍스트 ───────────── */

export function buildMalmunWorldUrl({ sid, cls, week, theme }) {
  const q = new URLSearchParams();
  q.set("from", "malmun");
  if (sid) q.set("sid", String(sid));
  if (cls) q.set("cls", String(cls));
  if (week) q.set("week", String(week));
  if (theme) q.set("theme", String(theme));
  q.set("return", CLASSROOM_RETURN_URL);
  return `${MALMUN_WORLD_URL}?${q.toString()}`;
}

/** 말문 월드로 떠나기 직전, 다리 컨텍스트를 같은 도메인 localStorage 에 적어 둔다. */
export function saveClassroomBridgeContext(ctx, storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage || !ctx) return;
  try {
    storage.setItem(
      CLASSROOM_BRIDGE_KEYS.ctx,
      JSON.stringify({ ...ctx, ts: Date.now() })
    );
  } catch (e) {
    /* 저장 실패는 치명적이지 않음(URL 쿼리로도 전달됨) */
  }
}

export function readClassroomBridgeContext(storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(CLASSROOM_BRIDGE_KEYS.ctx);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (e) {
    return null;
  }
}

/* ───────────── 진행(progress) 상태 계산 ─────────────
 * progress 맵 = { beginner: { w1: { s1: {done, at}, s2: {done, at, score, wrong_count, ...} } } }
 * Firestore 문서 모양({ class_id, progress: {…}, last_active_at })을 그대로 넣어도 된다.
 */

function mapOf(progress) {
  if (
    progress &&
    typeof progress === "object" &&
    progress.progress &&
    typeof progress.progress === "object" &&
    !progress.beginner &&
    !progress.intermediate
  ) {
    return progress.progress;
  }
  return progress && typeof progress === "object" ? progress : {};
}

export function stepOf(progress, cls, week, step) {
  const map = mapOf(progress);
  const node = map && map[cls] && map[cls][`w${week}`] && map[cls][`w${week}`][`s${step}`];
  return node && typeof node === "object" ? node : null;
}

export function isStepDone(progress, cls, week, step) {
  return !!(stepOf(progress, cls, week, step) || {}).done;
}

/** 해당 주차의 4칸 상태: [{step, done, data}] */
export function getWeekSteps(progress, cls, week) {
  const out = [];
  for (let s = 1; s <= CLASSROOM_STEP_COUNT; s += 1) {
    const data = stepOf(progress, cls, week, s);
    out.push({ step: s, done: !!(data && data.done), data: data || null });
  }
  return out;
}

export function isWeekComplete(progress, cls, week) {
  for (let s = 1; s <= CLASSROOM_STEP_COUNT; s += 1) {
    if (!isStepDone(progress, cls, week, s)) return false;
  }
  return true;
}

/** 지금 공부할 주차 = 1..5 중 아직 4칸을 다 못 켠 첫 주차 (모두 끝났으면 5) */
export function getActiveWeek(progress, cls) {
  for (let w = 1; w <= CLASSROOM_WEEK_COUNT; w += 1) {
    if (!isWeekComplete(progress, cls, w)) return w;
  }
  return CLASSROOM_WEEK_COUNT;
}

/** 그 주차에서 지금 켜야 할 불빛 = 1..4 중 아직 안 켠 첫 칸 (다 켰으면 5) */
export function getActiveStep(progress, cls, week) {
  for (let s = 1; s <= CLASSROOM_STEP_COUNT; s += 1) {
    if (!isStepDone(progress, cls, week, s)) return s;
  }
  return CLASSROOM_STEP_COUNT + 1;
}

/** 주차 잠금: 지금 공부할 주차까지만 열림 */
export function isWeekUnlocked(progress, cls, week) {
  return Number(week) <= getActiveWeek(progress, cls);
}

export function countDoneSteps(progress, cls, week) {
  return getWeekSteps(progress, cls, week).filter((x) => x.done).length;
}

export function countDoneWeeks(progress, cls) {
  let n = 0;
  for (let w = 1; w <= CLASSROOM_WEEK_COUNT; w += 1) {
    if (isWeekComplete(progress, cls, w)) n += 1;
  }
  return n;
}

/* ───────────── 스탬프 기록 ───────────── */

export function normalizeStamp(raw) {
  if (!raw || typeof raw !== "object") return null;
  const cls = raw.cls || raw.class_id || "";
  const week = Number(raw.week) || 0;
  if (!cls || !week) return null;
  const correct = Number(raw.correct) || 0;
  const total = Number(raw.total) || 0;
  const wrong = raw.wrong_count != null ? Number(raw.wrong_count) : Math.max(0, total - correct);
  return {
    id: String(raw.id || ""),
    sid: String(raw.sid || ""),
    cls,
    week,
    theme: String(raw.theme || "cafe"),
    level: String(raw.level || (cls === "intermediate" ? "inter" : "beginner")),
    score: Number(raw.score) || 0,
    correct,
    total,
    wrong_count: Number.isFinite(wrong) ? wrong : 0,
    accuracy: Number(raw.accuracy) || (total ? Math.round((correct / total) * 100) : 0),
    duration_ms: Number(raw.duration_ms || raw.durationMs) || 0,
    completed_at: String(raw.completed_at || raw.endedAt || new Date().toISOString()),
    source: String(raw.source || "malmun-3d-town"),
    mode: String(raw.mode || "quiz"),
    // 🎤 말문 월드 0.75x 따라 말하기 익명 누적 — 스탬프에 함께 실려 와 통합 공부 현황에 표시된다.
    shadowAttempts: Math.max(0, Number(raw.shadowAttempts ?? raw.shadow_attempts) || 0),
    shadowPassed: Math.max(0, Number(raw.shadowPassed ?? raw.shadow_passed) || 0),
    lastShadowAt: String(raw.lastShadowAt || raw.last_shadow_at || ""),
    // 🏃 말문 월드 일상 동사 60 · 3시제 학습이력 — 스탬프에 함께 실려 오면 보존한다(없으면 null).
    verbStats: normalizeVerbStats(raw.verbStats ?? raw.verb_stats),
  };
}

/* ───────────── 🎤 0.75x 따라 말하기 연습 (kcf.shadow_practice.v1) ─────────────
 * 말문 월드(malmun-3d-town)가 같은 도메인 localStorage 에 익명 누적으로 쌓아 두는 카운터.
 * 이름·이메일 없이 숫자만 담는다. 스탬프(Firestore) 값과 이 기기 값을 합쳐 가장 큰 값을 쓴다.
 */

export const SHADOW_PRACTICE_KEY = "kcf.shadow_practice.v1";

export function readShadowPractice(storage = null) {
  const ls = safeStorage(storage);
  if (!ls) return { shadowAttempts: 0, shadowPassed: 0, lastShadowAt: "" };
  try {
    const o = JSON.parse(ls.getItem(SHADOW_PRACTICE_KEY) || "{}") || {};
    return {
      shadowAttempts: Math.max(0, Number(o.shadowAttempts) || 0),
      shadowPassed: Math.max(0, Number(o.shadowPassed) || 0),
      lastShadowAt: o.lastShadowAt ? String(o.lastShadowAt) : "",
    };
  } catch (e) {
    return { shadowAttempts: 0, shadowPassed: 0, lastShadowAt: "" };
  }
}

/* ───────────── 🏃 말문 월드 일상 동사 60 · 3시제 학습이력 (kcf.shadow_practice.v1 의 verbStats) ─────────────
 * 말문 월드(malmun-3d-town)가 같은 도메인 localStorage `kcf.shadow_practice.v1` 안에
 *   verbStats: { totalCompleted, totalVerbs: 60, packsCompleted, byTense: { present: {done,total}, past: {done,total}, future: {done,total} }, updatedAt }
 * 형태로 함께 써 둔다. 스탬프(classroom-bridge)에도 같은 모양이 실려 올 수 있다. 이름·이메일 없음.
 */

export const VERB_TOTAL_DEFAULT = 60;
export const VERB_TENSES = ["past", "present", "future"];

export function normalizeVerbStats(raw) {
  if (!raw || typeof raw !== "object") return null;
  const hasAny = raw.totalCompleted != null || raw.packsCompleted != null || raw.totalVerbs != null
    || (raw.byTense && typeof raw.byTense === "object");
  if (!hasAny) return null;
  const byTenseIn = raw.byTense && typeof raw.byTense === "object" ? raw.byTense : {};
  const tense = (k) => {
    const node = byTenseIn[k] && typeof byTenseIn[k] === "object" ? byTenseIn[k] : {};
    return { done: Math.max(0, Number(node.done) || 0), total: Math.max(0, Number(node.total) || 0) };
  };
  const totalVerbs = Math.max(1, Number(raw.totalVerbs) || VERB_TOTAL_DEFAULT);
  const totalCompleted = Math.min(totalVerbs, Math.max(0, Number(raw.totalCompleted) || 0));
  const packsCompleted = Math.max(0, Number(raw.packsCompleted) || 0);
  return {
    totalCompleted,
    totalVerbs,
    packsCompleted,
    byTense: { present: tense("present"), past: tense("past"), future: tense("future") },
    updatedAt: raw.updatedAt ? String(raw.updatedAt) : "",
  };
}

/** 말문 월드가 localStorage `kcf.shadow_practice.v1` 에 함께 써 둔 동사 학습이력(없으면 null) */
export function readVerbStats(storage = null) {
  const ls = safeStorage(storage);
  if (!ls) return null;
  try {
    const o = JSON.parse(ls.getItem(SHADOW_PRACTICE_KEY) || "{}") || {};
    return normalizeVerbStats(o.verbStats);
  } catch (e) {
    return null;
  }
}

export function sortStampsDesc(stamps = []) {
  return [...stamps].sort((a, b) => String(b.completed_at || "").localeCompare(String(a.completed_at || "")));
}

export function latestStampFor(stamps = [], cls, week) {
  const hit = sortStampsDesc(stamps).find((s) => s.cls === cls && Number(s.week) === Number(week));
  return hit || null;
}

/* ───────────── 관리자 신호등 (🟢 완료 / 🟡 진행 중 / 🔴 미접속) ───────────── */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 학생 1명의 신호등 상태.
 *   🟢 green  : 이번 주 불빛 4개를 모두 켰어요 (이번 주 완료)
 *   🟡 yellow : 진행 중 (이번 주에 1칸 이상 켰거나 최근 3일 안에 들어왔어요)
 *   🔴 red    : 3일 넘게 들어오지 않았어요 (또는 아직 아무 불빛도 안 켰어요)
 */
export function computeTrafficLight({ progress, stamps = [], nowMs = Date.now(), classId = null }) {
  const cls = classId || (progress && progress.class_id) || "beginner";
  const activeWeek = getActiveWeek(progress, cls);
  // 방금 주차를 다 켰으면(다음 주차를 아직 안 시작) 그 완료한 주차를 보여 준다.
  const activeWeekDone = countDoneSteps(progress, cls, activeWeek);
  const week = activeWeek > 1 && activeWeekDone === 0 ? activeWeek - 1 : activeWeek;
  const activeStep = getActiveStep(progress, cls, week);
  const doneThisWeek = countDoneSteps(progress, cls, week);
  const weekCompleted = isWeekComplete(progress, cls, week);
  const doneWeeks = countDoneWeeks(progress, cls);
  const lastActive = progress ? Date.parse(progress.last_active_at || progress.updated_at || "") || 0 : 0;
  const recent = lastActive > 0 && nowMs - lastActive <= 3 * DAY_MS;
  const myStamps = sortStampsDesc(stamps.filter((s) => s.cls === cls));
  const lastStamp = myStamps[0] || null;

  let status = "red";
  if (weekCompleted && recent) status = "green";
  else if (recent) status = "yellow";
  else status = "red";

  return {
    cls,
    week,
    activeStep,
    doneThisWeek,
    weekCompleted,
    doneWeeks,
    stampsCount: myStamps.length,
    lastStamp,
    lastActiveAt: lastActive ? new Date(lastActive).toISOString() : "",
    status,
  };
}

export function trafficEmoji(status) {
  return status === "green" ? "🟢" : status === "yellow" ? "🟡" : "🔴";
}

/** 관리자 [📋 리마인드 문구 복사] — 비활성/미완료 학생에게 보낼 다정한 한국어 한 통 */
export function buildReminderText({ name, cls, week, activeStep }) {
  const classLabel = cls === "intermediate" ? "중급반" : "초급반";
  const who = name ? `${name}님` : "학생";
  const stepLine = {
    1: "① 웹진·교재 공부",
    2: "② 말문 월드 3D 게임 시험",
    3: "③ 오답·30초 복습",
    4: "④ 목요일 Zoom 게임 시험",
  }[activeStep] || "이번 주 불빛";
  return (
    `${who}, 안녕하세요! 말문클릭 ${classLabel} ${week}주차 💡 불빛 공부 길이 기다리고 있어요.\n` +
    `지금 켜야 할 불빛은 ${stepLine} 이에요.\n` +
    `말문클릭 마이페이지에 들어가면 다음에 할 일이 반짝반짝 빛나요. 5분만 천천히 해 봐요! 화이팅! 🎓`
  );
}

/** Firestore classroom_progress 문서 형태 만들기(처음 저장용) */
export function blankProgressDoc({ sid, uid, cls }) {
  const now = new Date().toISOString();
  return {
    sid,
    owner_user_id: uid,
    class_id: cls,
    progress: {},
    created_date: now,
    updated_at: now,
    last_active_at: now,
  };
}

/** 서버 문서 + 스탬프 목록에서 "완료한 교재 slug" 로 1단계 자동 완료 여부를 판단 */
export function bookCompletionPatch({ completedSlugs, cls, week, bookSlug }) {
  if (!completedSlugs || !bookSlug) return null;
  const hit = completedSlugs instanceof Set ? completedSlugs.has(bookSlug) : Array.isArray(completedSlugs) && completedSlugs.includes(bookSlug);
  if (!hit) return null;
  return { cls, week, step: 1 };
}

/* ───────────── 4가지 테마(카페·편의점·병원·지하철) ↔ 실제 살아 있는 웹진(교재) 링크 ─────────────
 * 말문 월드(3D)에서 틀린 문제를 만나면, 그 주제의 말문클릭 웹진으로 바로 돌아와 공부한다.
 * 모든 링크는 교재 라이브러리(#/textbooks/:slug/read)의 실제 공개 교재 slug 로 연결된다.
 */

export const CLASSROOM_THEME_LINKS = [
  {
    id: "cafe",
    emoji: "☕",
    nameKey: "p11.classroom.themeCafe",
    classId: "beginner",
    bookSlug: "korean-basics-1",
    bookKey: "p11.classroom.bookB1",
  },
  {
    id: "conv",
    emoji: "🏪",
    nameKey: "p11.classroom.themeConv",
    classId: "beginner",
    bookSlug: "malmun-book-8b8129",
    bookKey: "p11.classroom.bookB2",
  },
  {
    id: "hospital",
    emoji: "🏥",
    nameKey: "p11.classroom.themeHospital",
    classId: "intermediate",
    bookSlug: "korean-conversation-2",
    bookKey: "p11.classroom.bookI1",
  },
  {
    id: "subway",
    emoji: "🚇",
    nameKey: "p11.classroom.themeSubway",
    classId: "intermediate",
    bookSlug: "malmun-book-a59c3c",
    bookKey: "p11.classroom.bookI2",
  },
];

/** 교재 읽기 페이지 주소 — #/textbooks/{slug}/read (깨진 링크 0) */
export function textbookReadUrl(slug) {
  return `/textbooks/${encodeURIComponent(String(slug || "").trim())}/read`;
}

export function getThemeLink(themeId) {
  return CLASSROOM_THEME_LINKS.find((x) => x.id === themeId) || null;
}

/** 그 테마를 쓰는 주차들(초급반·중급반 포함) — 주차별 실제 교재 slug·제목 키까지 */
export function getThemeWeeks(themeId) {
  const out = [];
  CLASSROOM_CLASSES.forEach((c) => {
    c.weeks.forEach((w) => {
      if (w.theme === themeId) out.push({ ...w, classId: c.id, classNameKey: c.nameKey });
    });
  });
  return out;
}

/* ───────────── 주간 수업 흐름도 (월 웹진 → 수 말문 월드 3D → 금 오답·30초 복습 → 목 Zoom 게임 시험) ───────────── */

export const CLASSROOM_WEEKLY_FLOW = [
  { id: "mon", emoji: "📖", dayKey: "p11.classroom.flowMonDay", titleKey: "p11.classroom.flowMon", descKey: "p11.classroom.flowMonD" },
  { id: "wed", emoji: "🎮", dayKey: "p11.classroom.flowWedDay", titleKey: "p11.classroom.flowWed", descKey: "p11.classroom.flowWedD" },
  { id: "fri", emoji: "🔁", dayKey: "p11.classroom.flowFriDay", titleKey: "p11.classroom.flowFri", descKey: "p11.classroom.flowFriD" },
  { id: "thu", emoji: "🎓", dayKey: "p11.classroom.flowThuDay", titleKey: "p11.classroom.flowThu", descKey: "p11.classroom.flowThuD", exam: true },
];

/* ───────────── ③ 오답노트 강제 학습 잠금 ─────────────
 * ② 말문 월드 3D 게임 시험에서 틀린 문제(스탬프 wrong_count)가 있거나
 * 기기에 다시 볼 오답이 남아 있으면, 오답노트에서 실제로 다시 풀기 전에는 ③ 완료 불을 켤 수 없다.
 */

export const CLASSROOM_REVIEW_KEY = "kcf.classroom.review.v1";

function safeStorage(storage) {
  if (storage) return storage;
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch (e) {
    return null;
  }
}

/** ③ 오답 해결 필요 수 vs 실제 복습(해결) 수 */
export function computeWrongAnswerGate({ stampWrong = 0, localWrong = 0, reviewed = 0 } = {}) {
  const need = Math.max(Number(stampWrong) || 0, Number(localWrong) || 0);
  const done = Math.max(0, Number(reviewed) || 0);
  return {
    need,
    reviewed: done,
    remaining: Math.max(0, need - done),
    resolved: need <= 0 || done >= need,
  };
}

/** 오답노트 화면에서 실제로 다시 푼(FSRS 복습 평가가 찍힌) 개수
 *  @param items 오답노트 항목 [{id, savedAt}] @param getCard fsrsReview.getReviewCard */
export function countReviewedWrongItems(items = [], getCard = null, { sinceIso = "" } = {}) {
  const since = Date.parse(sinceIso || "") || 0;
  let n = 0;
  (Array.isArray(items) ? items : []).forEach((it) => {
    if (!it || !it.id) return;
    if (since) {
      const saved = Date.parse(it.savedAt || it.saved_at || "") || 0;
      if (saved && saved < since) return;
    }
    const card = typeof getCard === "function" ? getCard(it.id) : null;
    if (card && Number(card.reps) > 0) n += 1;
  });
  return n;
}

/** 같은 기기에 아직 한 번도 복습하지 않은(FSRS reps=0) 오답 개수 */
export function countUnreviewedWrongItems(items = [], getCard = null, { sinceIso = "" } = {}) {
  const since = Date.parse(sinceIso || "") || 0;
  let n = 0;
  (Array.isArray(items) ? items : []).forEach((it) => {
    if (!it || !it.id) return;
    if (since) {
      const saved = Date.parse(it.savedAt || it.saved_at || "") || 0;
      if (saved && saved < since) return;
    }
    const card = typeof getCard === "function" ? getCard(it.id) : null;
    if (!card || Number(card.reps) === 0) n += 1;
  });
  return n;
}

export function readClassroomReviewEvidence(cls, week, storage = null) {
  const ls = safeStorage(storage);
  if (!ls || !cls || !week) return null;
  try {
    const raw = ls.getItem(CLASSROOM_REVIEW_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const hit = map && map[`${cls}_w${week}`];
    return hit && typeof hit === "object" ? hit : null;
  } catch (e) {
    return null;
  }
}

export function saveClassroomReviewEvidence(cls, week, evidence = {}, storage = null) {
  const ls = safeStorage(storage);
  const key = `${cls}_w${week}`;
  const node = { ...evidence, at: new Date().toISOString() };
  if (!ls) return node;
  try {
    const raw = ls.getItem(CLASSROOM_REVIEW_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const next = map && typeof map === "object" ? { ...map } : {};
    next[key] = node;
    ls.setItem(CLASSROOM_REVIEW_KEY, JSON.stringify(next));
  } catch (e) {
    /* 저장 실패 — 화면은 그대로 동작 */
  }
  return node;
}
