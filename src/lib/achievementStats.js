/**
 * 학습 성취 통계 유틸리티 (호환성 re-export)
 *
 * 실제 로직은 base44/shared/achievementStats.ts 에 위치합니다.
 * 클라이언트와 Backend Function이 동일한 단일 원본을 사용합니다.
 * 기존 src/lib/achievementStats import 경로가 깨지지 않도록 re-export만 제공합니다.
 */
export {
  DEFAULT_TIMEZONE,
  toDateKey,
  getValidTimezone,
  dedupeSessions,
  isAchievementEligibleRecord,
  resolveGameType,
  computeLearningDays,
  computeAchievementStats,
  getStudentCardStatus,
  getCertificateStatus,
} from "../../base44/shared/achievementStats";