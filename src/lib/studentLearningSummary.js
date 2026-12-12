/**
 * 학생 학습 종합 집계 공통 유틸 (단일 원천).
 *
 * 목적: 학생 페이지 모든 탭(요약/게임별/이력/랭킹/성장/업적)과 관리자 학생 상세가
 * 동일한 "본인 LearningSession(완료 + 중복 제거)" 기준으로 계산되도록 통일.
 *
 * 원칙:
 * - 기존 computeLearningStats / computeGameOverview / computeLearningDays / dedupeLearningSessions 재사용.
 * - 기존 점수·랭킹 정책 미변경.
 * - 새 Entity/Backend 없음.
 * - 시간대: Asia/Seoul(또는 전달된 timezone).
 */
import {
  dedupeLearningSessions,
  filterCompletedSessions,
  computeLearningStats,
  computeGameOverview,
  GAME_OVERVIEW_LABELS,
  normalizeGameType,
} from "@/lib/learningStatsUtils";
import {
  computeLearningDays,
  toDateKey,
  getValidTimezone,
  DEFAULT_TIMEZONE,
} from "@/lib/achievementStats";
import { normalizeGameScore } from "@/lib/gameRulesConfig";

export { DEFAULT_TIMEZONE };

/**
 * 학생 종합 요약. computeLearningStats(완료+중복제거) 결과에
 * 학습일/연속일/단판·릴레이 횟수를 추가한다.
 */
export function computeStudentSummary(rawSessions, timezone = DEFAULT_TIMEZONE) {
  const tz = getValidTimezone(timezone);
  const base = computeLearningStats(rawSessions || []);
  const deduped = dedupeLearningSessions(rawSessions || []);
  const completed = filterCompletedSessions(deduped);
  const { learningDays, currentStreak } = computeLearningDays(completed, tz);

  let singleCount = 0;
  let relayCount = 0;
  for (const s of completed) {
    if (s.session_mode === "single") singleCount += 1;
    else if (s.session_mode === "relay") relayCount += 1;
  }

  return {
    ...base,
    learningDays,
    currentStreak,
    singleCount,
    relayCount,
  };
}

/** (관리자 상세 재용) 게임별 통계. */
export function computeStudentGameOverview(rawSessions) {
  return computeGameOverview(rawSessions || []);
}

/**
 * 성장 분석.
 * - 최근 7일 vs 이전 7일: 점수·정확도·학습시간 변화.
 * - 게임별: 최근 평균 정확도 vs 이전 평균 정확도 → 가장 많이 성장한 게임 / 개선 필요 게임.
 * - 추천 학습: 최근 정확도가 가장 낮은 게임(최소 3세션).
 * - 세션 수 미달(3회 미만) 시 insufficient=true.
 */
export function computeGrowthAnalysis(rawSessions, timezone = DEFAULT_TIMEZONE) {
  const tz = getValidTimezone(timezone);
  const deduped = dedupeLearningSessions(rawSessions || []);
  const completed = filterCompletedSessions(deduped);

  if (completed.length < 3) {
    return { insufficient: true, sessionCount: completed.length };
  }

  const todayKey = toDateKey(new Date().toISOString(), tz);
  const shift = (k, d) => {
    const ms = new Date(k + "T00:00:00Z").getTime() + d * 24 * 60 * 60 * 1000;
    return toDateKey(new Date(ms).toISOString(), "UTC");
  };
  const recentStart = shift(todayKey, -6);
  const prevStart = shift(todayKey, -13);
  const prevEnd = shift(todayKey, -7);

  let recentScore = 0,
    prevScore = 0,
    recentCorrect = 0,
    recentQ = 0,
    prevCorrect = 0,
    prevQ = 0,
    recentTime = 0,
    prevTime = 0;
  const gameStats = {};

  for (const s of completed) {
    const key = toDateKey(s.ended_at || s.started_at || s.created_date || "", tz);
    if (!key) continue;
    const score = normalizeGameScore(
      s.ranking_points,
      s.scoring_version,
      s.total_questions
    );
    const c = Number(s.correct_count) || 0;
    const q = Number(s.total_questions) || 0;
    const dur = Number(s.active_duration_seconds) || 0;
    const isSingleGame =
      Array.isArray(s.game_types) && s.game_types.length === 1;
    const gt = isSingleGame ? normalizeGameType(s.game_types[0]) : null;

    const bucket = (gameStats[gt] ||= { recent: [], prev: [], count: 0 });
    if (gt) bucket.count += 1;

    if (key >= recentStart) {
      recentScore += score;
      recentCorrect += c;
      recentQ += q;
      recentTime += dur;
      if (gt) bucket.recent.push(q > 0 ? (c / q) * 100 : 0);
    } else if (key >= prevStart && key <= prevEnd) {
      prevScore += score;
      prevCorrect += c;
      prevQ += q;
      prevTime += dur;
      if (gt) bucket.prev.push(q > 0 ? (c / q) * 100 : 0);
    }
  }

  const scoreChange = prevScore > 0 ? Math.round(((recentScore - prevScore) / prevScore) * 100) : null;
  const accChange =
    prevQ > 0 && recentQ > 0
      ? Math.round(((recentCorrect / recentQ) - (prevCorrect / prevQ)) * 1000) / 10
      : null;
  const timeChange = prevTime > 0 ? Math.round(((recentTime - prevTime) / prevTime) * 100) : null;

  let mostImproved = null;
  let needsPractice = null;
  let recommended = null;

  for (const [g, st] of Object.entries(gameStats)) {
    if (st.count < 3) continue;
    const recentAvg =
      st.recent.length > 0
        ? st.recent.reduce((a, b) => a + b, 0) / st.recent.length
        : null;
    const prevAvg =
      st.prev.length > 0
        ? st.prev.reduce((a, b) => a + b, 0) / st.prev.length
        : null;
    const label = GAME_OVERVIEW_LABELS[g] || g;
    if (recentAvg != null) {
      if (!recommended || recentAvg < recommended.acc) {
        recommended = { game: g, label, acc: recentAvg };
      }
      if (prevAvg != null) {
        const delta = recentAvg - prevAvg;
        if (!mostImproved || delta > mostImproved.delta) {
          mostImproved = { game: g, label, delta, recentAcc: recentAvg, prevAcc: prevAvg };
        }
        if (!needsPractice || recentAvg < needsPractice.acc) {
          needsPractice = { game: g, label, acc: recentAvg };
        }
      }
    }
  }

  return {
    insufficient: false,
    sessionCount: completed.length,
    recentScore,
    prevScore,
    scoreChange,
    accChange,
    timeChange,
    recentTime,
    prevTime,
    mostImproved,
    needsPractice,
    recommended,
  };
}