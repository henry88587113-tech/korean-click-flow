/**
 * class60Flow.js — 🎓 2027 레벨별 주 3회 × 60분 자동 수업 흐름 + 오늘 한 줄 후기 (순수 모듈 · ₩0)
 *
 * 마이페이지(#/my-learning) 맨 위 「주 3회 × 60분 자동 수업」 카드가 쓰는 순수 로직만 둔다.
 *   · 레벨 자동 감지 — KC2027-STD-V1 배정(placement.class_id) → 없으면 레벨테스트(level_tests) → 없으면 초급 폴백
 *   · 60분 5단계 (10 + 10 + 15 + 15 + 10 = 60분) — 레벨·Day 에 맞는 링크와 문구 키
 *   · Day 1 / Day 2 / Day 3 로테이션 — Day1 링고 매치 · Day2 워드 레인 · Day3 몬스터 단어 막기
 *   · 오늘 한 줄 후기 문서(kc2027_session_reviews) 생성 · 검증 · 요약(관리자 화면)
 *
 * 새 컬렉션 kc2027_session_reviews 는 기존 보안 규칙 그대로(읽기 공개 · 로그인 사용자 만들기 ·
 * owner_user_id 본인 갱신)를 쓴다 — 규칙 변경 0 · 유료 API 0원.
 */
import { KC2027_INTERMEDIATE_MIN_ACC, normalizeClassId } from "./kc2027LevelTest.js";

export const CLASS60_PROGRAM_ID = "KC2027-CLASS60-V1";
export const CLASS60_COLLECTION = "kc2027_session_reviews";
export const CLASS60_TOTAL_MINUTES = 60;
export const CLASS60_STEP_COUNT = 5;
export const CLASS60_MAX_REVIEW_LEN = 200;
export const CLASS60_MAX_VIDEO_URL_LEN = 500;
/** 🎬 실제 게임 플레이 영상 숙제 기준(초1·70대도 3초에 이해하는 3줄 안내) — 15~30초 */
export const CLASS60_HOMEWORK_CLIP_MIN_SEC = 15;
export const CLASS60_HOMEWORK_CLIP_MAX_SEC = 30;
/** 📢 SNS 홍보 활용 동의 문구 버전 — 동의 시각과 함께 문서에 저장해 나중에 문구가 바뀌어도 근거를 남긴다 */
export const CLASS60_SNS_CONSENT_VERSION = "2026-12-30";
export const CLASS60_LEVELS = ["BEGINNER", "INTERMEDIATE"];
export const CLASS60_DAY_NUMBERS = [1, 2, 3];
export const CLASS60_STAGES = ["pre", "mid4", "mid8", "post12"];

/** 각 단계의 실제 라이브 주소(검증된 경로만) — 오타·죽은 링크 방지용 한 곳 관리 */
export const CLASS60_SLOT_HREF = {
  hangulRoulette: "/games/hangul-roulette", // 말문클릭 — 한글 소리 룰렛 (초급 말하기)
  aiTutor: "/ai-tutor", // 말문클릭 — 하나 쌤 AI 아바타 말하기 (중급 말하기)
  tikitaka: "https://henry88587113-tech.github.io/drive-tikitaka/", // 한영 입트임 (중급 말하기 보조)
  readclick: "https://henry88587113-tech.github.io/read-click/?t=ko", // 읽기클릭 (한국어 지문 · 레벨별)
  malmunWorld: "https://henry88587113-tech.github.io/malmun-3d-town/", // 말문 월드 3D
};

/** Day 1 / Day 2 / Day 3 — 단어·문장 게임 로테이션 (모두 말문클릭 안 실제 게임) */
export const CLASS60_DAY_GAMES = {
  1: { id: "lingo_match", href: "/games/lingo-match" },
  2: { id: "word_rain", href: "/games/word-rain" },
  3: { id: "word_defense", href: "/games/word-defense" },
};

/** 🎬 게임 영상 숙제 추천 미션 — Day 마다 다른 게임을 15~30초 화면 녹화 */
export const CLASS60_HOMEWORK_GAME_TAGS = {
  1: "lingo_match",
  2: "word_rain",
  3: "monster_or_3d",
};
export const CLASS60_HOMEWORK_GAME_LABELS = {
  lingo_match: "링고 매치",
  word_rain: "워드 레인",
  monster_or_3d: "몬스터 단어 막기 · 말문 월드 3D",
};
/** Day → 숙제 영상 게임 태그(lingo_match | word_rain | monster_or_3d) */
export function homeworkGameTagOfDay(day) {
  return CLASS60_HOMEWORK_GAME_TAGS[Number(day)] || CLASS60_HOMEWORK_GAME_TAGS[1];
}

export const CLASS60_STEP_MINUTES = [10, 10, 15, 15, 10]; // 합계 60분

/* ───────────── 12주 · 5가지 핵심 실력 커리큘럼 ───────────── */

/** 5가지 핵심 실력 태그 — 모든 단계 카드에 큰 아이콘으로 보여 준다 */
export const CLASS60_SKILLS = [
  { id: "pronunciation", emoji: "🔊", labelKey: "p28.class60.skillPronunciation", whyKey: "p28.class60.skillPronunciationWhy" },
  { id: "reading", emoji: "📖", labelKey: "p28.class60.skillReading", whyKey: "p28.class60.skillReadingWhy" },
  { id: "speaking", emoji: "🗣️", labelKey: "p28.class60.skillSpeaking", whyKey: "p28.class60.skillSpeakingWhy" },
  { id: "vocab", emoji: "⌨️", labelKey: "p28.class60.skillVocab", whyKey: "p28.class60.skillVocabWhy" },
  { id: "sentence3d", emoji: "🧩", labelKey: "p28.class60.skillSentence3d", whyKey: "p28.class60.skillSentence3dWhy" },
];
export const CLASS60_SKILL_BY_ID = Object.fromEntries(CLASS60_SKILLS.map((s) => [s.id, s]));

/** 12주 마일스톤 바 — Pre → W1~4 → Mid4 → W5~8 → Mid8 → W9~12 → Post12 */
export const CLASS60_CURRICULUM_WEEKS = 12;
export const CLASS60_MILESTONES = [
  { id: "w0", kind: "test", labelKey: "p28.class60.msW0", range: [0, 0] },
  { id: "block1", kind: "block", labelKey: "p28.class60.msBlock1", range: [1, 4] },
  { id: "mid4", kind: "test", labelKey: "p28.class60.msMid4", range: [4, 4] },
  { id: "block2", kind: "block", labelKey: "p28.class60.msBlock2", range: [5, 8] },
  { id: "mid8", kind: "test", labelKey: "p28.class60.msMid8", range: [8, 8] },
  { id: "block3", kind: "block", labelKey: "p28.class60.msBlock3", range: [9, 12] },
  { id: "post12", kind: "test", labelKey: "p28.class60.msPost12", range: [12, 12] },
];

/**
 * Pre 응시일 기준 지금 몇 주차인지 (1~12 · Pre 없으면 0 = 진단 전)
 * · D+0~6 → W1 … D+77 이상 → W12
 */
export function curriculumWeekOf({ levelTests = null, nowMs = Date.now() } = {}) {
  const pre = levelTests && levelTests.pre;
  const ms = pre && pre.taken_at ? Date.parse(pre.taken_at) : NaN;
  if (!Number.isFinite(ms)) return 0;
  const days = Math.max(0, Math.floor((Number(nowMs) - ms) / 86400000));
  return Math.max(1, Math.min(CLASS60_CURRICULUM_WEEKS, Math.floor(days / 7) + 1));
}

/** 지금 주차가 속한 마일스톤 id (시험 주차는 시험 칩을 강조) */
export function currentMilestoneId(week) {
  const w = Number(week) || 0;
  if (w <= 0) return "w0";
  if (w === 4) return "mid4";
  if (w === 8) return "mid8";
  if (w >= 12) return "post12";
  if (w < 4) return "block1";
  if (w < 8) return "block2";
  return "block3";
}

/** 마일스톤 상태 — done(지나감) · current(지금) · todo(앞으로) */
export function milestoneStateOf(ms, week) {
  const w = Number(week) || 0;
  const range = Array.isArray(ms && ms.range) ? ms.range : [0, 0];
  if (currentMilestoneId(w) === ms.id) return "current";
  // 지나간 것: 시험 칩은 그 주차가 지났거나(week > range[1]) 블록이 끝났을 때
  if (ms.kind === "test") return w > range[1] ? "done" : "todo";
  return w > range[1] ? "done" : "todo";
}

/* ───────────── KST 날짜 도우미 ───────────── */
const KST_OFFSET_MS = 9 * 3600 * 1000;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const pad2 = (n) => String(n).padStart(2, "0");

function kstDate(ms = Date.now()) {
  return new Date(Number(ms) + KST_OFFSET_MS);
}

/** KST 기준 'YYYY-MM-DD' */
export function kstDayKey(ms = Date.now()) {
  const d = kstDate(ms);
  if (!Number.isFinite(d.getTime())) return kstDayKey(Date.now());
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** KST 기준 그 주 월요일 'YYYY-MM-DD' (월~일 한 주) */
export function kstWeekKey(ms = Date.now()) {
  const d = kstDate(ms);
  if (!Number.isFinite(d.getTime())) return kstWeekKey(Date.now());
  const dow = d.getUTCDay(); // 0=일 … 6=토
  const back = (dow + 6) % 7; // 월=0 … 일=6
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back));
  return `${mon.getUTCFullYear()}-${pad2(mon.getUTCMonth() + 1)}-${pad2(mon.getUTCDate())}`;
}

/** ISO 시각 → KST 'MM-DD HH:MM' (짧은 표시용) */
export function formatKstShort(iso) {
  const ms = Date.parse(String(iso || ""));
  if (!Number.isFinite(ms)) return "";
  const d = kstDate(ms);
  return `${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())} ${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
}

/* ───────────── 레벨 자동 감지 ───────────── */

/**
 * 학생의 KC2027-STD-V1 배정/레벨테스트에서 60분 수업 레벨을 고른다.
 *   ① placement.class_id (관리자 배정 포함) → 그대로
 *   ② 없으면 level_tests 중 가장 늦은 단계의 accuracy → 60% 이상 INTERMEDIATE 아니면 BEGINNER
 *   ③ 둘 다 없으면 BEGINNER 폴백(시험 전 — 화면에서 직접 고를 수 있는 토글 제공)
 * @returns {{level:"BEGINNER"|"INTERMEDIATE", source:"placement"|"test"|"fallback", accuracy:number|null, stage:string}}
 */
export function resolveClass60Level({ placement = null, levelTests = null } = {}) {
  const placed = normalizeClassId(placement && placement.class_id);
  if (placed === "BEGINNER" || placed === "INTERMEDIATE") {
    return { level: placed, source: "placement", accuracy: null, stage: "" };
  }
  const tests = levelTests && typeof levelTests === "object" ? levelTests : {};
  for (let i = CLASS60_STAGES.length - 1; i >= 0; i -= 1) {
    const st = CLASS60_STAGES[i];
    const t = tests[st];
    const acc = t ? Number(t.accuracy) : NaN;
    if (t && Number.isFinite(acc)) {
      return {
        level: acc >= KC2027_INTERMEDIATE_MIN_ACC ? "INTERMEDIATE" : "BEGINNER",
        source: "test",
        accuracy: Math.round(acc * 10) / 10,
        stage: st,
      };
    }
  }
  return { level: "BEGINNER", source: "fallback", accuracy: null, stage: "" };
}

/* ───────────── 60분 5단계 플랜 ───────────── */

/**
 * 레벨·Day 에 맞는 60분 5단계 플랜. 각 단계:
 *  { no, id, emoji, minutes, titleKey, detailKey, ctaKey, href, external, altHref, altLabelKey, levelChipKey }
 */
export function buildClass60Plan({ level = "BEGINNER", day = 1 } = {}) {
  const lv = normalizeClassId(level) === "INTERMEDIATE" ? "INTERMEDIATE" : "BEGINNER";
  const d = CLASS60_DAY_NUMBERS.includes(Number(day)) ? Number(day) : 1;
  const game = CLASS60_DAY_GAMES[d];
  const isInt = lv === "INTERMEDIATE";
  const steps = [
    {
      no: 1,
      id: "speak",
      emoji: "🗣️",
      minutes: 10,
      titleKey: isInt ? "p28.class60.step1TitleInt" : "p28.class60.step1TitleBeg",
      detailKey: isInt ? "p28.class60.step1DetailInt" : "p28.class60.step1DetailBeg",
      ctaKey: isInt ? "p28.class60.step1CtaInt" : "p28.class60.step1CtaBeg",
      href: isInt ? CLASS60_SLOT_HREF.aiTutor : CLASS60_SLOT_HREF.hangulRoulette,
      external: false,
      altHref: isInt ? CLASS60_SLOT_HREF.tikitaka : "",
      altLabelKey: isInt ? "p28.class60.step1AltInt" : "",
      levelChipKey: "",
      // 초급: 한글 소리 룰렛 따라하기 = 🔊 발음 + 🗣️ 말하기 · 중급: 하나 쌤/입트임 = 🗣️ 말하기
      skillIds: isInt ? ["speaking"] : ["pronunciation", "speaking"],
    },
    {
      no: 2,
      id: "read",
      emoji: "📖",
      minutes: 10,
      titleKey: "p28.class60.step2Title",
      detailKey: isInt ? "p28.class60.step2DetailInt" : "p28.class60.step2DetailBeg",
      ctaKey: "p28.class60.step2Cta",
      href: CLASS60_SLOT_HREF.readclick,
      external: true,
      altHref: "",
      altLabelKey: "",
      levelChipKey: "",
      // 읽기클릭 = 📖 읽기 · 중급은 섀도잉(그림자처럼 따라 읽기) = 🔊 발음
      skillIds: isInt ? ["reading", "pronunciation"] : ["reading"],
    },
    {
      no: 3,
      id: "game",
      emoji: "🎮",
      minutes: 15,
      titleKey: `p28.class60.step3TitleD${d}`,
      detailKey: `p28.class60.step3DetailD${d}`,
      ctaKey: `p28.class60.step3CtaD${d}`,
      href: game.href,
      external: false,
      altHref: "",
      altLabelKey: "",
      levelChipKey: isInt ? "p28.class60.levelChipInt" : "p28.class60.levelChipBeg",
      gameId: game.id,
      // 링고 매치(카드 2장 탭 · 마이크 없음) · 워드 레인(타이핑하거나 🎤 말해서 받기) · 몬스터 단어 막기 = ⌨️ 어휘·타이핑
      // 2027-01-02 v2.2.1 — 3단계 설명을 실제 게임 동작과 일치하도록 수정 (p28-class60-translations.js)
      skillIds: ["vocab"],
    },
    {
      no: 4,
      id: "world3d",
      emoji: "🌏",
      minutes: 15,
      titleKey: isInt ? "p28.class60.step4TitleInt" : "p28.class60.step4TitleBeg",
      detailKey: isInt ? "p28.class60.step4DetailInt" : "p28.class60.step4DetailBeg",
      ctaKey: "p28.class60.step4Cta",
      href: CLASS60_SLOT_HREF.malmunWorld,
      external: true,
      altHref: "",
      altLabelKey: "",
      levelChipKey: "",
      // 말문 월드 3D = 🧩 문장 나열·3D 실전
      skillIds: ["sentence3d"],
    },
    {
      no: 5,
      id: "review",
      emoji: "✅",
      minutes: 10,
      titleKey: "p28.class60.step5Title",
      detailKey: "p28.class60.step5Detail",
      ctaKey: "",
      href: null,
      external: false,
      altHref: "",
      altLabelKey: "",
      levelChipKey: "",
      skillIds: [],
    },
  ];
  return {
    program: CLASS60_PROGRAM_ID,
    level: lv,
    day: d,
    totalMinutes: steps.reduce((sum, s) => sum + s.minutes, 0),
    steps,
  };
}

/* ───────────── 진행률 · 오늘 할 Day ───────────── */

export function normalizeDoneSteps(input) {
  const arr = Array.isArray(input) ? input : [];
  const set = new Set();
  for (const v of arr) {
    const n = Number(v);
    if (Number.isInteger(n) && n >= 1 && n <= CLASS60_STEP_COUNT) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}

/** 체크된 단계 번호들 → 분 합계 (60분 중 몇 분 했는지) */
export function checkedMinutes(steps, doneNos) {
  const set = new Set(normalizeDoneSteps(doneNos));
  return (Array.isArray(steps) ? steps : []).reduce(
    (sum, s) => sum + (set.has(s.no) ? Number(s.minutes) || 0 : 0),
    0
  );
}

/** 이번 주 완료한 Day 들 → 오늘 추천할 Day (가장 먼저 안 한 Day · 3번 다 했으면 allDone) */
export function suggestClass60Day({ completedDays = [], nowMs = Date.now() } = {}) {
  const set = new Set(
    (Array.isArray(completedDays) ? completedDays : [])
      .map(Number)
      .filter((n) => CLASS60_DAY_NUMBERS.includes(n))
  );
  const day = CLASS60_DAY_NUMBERS.find((n) => !set.has(n)) || 1;
  return {
    day,
    completedCount: set.size,
    allDone: set.size >= 3,
    completedDays: CLASS60_DAY_NUMBERS.filter((n) => set.has(n)),
    todayKey: kstDayKey(nowMs),
    weekKey: kstWeekKey(nowMs),
  };
}

/* ───────────── 오늘 한 줄 후기 ───────────── */

export function clampRating(v) {
  if (v === null || v === undefined || v === "") return 0;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1) return 0;
  return Math.min(5, n);
}

export function validateSessionReview({ difficulty, satisfaction } = {}) {
  const d = clampRating(difficulty);
  const s = clampRating(satisfaction);
  const errors = [];
  if (!(d >= 1 && d <= 5)) errors.push("difficulty");
  if (!(s >= 1 && s <= 5)) errors.push("satisfaction");
  return { ok: errors.length === 0, errors, difficulty: d, satisfaction: s };
}

export function sanitizeReviewText(text) {
  return String(text === null || text === undefined ? "" : text)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, CLASS60_MAX_REVIEW_LEN);
}

/**
 * 🎬 게임 영상 숙제 링크 검증 — 비어 있으면 통과(선택), 값이 있으면 https:// 주소만 허용.
 * (Firebase Storage 업로드 없음 · ₩0 — 유튜브·드라이브·틱톡 등 외부 링크만 받는다)
 * @returns {{ok:boolean, url:string, error:string}} error = "" | "not-https" | "invalid-url" | "too-long"
 */
export function validateHomeworkVideoUrl(raw) {
  const url = String(raw === null || raw === undefined ? "" : raw).trim();
  if (!url) return { ok: true, url: "", error: "" };
  if (url.length > CLASS60_MAX_VIDEO_URL_LEN) return { ok: false, url, error: "too-long" };
  if (!/^https:\/\//i.test(url)) return { ok: false, url, error: "not-https" };
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return { ok: false, url, error: "not-https" };
    if (!u.hostname || !u.hostname.includes(".")) return { ok: false, url, error: "invalid-url" };
    return { ok: true, url, error: "" };
  } catch (e) {
    return { ok: false, url, error: "invalid-url" };
  }
}

/**
 * 🎬 영상 숙제는 필수 — 링크가 비어 있으면 제출할 수 없다(부드러운 안내 문구로 안내).
 * @returns {boolean} true = 비어 있음(제출 불가)
 */
export function isHomeworkVideoMissing(raw) {
  return !String(raw === null || raw === undefined ? "" : raw).trim();
}

/**
 * 📢 SNS 홍보 활용 동의 여부 — 최신 snsConsent 가 있으면 그 값,
 * 옛 문서(snsConsent 없이 videoConsent 만 있던 2026-12-29 이전)는 videoConsent 를 같은 뜻으로 읽는다.
 * 기본값은 항상 false(미체크).
 */
export function snsConsentOf(r) {
  if (!r || typeof r !== "object") return false;
  if (typeof r.snsConsent === "boolean") return r.snsConsent;
  return r.videoConsent === true;
}

function safeIdPart(v) {
  return String(v === null || v === undefined ? "" : v)
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 90);
}

/** 한 학생 · 한 주 · 한 Day 에 후기 문서 1개 (같은 날 다시 저장하면 덮어쓰기) */
export function buildClass60ReviewDocId({ uid, weekKey, day } = {}) {
  const d = CLASS60_DAY_NUMBERS.includes(Number(day)) ? Number(day) : 1;
  const wk = DAY_KEY_RE.test(String(weekKey || "")) ? String(weekKey) : kstWeekKey();
  return `${safeIdPart(uid)}_${wk}_D${d}`;
}

/** 저장할 문서 데이터 (허용 필드만 · 익명 공개 동의는 true 일 때만 true) */
export function buildSessionReview(input = {}) {
  const {
    uid,
    email,
    displayName,
    level,
    day,
    dayKey,
    weekKey,
    reviewText,
    stepsDone,
    shareConsent,
    homeworkVideoUrl,
    videoConsent,
    snsConsent,
    nowIso,
    createdIso,
  } = input;
  const v = validateSessionReview(input);
  const now = String(nowIso || new Date().toISOString());
  const video = validateHomeworkVideoUrl(homeworkVideoUrl);
  // 📢 SNS 홍보 활용 동의 — 기본 false(미체크). 새 호출은 snsConsent, 옛 호출(videoConsent 만)도 같은 뜻으로 받는다.
  const vConsent = snsConsent === true || (snsConsent === undefined && videoConsent === true);
  const dayNo = CLASS60_DAY_NUMBERS.includes(Number(day)) ? Number(day) : 1;
  return {
    program_id: CLASS60_PROGRAM_ID,
    owner_user_id: String(uid || ""),
    email: String(email || "").trim().toLowerCase(),
    display_name: String(displayName || "").trim().slice(0, 60),
    class_id: normalizeClassId(level) === "INTERMEDIATE" ? "INTERMEDIATE" : "BEGINNER",
    day: dayNo,
    day_key: DAY_KEY_RE.test(String(dayKey || "")) ? String(dayKey) : kstDayKey(),
    week_key: DAY_KEY_RE.test(String(weekKey || "")) ? String(weekKey) : kstWeekKey(),
    difficulty: v.difficulty,
    satisfaction: v.satisfaction,
    review_text: sanitizeReviewText(reviewText),
    steps_done: normalizeDoneSteps(stepsDone),
    share_consent: shareConsent === true,
    // 🎬 게임 영상 숙제 — 외부 링크만(Storage 업로드 0 · ₩0) · 익명 활용 동의 기본 false · 동의 시각 기록
    homeworkVideoUrl: video.ok ? video.url : "",
    homeworkGameTag: homeworkGameTagOfDay(dayNo),
    // 📢 SNS 홍보 활용 동의 — 2026-12-30 문구 버전 · 시각(미동의=null) · 기본 false
    snsConsent: vConsent,
    snsConsentAt: vConsent ? now : null,
    snsConsentVersion: CLASS60_SNS_CONSENT_VERSION,
    // 옛 관리자 화면·기존 문서와 호환용(같은 값으로 함께 저장)
    videoConsent: vConsent,
    videoConsentAt: vConsent ? now : "",
    created_at: String(createdIso || now),
    updated_at: now,
  };
}

/** 별점(난이도·만족도)이 모두 1~5 인 후기인지 */
export function isCompleteReview(r) {
  return !!r && clampRating(r.difficulty) >= 1 && clampRating(r.satisfaction) >= 1;
}

/** 한 주의 완료 Day 목록 (후기 문서들 중 week_key 가 같은 것) */
export function completedDaysOfWeek(reviews = [], weekKey = "") {
  const wk = String(weekKey || "");
  const set = new Set();
  for (const r of Array.isArray(reviews) ? reviews : []) {
    if (!r || String(r.week_key || "") !== wk) continue;
    const d = Number(r.day);
    if (CLASS60_DAY_NUMBERS.includes(d)) set.add(d);
  }
  return [...set].sort((a, b) => a - b);
}

/** 관리자 화면용 요약 — 후기 수·평균 별점·이번 주 완주(3회)·동의 수·최근 후기 */
export function summarizeClass60Reviews(reviews = [], { nowMs = Date.now() } = {}) {
  const rows = (Array.isArray(reviews) ? reviews : [])
    .filter((r) => r && typeof r === "object")
    .map((r, i) => ({ ...r, id: String(r.id || r.__id || `r${i}`) }));
  const weekKey = kstWeekKey(nowMs);
  const students = new Set(rows.map((r) => String(r.owner_user_id || r.email || r.id)));
  const diffs = rows.map((r) => clampRating(r.difficulty)).filter((n) => n >= 1);
  const sats = rows.map((r) => clampRating(r.satisfaction)).filter((n) => n >= 1);
  const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);
  const week = rows.filter((r) => String(r.week_key || "") === weekKey);
  const byStudent = new Map();
  for (const r of week) {
    const k = String(r.owner_user_id || r.email || r.id);
    if (!byStudent.has(k)) byStudent.set(k, new Set());
    const d = Number(r.day);
    if (CLASS60_DAY_NUMBERS.includes(d)) byStudent.get(k).add(d);
  }
  const counts = [...byStudent.values()].map((s) => s.size);
  const sorted = rows.slice().sort((a, b) =>
    String(b.updated_at || "").localeCompare(String(a.updated_at || "")) ||
    String(b.id).localeCompare(String(a.id))
  );
  const hasVideo = (r) => validateHomeworkVideoUrl(r.homeworkVideoUrl).ok && !!String(r.homeworkVideoUrl || "").trim();
  const hasSnsConsent = (r) => hasVideo(r) && snsConsentOf(r);
  return {
    total: rows.length,
    students: students.size,
    consentCount: rows.filter((r) => r.share_consent === true).length,
    videoLinkCount: rows.filter(hasVideo).length,
    // 📢 SNS 홍보 활용 동의 건수(옛 videoConsent 포함 · videoConsentCount 는 호환용 같은 값)
    snsConsentCount: rows.filter(hasSnsConsent).length,
    videoConsentCount: rows.filter(hasSnsConsent).length,
    videoPrivateCount: rows.filter((r) => hasVideo(r) && !snsConsentOf(r)).length,
    avgDifficulty: avg(diffs),
    avgSatisfaction: avg(sats),
    weekKey,
    weeklySessions: week.length,
    weeklyStudents: byStudent.size,
    weeklyDone3: counts.filter((n) => n >= 3).length,
    weeklyPartial: counts.filter((n) => n >= 1 && n < 3).length,
    recent: sorted.slice(0, 20).map((r) => ({
      id: r.id,
      name: String(r.display_name || r.email || "—"),
      email: String(r.email || ""),
      classId: normalizeClassId(r.class_id) || "",
      day: CLASS60_DAY_NUMBERS.includes(Number(r.day)) ? Number(r.day) : 1,
      dayKey: String(r.day_key || ""),
      difficulty: clampRating(r.difficulty),
      satisfaction: clampRating(r.satisfaction),
      text: String(r.review_text || ""),
      consent: r.share_consent === true,
      videoUrl: hasVideo(r) ? String(r.homeworkVideoUrl).trim() : "",
      videoGameTag: String(r.homeworkGameTag || ""),
      snsConsent: snsConsentOf(r),
      snsConsentAt: String(r.snsConsentAt || r.videoConsentAt || ""),
      snsConsentVersion: String(r.snsConsentVersion || ""),
      videoConsent: snsConsentOf(r),
      videoConsentAt: String(r.snsConsentAt || r.videoConsentAt || ""),
      updatedAt: String(r.updated_at || ""),
    })),
  };
}
