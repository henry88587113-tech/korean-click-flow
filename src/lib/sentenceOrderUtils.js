/**
 * 문장 나열 게임 유틸리티 — 클라이언트 호환 re-export.
 *
 * 실제 로직은 base44/shared/sentenceOrderUtils.ts(단일 원본)에 있으며,
 * 클라이언트와 Backend Function이 동일한 조각 파싱·판정·검증 로직을 사용한다.
 */
export {
  parsePiecesFromQuestion,
  normalizeForJudge,
  buildUserAnswerFromOrder,
  createPieceInstances,
  createInitialSelection,
  selectPiece,
  deselectPiece,
  resetSelection,
  isAllSelected,
  canSubmit,
  judgeSentenceOrder,
  findCorrectOrderFromAnswer,
  isShuffledDifferentFromCorrect,
  validateSentenceOrderRow,
  dedupeByAnswer,
  parseAcceptedAnswersCell,
  normalizeAcceptedAnswers,
  canBuildFromPieces,
} from "../../base44/shared/sentenceOrderUtils";