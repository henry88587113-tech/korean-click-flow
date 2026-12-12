/**
 * 게임 결과 저장용 payload 생성 유틸리티 (호환성 re-export)
 *
 * 실제 payload 로직과 ranking_eligible 판정 로직은 base44/shared/gameResultPayload.ts 에 위치합니다.
 * 클라이언트와 Backend Function이 동일한 단일 원본을 사용합니다.
 * 기존 src/lib/gameResultPayloadUtils import 경로가 깨지지 않도록 re-export만 제공합니다.
 * payload 코드를 두 벌로 복사하지 않습니다.
 *
 * ranking_eligible은 클라이언트가 전달하지 않고 서버에서만 결정합니다.
 */
export {
  clampNonNegative,
  validateGameResultData,
  buildGameSessionPayload,
  buildGameAnswerPayloads,
  buildLearningSessionPayload,
  determineRankingEligible,
  MAX_POINTS_PER_GAME,
  getMaxScoreForGameType,
  getRankingPointsForGameType,
  isWordMatchGameType,
  WORD_MATCH_PAIRS_PER_QUESTION,
  WORD_MATCH_MAX_PAIR_SCORE,
} from "../../base44/shared/gameResultPayload";