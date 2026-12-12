/**
 * 레벨테스트 문제 공급자.
 * 나중에 CSV 업로드 또는 Entity 조회를 이 파일 하나에 연결.
 *
 * 현재는 실제 문제 데이터가 없으므로 configured: false를 반환.
 * UI에서는 이 상태를 정상적인 준비 상태로 처리.
 */

import { PROBE_LEVEL_CODES, ASSESSMENT_GAME_TYPES } from "@/lib/levelAssessmentConfig";

/**
 * 문제를 로드한다.
 * 현재는 문제은행이 연결되지 않았으므로 항상 configured: false 반환.
 *
 * @param {object} params
 * @param {string} params.probeLevelCode - 탐색 단계 코드
 * @param {string[]} params.gameTypes - 문제 유형 목록
 * @param {number} params.count - 필요 문제 수
 * @returns {Promise<{ configured: boolean, questions: array, errorCode?: string }>}
 */
export async function loadAssessmentQuestions({ probeLevelCode, gameTypes, count }) {
  // 파라미터 검증 (향후 데이터 소스 연결 시 사용)
  // 현재는 검증만 하고 미연결 상태 반환
  return {
    configured: false,
    questions: [],
    errorCode: "QUESTION_SOURCE_NOT_CONFIGURED",
  };
}

/**
 * 문제 공급자 설정 여부 확인.
 * (향후 CSV 또는 Entity 연결 시 이 함수만 수정하면 됨)
 */
export function isQuestionSourceConfigured() {
  return false;
}

export { PROBE_LEVEL_CODES, ASSESSMENT_GAME_TYPES };