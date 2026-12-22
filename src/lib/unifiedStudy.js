/**
 * unifiedStudy.js — 📚 말문클릭(일반 사이트 공부) × 말문 월드(3D 시험·말하기) 통합 공부 현황
 *
 * 마이페이지(#/my-learning)의 "통합 공부 현황 카드"가 쓰는 순수 계산 모듈.
 *  · 말문클릭 : 완료한 웹진·교재 수 · 복습할 오답 수 · 학습 세션 · 공부 시간
 *  · 말문 월드 : 4개 장소(카페·편의점·병원·지하철) 스탬프 · 평균 정답률 · 최고 점수 ·
 *                0.75x 따라 말하기(스탬프 + localStorage `kcf.shadow_practice.v1`)
 *  · 부족할 때는 다정한 코칭 배너 종류(kind)를 하나 고른다:
 *      webzine → wrong → world → shadow → complete
 */
import {
  getActiveWeek,
  getClassDef,
  isStepDone,
  normalizeVerbStats,
  SHADOW_PRACTICE_KEY,
  VERB_TOTAL_DEFAULT,
} from "./classroom.js";

/** 말문 월드 4개 장소(테마) — 스탬프 theme 값과 1:1 */
export const PLACE_THEMES = ["cafe", "conv", "hospital", "subway"];
export const SHADOW_GOAL_ATTEMPTS = 3;
export const VERB_GOAL_TOTAL = VERB_TOTAL_DEFAULT;

/** 'convenience' 같은 별칭도 스탬프 theme 은 'conv' 로 통일한다. */
export function normalizePlaceTheme(theme) {
  const t = String(theme || "").trim().toLowerCase();
  if (t === "convenience" || t === "store" || t === "convenience_store") return "conv";
  if (t === "cafe" || t === "conv" || t === "hospital" || t === "subway") return t;
  return "";
}

function toNum(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * 따라 말하기 누적 — 스탬프(shadowAttempts/shadowPassed)와 이 기기의
 * localStorage(`kcf.shadow_practice.v1`) 값 중 가장 큰 값을 쓴다.
 */
export function combineShadowPractice(stamps = [], local = null) {
  let attempts = 0;
  let passed = 0;
  let last = "";
  (Array.isArray(stamps) ? stamps : []).forEach((s) => {
    if (!s) return;
    attempts = Math.max(attempts, toNum(s.shadowAttempts ?? s.shadow_attempts));
    passed = Math.max(passed, toNum(s.shadowPassed ?? s.shadow_passed));
    const at = String(s.lastShadowAt || s.last_shadow_at || "");
    if (at && at > last) last = at;
  });
  if (local && typeof local === "object") {
    attempts = Math.max(attempts, toNum(local.shadowAttempts));
    passed = Math.max(passed, toNum(local.shadowPassed));
    const at = String(local.lastShadowAt || "");
    if (at && at > last) last = at;
  }
  return { shadowAttempts: attempts, shadowPassed: passed, lastShadowAt: last || "" };
}

/**
 * 🏃 말문 월드 일상 동사 60 · 3시제 학습이력(verbStats) 합치기
 *  · 스탬프에 실려 온 verbStats 와 이 기기 localStorage(`kcf.shadow_practice.v1`.verbStats) 중
 *    가장 최근(updatedAt) 것을 쓴다. 같은 시각이면 더 많이 끝낸 쪽.
 *  · 어디에도 없으면 null → 카드에서 "첫 도전" 안내를 보여 준다.
 */
export function combineVerbStats(stamps = [], localStats = null) {
  const pickNewer = (a, b) => {
    if (!a) return b;
    if (!b) return a;
    const at = Date.parse(a.updatedAt || "") || 0;
    const bt = Date.parse(b.updatedAt || "") || 0;
    if (bt > at) return b;
    if (at > bt) return a;
    return b.totalCompleted > a.totalCompleted || b.packsCompleted > a.packsCompleted ? b : a;
  };
  let best = null;
  (Array.isArray(stamps) ? stamps : []).forEach((s) => {
    if (!s) return;
    const v = normalizeVerbStats(s.verbStats ?? s.verb_stats);
    if (v) best = pickNewer(best, v);
  });
  const local = normalizeVerbStats(localStats);
  if (local) best = pickNewer(best, local);
  return best;
}

function emptyVerbStats() {
  return {
    has: false,
    totalCompleted: 0,
    totalVerbs: VERB_TOTAL_DEFAULT,
    packsCompleted: 0,
    byTense: { present: { done: 0, total: 0 }, past: { done: 0, total: 0 }, future: { done: 0, total: 0 } },
    updatedAt: "",
  };
}

/**
 * 통합 공부 현황 계산 (순수 함수 — 브라우저/노드 공용)
 * @param {object} p
 * @param {object|null} p.progress       classroom_progress 문서 { class_id, progress: {...} } 또는 진행 맵
 * @param {Array} p.stamps               normalizeStamp 또는 원본 스탬프 목록
 * @param {number} p.completedBooks      완료한 웹진·교재 수
 * @param {number} p.wrongRemaining      복습할 오답 수(아직 FSRS 복습 안 한 개수)
 * @param {number} p.sessions            총 학습 세션 수
 * @param {number} p.studySeconds        총 공부 시간(초)
 * @param {object|null} p.shadowLocal    localStorage 따라 말하기 값
 * @param {object|null} p.verbLocal      localStorage 동사 학습이력(verbStats) 값
 */
export function computeUnifiedStudy({
  progress = null,
  stamps = [],
  completedBooks = 0,
  wrongRemaining = 0,
  sessions = 0,
  studySeconds = 0,
  shadowLocal = null,
  verbLocal = null,
} = {}) {
  const list = (Array.isArray(stamps) ? stamps : []).filter(Boolean);

  /* ── 반·주차 (불빛길과 같은 규칙) ── */
  const classId = (progress && (progress.class_id || progress.classId)) || "";
  const cls = classId ? getClassDef(classId) : null;
  const activeWeek = cls ? getActiveWeek(progress, cls.id) : 0;
  const step1Done = cls ? isStepDone(progress, cls.id, activeWeek, 1) : false;
  const step2Done = cls ? isStepDone(progress, cls.id, activeWeek, 2) : false;

  /* ── 말문 월드 스탬프 ── */
  const doneSet = new Set();
  list.forEach((s) => {
    const t = normalizePlaceTheme(s.theme);
    if (t) doneSet.add(t);
  });
  const placesDone = PLACE_THEMES.filter((t) => doneSet.has(t));
  const placesMissing = PLACE_THEMES.filter((t) => !doneSet.has(t));

  const accs = list.map((s) => toNum(s.accuracy)).filter((n) => n > 0);
  const avgAccuracy = accs.length ? Math.round(accs.reduce((a, b) => a + b, 0) / accs.length) : 0;
  const bestScore = list.reduce((m, s) => Math.max(m, toNum(s.score)), 0);
  const lastStampAt = list.reduce((m, s) => {
    const at = String(s.completed_at || "");
    return at > m ? at : m;
  }, "");

  const shadow = combineShadowPractice(list, shadowLocal);
  const shadowLow = shadow.shadowAttempts < SHADOW_GOAL_ATTEMPTS;

  /* ── 말문 월드 일상 동사 60 · 3시제 학습이력 ── */
  const verbFromShadow = shadowLocal && typeof shadowLocal === "object" ? shadowLocal.verbStats : null;
  const verbStats = combineVerbStats(list, verbLocal || verbFromShadow);
  const verb = verbStats ? { has: true, ...verbStats } : emptyVerbStats();

  /* ── 부족 판정 ── */
  const books = Math.max(0, toNum(completedBooks));
  const wrong = Math.max(0, toNum(wrongRemaining));
  // 이번 주 웹진 공부: 반이 있으면 이번 주 ① 불빛, 반이 없으면 완료 교재 수로 본다.
  const webzineMissing = cls ? !step1Done : books <= 0;
  // 이번 주 말문 월드 미션: 아직 안 깬 장소 수 + (반이 있으면) 이번 주 ② 불빛.
  const remainingPlaces = placesMissing.length;
  const remainingMissions = Math.max(remainingPlaces, cls && !step2Done ? 1 : 0);

  const caughtUp = !webzineMissing && wrong === 0 && remainingMissions === 0 && !shadowLow;

  let coachKind = "complete";
  let coachValue = 0;
  if (webzineMissing) {
    coachKind = "webzine";
  } else if (wrong > 0) {
    coachKind = "wrong";
    coachValue = wrong;
  } else if (remainingMissions > 0) {
    coachKind = "world";
    coachValue = remainingMissions;
  } else if (shadowLow) {
    coachKind = "shadow";
    coachValue = Math.max(0, SHADOW_GOAL_ATTEMPTS - shadow.shadowAttempts);
  }

  return {
    classId,
    hasClass: !!cls,
    activeWeek,
    step1Done,
    step2Done,
    malmun: {
      completedBooks: books,
      wrongRemaining: wrong,
      sessions: Math.max(0, toNum(sessions)),
      studySeconds: Math.max(0, toNum(studySeconds)),
    },
    world: {
      totalStamps: list.length,
      placesDone,
      placesMissing,
      placesDoneCount: placesDone.length,
      placesMissingCount: remainingPlaces,
      avgAccuracy,
      bestScore,
      lastStampAt,
      shadowAttempts: shadow.shadowAttempts,
      shadowPassed: shadow.shadowPassed,
      lastShadowAt: shadow.lastShadowAt,
      shadowLow,
      verb,
    },
    remainingMissions,
    coachKind,
    coachValue,
    caughtUp,
  };
}

export { SHADOW_PRACTICE_KEY };
