/**
 * 교재 학습관리 공통 규칙 — 원본 단일 소스(`base44/shared/textbookLearning.ts`) 재노출.
 * heartbeat 상한(cap)·session_key 검증·가짜 진행률 금지 규칙을 그대로 사용한다.
 */
export {
  STUDY_HEARTBEAT_INTERVAL_SECONDS,
  MAX_HEARTBEAT_DELTA_SECONDS,
  PROGRESS_STATUSES,
  PROGRESS_SOURCES,
  buildProgressKey,
  buildSessionUniqueKey,
  isValidSessionKey,
  clampHeartbeatDelta,
  computeHeartbeatDeltaSeconds,
  buildProgressDto,
  computeCompletionRate,
  maskEmail,
} from '../../base44/shared/textbookLearning';
