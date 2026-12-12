/**
 * 학생 학습 리포트 집계 유틸 (신규, 순수 함수).
 *
 * 목적: 학생 화면의 "최근 7일/30일 학습시간"과 "게임별 학습 분석"이
 * 관리자 학습 활동 분석(StudentActivityTable 7일/30일, computeGameTypeAnalytics)과
 * 동일한 기준으로 계산되도록 단일 원본을 제공한다.
 *
 * 원칙:
 * - 기존 Entity/Backend 미변경. LearningSession 원본만 사용.
 * - 중복 제거: dedupeLearningSessions(관리자 dedupeSessions와 동일 로직).
 * - 완료 필터: completion_status === "completed".
 * - 시간 검증: getValidDurationSeconds(0 < 초 <= 14400) — 관리자 computeStudentActivityRows 동일 기준.
 * - 7일/30일 rolling window: today-6 / today-29 (관리자 computeStudentActivityRows.time7/time30 동일).
 * - 게임별: 단판(game_types 길이 1)만 귀속, 릴레이는 합산 점수이므로 제외 — 관리자 computeGameTypeAnalytics 단판 기준과 동일.
 */
import {
  dedupeLearningSessions,
  filterCompletedSessions,
  normalizeGameType,
  GAME_OVERVIEW_LABELS,
} from "@/lib/learningStatsUtils";
import {
  getValidDurationSeconds,
  sessionDateKey,
  getTodayKey,
  shiftDaysKey,
  DEFAULT_TIMEZONE,
} from "@/lib/learningActivityStats";
import { getValidTimezone } from "@/lib/achievementStats";

export { DEFAULT_TIMEZONE };

/**
 * 최근 7일 / 30일 학습시간(초).
 * 관리자 computeStudentActivityRows 의 time7/time30 과 동일 기준.
 */
export function computeTimeWindows(rawSessions, timezone = DEFAULT_TIMEZONE) {
  const tz = getValidTimezone(timezone);
  const deduped = dedupeLearningSessions(rawSessions || []);
  const completed = filterCompletedSessions(deduped);
  const todayKey = getTodayKey(tz);
  const cutoff7 = shiftDaysKey(todayKey, -6);
  const cutoff30 = shiftDaysKey(todayKey, -29);
  let time7 = 0;
  let time30 = 0;
  for (const s of completed) {
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    const key = sessionDateKey(s, tz);
    if (!key) continue;
    if (key >= cutoff7) time7 += dur;
    if (key >= cutoff30) time30 += dur;
  }
  return { time7Seconds: time7, time30Seconds: time30 };
}

/**
 * 게임별 학습 분석 (단판 완료 + 유효시간 기준).
 * 관리자 computeGameTypeAnalytics 단판(singleSessions) 기준과 동일.
 * 반환: [{ game, label, playCount, totalSeconds, avgAccuracy }] (학습시간 내림차순)
 */
export function computeGameBreakdown(rawSessions) {
  const deduped = dedupeLearningSessions(rawSessions || []);
  const completed = filterCompletedSessions(deduped);
  const byGame = new Map();
  for (const s of completed) {
    if (!Array.isArray(s.game_types) || s.game_types.length !== 1) continue;
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    const g = normalizeGameType(s.game_types[0]);
    if (!g) continue;
    const a =
      byGame.get(g) || {
        game: g,
        playCount: 0,
        totalSeconds: 0,
        totalCorrect: 0,
        totalQuestions: 0,
      };
    a.playCount += 1;
    a.totalSeconds += dur;
    a.totalCorrect += Number(s.correct_count) || 0;
    a.totalQuestions += Number(s.total_questions) || 0;
    byGame.set(g, a);
  }
  return [...byGame.values()]
    .map((a) => ({
      game: a.game,
      label: GAME_OVERVIEW_LABELS[a.game] || a.game,
      playCount: a.playCount,
      totalSeconds: a.totalSeconds,
      avgAccuracy:
        a.totalQuestions > 0
          ? Math.round((a.totalCorrect / a.totalQuestions) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.totalSeconds - a.totalSeconds);
}