/**
 * 공통 텍스트 정답 판정 유틸리티 (호환성 re-export)
 *
 * 실제 판정 로직은 base44/shared/textAnswerUtils.ts 에 위치합니다.
 * 클라이언트와 Backend Function이 동일한 단일 원본을 사용합니다.
 * 기존 src/lib/textAnswerUtils import 경로가 깨지지 않도록 re-export만 제공합니다.
 * 판정 코드를 두 벌로 복사하지 않습니다.
 */
export { normalizeTextAnswer, compareTextAnswers } from "../../base44/shared/textAnswerUtils";