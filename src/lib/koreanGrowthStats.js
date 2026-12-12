/**
 * 말문클릭 한국어 학습 성장도 (V1) — 순수 계산 유틸.
 *
 * 원칙:
 * - React/DOM/SDK 의존 없는 순수 함수. 기존 LearningSession 데이터만 사용.
 * - 신규 Entity/Schema/DB 저장 없음. 항상 런타임 계산.
 * - 단순 누적점수 증가 ≠ 실력 향상. 같은 game_type + 같은 difficulty 끼리만 비교.
 * - 정확도 = correct_count / (correct_count + wrong_count) = correct / answered.
 * - 릴레이(2+ game)는 개별 게임 정확도 분리 불가 → 성장도에서 제외.
 * - 시간대: Asia/Seoul 기준.
 * - 비교: 최근 30일(오늘 포함) VS 그 직전 30일.
 */
import {
  getValidTimezone,
  DEFAULT_TIMEZONE,
  dedupeSessions,
} from "@/lib/achievementStats";
import {
  sessionDateKey,
  shiftDaysKey,
  getTodayKey,
  dateKeyToMs,
} from "@/lib/learningActivityStats";
import { normalizeGameType } from "@/lib/learningStatsUtils";
import { effectiveOwnerId } from "@/lib/ownerId";

export { DEFAULT_TIMEZONE };

/** 비교 기간(일). */
export const GROWTH_WINDOW_DAYS = 30;
/** 최소 데이터 게이트: 각 기간 completed 세션 수. */
export const MIN_SESSIONS_PER_PERIOD = 3;
/** 최소 데이터 게이트: 각 기간 답변 문제 수. */
export const MIN_ANSWERED_PER_PERIOD = 30;
/** 성장 판정 임계(%p). */
export const DELTA_IMPROVE = 5.0;
export const DELTA_DECLINE = -5.0;
/** 비정상 장시간 세션 제외 상한(4시간). */
const MAX_VALID_DURATION_SECONDS = 14400;

/** 학습 영역 매핑 (정규화된 game_type 기준). */
export const AREA_LABELS = {
  vocab: "어휘",
  grammar: "문법·문장",
  listening: "듣기",
};

const GAME_TO_AREA = {
  typing: "vocab",
  verb_typing: "vocab",
  image_word_typing: "vocab",
  word_burst: "vocab",
  word_rush: "vocab",
  initial_consonant_ai: "vocab",
  fill_blank: "grammar",
  sentence_order: "grammar",
  wrong_sentence: "grammar",
  sentence_chain_ai: "grammar",
  listening: "listening",
  dictation: "listening",
  listening_dictation: "listening",
};

const COMPARABLE_DIFFICULTIES = new Set(["beginner", "intermediate", "advanced"]);

/** 인정 성션 판정 (성장도용). 완료 + 정합성 + answered>0. */
export function isGrowthSession(s) {
  if (!s || s.completion_status !== "completed") return false;
  const dur = Number(s.active_duration_seconds);
  if (!Number.isFinite(dur) || dur <= 0 || dur > MAX_VALID_DURATION_SECONDS) return false;
  const tq = Number(s.total_questions) || 0;
  const an = Number(s.answered_count) || 0;
  if (tq <= 0 || an <= 0) return false;
  const c = Number(s.correct_count) || 0;
  const w = Number(s.wrong_count) || 0;
  if (c + w !== an) return false; // 정합성 오류 제외
  if (c > an || c < 0 || w < 0) return false;
  return true;
}

/** dedup + 인정 필터. */
export function normalizeGrowthSessions(rawSessions) {
  return dedupeSessions(rawSessions || []).filter(isGrowthSession);
}

/** 단판 단일 게임 세션만 추출 + 정규화 game_type. 릴레이/복합 제외. */
function singleGameKey(s) {
  if (!Array.isArray(s.game_types) || s.game_types.length !== 1) return null;
  const g = normalizeGameType(s.game_types[0]);
  return g || null;
}

function dayDiff(todayKey, key) {
  const a = dateKeyToMs(todayKey);
  const b = dateKeyToMs(key);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((a - b) / 86400000);
}

function emptyBucket() {
  return { correct: 0, answered: 0, sessions: 0 };
}

function accOf(bucket) {
  return bucket.answered > 0 ? (bucket.correct / bucket.answered) * 100 : null;
}

function statusFromDelta(delta) {
  if (delta == null) return "INSUFFICIENT";
  if (delta >= DELTA_IMPROVE) return "IMPROVING";
  if (delta <= DELTA_DECLINE) return "DECLINING";
  return "STABLE";
}

function confidenceFromTotals(recentAnswered, prevAnswered) {
  const r = Math.max(0, recentAnswered || 0);
  const p = Math.max(0, prevAnswered || 0);
  if (r >= 100 && p >= 100) return "HIGH";
  if (r >= 50 && p >= 50) return "MEDIUM";
  if (r >= MIN_ANSWERED_PER_PERIOD && p >= MIN_ANSWERED_PER_PERIOD) return "LOW";
  return "INSUFFICIENT";
}

/**
 * 단일 사용자 한국어 성장도 계산.
 * @param {Array} rawSessions 해당 사용자 LearningSession 전체
 * @param {string} timezone
 */
export function computeKoreanGrowth(rawSessions, timezone = DEFAULT_TIMEZONE) {
  const tz = getValidTimezone(timezone);
  const sessions = normalizeGrowthSessions(rawSessions);

  const todayKey = getTodayKey(tz);
  const recentStart = shiftDaysKey(todayKey, -(GROWTH_WINDOW_DAYS - 1));
  const recentEnd = todayKey;
  const prevEnd = shiftDaysKey(recentStart, -1);
  const prevStart = shiftDaysKey(prevEnd, -(GROWTH_WINDOW_DAYS - 1));

  // (game|difficulty) -> { recent, prev, game, difficulty, area }
  const combos = new Map();
  // 난이도 도전용: 모든 단판 인정 세션의 난이도 분포 (비교 가능 여부 무관)
  const diffCounts = {
    recent: { beginner: 0, intermediate: 0, advanced: 0 },
    prev: { beginner: 0, intermediate: 0, advanced: 0 },
  };
  let lastKey = "";
  let lastEndedMs = 0;

  for (const s of sessions) {
    const g = singleGameKey(s);
    if (!g) continue; // 릴레이/복합 제외
    const diff = s.difficulty;
    if (!COMPARABLE_DIFFICULTIES.has(diff)) continue; // mixed/intermediate_advanced 제외
    const key = sessionDateKey(s, tz);
    if (!key) continue;
    if (!lastKey || key > lastKey) lastKey = key;
    const em = s.ended_at ? new Date(s.ended_at).getTime() : 0;
    if (em && em > lastEndedMs) lastEndedMs = em;

    const c = Number(s.correct_count) || 0;
    const an = Number(s.answered_count) || 0;
    const area = GAME_TO_AREA[g];
    const ck = `${g}|${diff}`;
    if (!combos.has(ck)) {
      combos.set(ck, {
        key: ck,
        game: g,
        difficulty: diff,
        area: area || null,
        recent: emptyBucket(),
        prev: emptyBucket(),
      });
    }
    const cb = combos.get(ck);
    const inRecent = key >= recentStart && key <= recentEnd;
    const inPrev = key >= prevStart && key <= prevEnd;
    if (inRecent) {
      cb.recent.correct += c;
      cb.recent.answered += an;
      cb.recent.sessions += 1;
      diffCounts.recent[diff] += 1;
    } else if (inPrev) {
      cb.prev.correct += c;
      cb.prev.answered += an;
      cb.prev.sessions += 1;
      diffCounts.prev[diff] += 1;
    }
  }

  // 비교 가능 combo 판정 + delta
  const comparable = [];
  for (const cb of combos.values()) {
    const rOk = cb.recent.sessions >= MIN_SESSIONS_PER_PERIOD && cb.recent.answered >= MIN_ANSWERED_PER_PERIOD;
    const pOk = cb.prev.sessions >= MIN_SESSIONS_PER_PERIOD && cb.prev.answered >= MIN_ANSWERED_PER_PERIOD;
    if (!rOk || !pOk) continue;
    const recentAcc = accOf(cb.recent);
    const prevAcc = accOf(cb.prev);
    const delta = Math.round((recentAcc - prevAcc) * 10) / 10;
    comparable.push({
      game: cb.game,
      difficulty: cb.difficulty,
      area: cb.area,
      recentAcc: Math.round(recentAcc * 10) / 10,
      prevAcc: Math.round(prevAcc * 10) / 10,
      delta,
      status: statusFromDelta(delta),
      recentAnswered: cb.recent.answered,
      prevAnswered: cb.prev.answered,
      recentSessions: cb.recent.sessions,
      prevSessions: cb.prev.sessions,
    });
  }

  // game_type별 delta 평균 → 전체는 game_type 균등 가중 평균 (단일 게임 독점 방지)
  const byGame = new Map();
  for (const c of comparable) {
    if (!byGame.has(c.game)) byGame.set(c.game, []);
    byGame.get(c.game).push(c.delta);
  }
  const gameDeltas = [];
  for (const [g, ds] of byGame) {
    gameDeltas.push({ game: g, delta: ds.reduce((a, b) => a + b, 0) / ds.length, area: GAME_TO_AREA[g] || null });
  }
  const overallDelta = gameDeltas.length > 0 ? Math.round((gameDeltas.reduce((a, b) => a + b.delta, 0) / gameDeltas.length) * 10) / 10 : null;

  // 전체 정확도 (비교 가능 combo의 문제수 가중)
  let rCorrect = 0, rAnswered = 0, pCorrect = 0, pAnswered = 0;
  for (const c of comparable) {
    // 가중 평균 정확도는 비교 가능 combo의 원래 bucket 합에서 재계산
    const cb = combos.get(`${c.game}|${c.difficulty}`);
    rCorrect += cb.recent.correct;
    rAnswered += cb.recent.answered;
    pCorrect += cb.prev.correct;
    pAnswered += cb.prev.answered;
  }
  const recentAccuracy = rAnswered > 0 ? Math.round((rCorrect / rAnswered) * 100 * 10) / 10 : null;
  const prevAccuracy = pAnswered > 0 ? Math.round((pCorrect / pAnswered) * 100 * 10) / 10 : null;

  // 영역별 delta (영역 내 game_type delta 평균)
  const areas = {};
  for (const a of Object.keys(AREA_LABELS)) {
    const ds = gameDeltas.filter((g) => g.area === a);
    if (ds.length === 0) {
      areas[a] = { status: "INSUFFICIENT", delta: null, games: 0 };
    } else {
      const d = ds.reduce((s, g) => s + g.delta, 0) / ds.length;
      areas[a] = { status: statusFromDelta(d), delta: Math.round(d * 10) / 10, games: ds.length };
    }
  }

  const confidence = confidenceFromTotals(rAnswered, pAnswered);
  const comparableGames = new Set(comparable.map((c) => c.game)).size;

  // 난이도 도전: 각 기간의 dominant difficulty
  const dominant = (counts) => {
    const entries = Object.entries(counts).filter(([, v]) => v > 0);
    if (entries.length === 0) return null;
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0][0];
  };

  return {
    status: statusFromDelta(overallDelta),
    delta: overallDelta,
    recentAccuracy,
    prevAccuracy,
    comparableCombos: comparable.length,
    comparableGames,
    confidence,
    recentAnsweredTotal: rAnswered,
    prevAnsweredTotal: pAnswered,
    recentSessionsTotal: comparable.reduce((s, c) => s + c.recentSessions, 0),
    prevSessionsTotal: comparable.reduce((s, c) => s + c.prevSessions, 0),
    areas,
    combos: comparable.sort((a, b) => b.delta - a.delta),
    difficultyChallenge: {
      recentDominant: dominant(diffCounts.recent),
      prevDominant: dominant(diffCounts.prev),
      recentCounts: diffCounts.recent,
      prevCounts: diffCounts.prev,
    },
    lastLearningKey: lastKey,
    lastLearningAt: lastEndedMs ? new Date(lastEndedMs).toISOString() : null,
    daysSinceLast: lastKey ? dayDiff(todayKey, lastKey) : null,
  };
}

const DIFF_LABELS = { beginner: "초급", intermediate: "중급", advanced: "고급" };

/** 관리자: 전체 학생 성장 행. */
export function computeAdminStudentGrowthRows(
  allSessions,
  users,
  userInfoMap,
  accountStatusMap,
  timezone = DEFAULT_TIMEZONE,
  eligibleIds = null
) {
  const byUser = new Map();
  for (const s of allSessions || []) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    if (eligibleIds && !eligibleIds.has(uid)) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(s);
  }
  const rows = [];
  for (const [uid, userSessions] of byUser) {
    const g = computeKoreanGrowth(userSessions, timezone);
    const info = userInfoMap[uid] || {};
    rows.push({
      userId: uid,
      nickname: info.nickname || info.full_name || "(닉네임 없음)",
      country: info.country_code || "",
      level: accountStatusMap[uid]?.current_level || "",
      delta: g.delta,
      status: g.status,
      recentAccuracy: g.recentAccuracy,
      prevAccuracy: g.prevAccuracy,
      comparableCombos: g.comparableCombos,
      comparableGames: g.comparableGames,
      confidence: g.confidence,
      vocabDelta: g.areas.vocab.delta,
      vocabStatus: g.areas.vocab.status,
      grammarDelta: g.areas.grammar.delta,
      grammarStatus: g.areas.grammar.status,
      listeningDelta: g.areas.listening.delta,
      listeningStatus: g.areas.listening.status,
      lastLearningKey: g.lastLearningKey,
      lastLearningAt: g.lastLearningAt,
      daysSinceLast: g.daysSinceLast,
      inactive7: g.daysSinceLast == null || g.daysSinceLast >= 7,
      growth: g,
    });
  }
  // 기본 정렬: 성장도 높은 순, INSUFFICIENT은 하단
  rows.sort((a, b) => {
    if (a.status === "INSUFFICIENT" && b.status !== "INSUFFICIENT") return 1;
    if (b.status === "INSUFFICIENT" && a.status !== "INSUFFICIENT") return -1;
    return (b.delta ?? -Infinity) - (a.delta ?? -Infinity);
  });
  return rows;
}

export function formatDelta(delta) {
  if (delta == null) return "—";
  const v = Math.round(delta * 10) / 10;
  return `${v >= 0 ? "+" : ""}${v.toFixed(1)}%p`;
}

export function formatAccuracy(acc) {
  if (acc == null) return "—";
  return `${Math.round(acc * 10) / 10}%`;
}

export function difficultyLabel(diff) {
  return DIFF_LABELS[diff] || diff || "—";
}