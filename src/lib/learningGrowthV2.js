/**
 * 학습 성장 분석 V2 — 공통 계산 모듈 재노출.
 * 원본 단일 소스는 `base44/shared/learningGrowth.ts` 이며,
 * 앱(브라우저)과 테스트가 같은 계산 규칙을 쓰도록 여기서만 re-export 한다.
 * (계산 규칙을 복사해 두 벌로 만들지 않는다.)
 */
export {
  GROWTH_CONFIG,
  sessionTimeMs,
  localDateKey,
  isValidGrowthSession,
  selectValidGrowthSessions,
  computeWindowStats,
  statusFromChange,
  windowForGroupSize,
  insufficientGrowthResult,
  computeUserGrowth,
  buildTimeline,
  computePeriodSummaries,
  buildWeeklySeries,
  computeCohortOverview,
  buildPlayBinStats,
} from '../../base44/shared/learningGrowth';
