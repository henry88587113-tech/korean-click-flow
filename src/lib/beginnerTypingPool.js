/**
 * 초급 타이핑 통합 문제은행 풀 유틸리티 — 클라이언트 호환 re-export.
 *
 * 실제 로직은 base44/shared/beginnerTypingPool.ts(단일 원본)에 있으며,
 * 클라이언트와 Backend Function이 동일한 풀 구성 로직을 사용한다.
 */
export {
  buildBeginnerTypingPool,
  toTypingPoolQuestion,
  dedupePoolQuestions,
  normalizeSentenceKey,
} from "../../base44/shared/beginnerTypingPool";