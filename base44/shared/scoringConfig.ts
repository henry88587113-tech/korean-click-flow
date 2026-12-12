/**
 * 말문클릭 통일 점수 체계 (shared 단일 원본)
 *
 * 모든 게임 공통:
 * - 정확히 10문제
 * - 문제당 정답 10점, 오답 0점
 * - 한 게임 최고 100점
 *
 * 클라이언트와 Backend Function이 동일한 상수/정규화 함수를 사용한다.
 * React/DOM/SDK에 의존하지 않는 순수 값/함수만 포함한다.
 *
 * 점수 상수는 각 게임 파일에 하드코딩하지 않고 이 파일에서만 정의한다.
 */

export const POINTS_PER_CORRECT = 10;
export const POINTS_PER_WRONG = 0;
export const QUESTIONS_PER_GAME = 10;
export const MAX_GAME_SCORE = 100;
export const SCORE_SCALE_VERSION = 2;

/**
 * 점수를 100점 체계로 정규화한다.
 *
 * - 신규(v2, scoreScaleVersion >= 2) 기록은 이미 0~100 체계이므로 100 상한만 적용.
 * - 과거(v1/미지정) 기록 중 100 초과 저장값은 10으로 나누어 100점 체계로 변환
 *   (예: 1000→100, 900→90, 700→70). 100 이하 값은 그대로 사용한다.
 *
 * 학습 이력, 개인 최고점, 종합/게임별 랭킹, 결과 화면, 관리자 통계가
 * 모두 이 함수를 통해 점수를 비교·표시한다. 기존 1,000점 체계 기록 때문에
 * 신규 100점 기록이 불리해지지 않도록 정규화한다.
 *
 * @param score 저장된 점수(raw_score / ranking_points)
 * @param scoreScaleVersion 해당 기록의 점수 체계 버전 (LearningSession.scoring_version)
 * @param totalQuestions 해당 게임의 총 문제 수 (정보용, 호환 판단 보조)
 */
export function normalizeGameScore(
  score: number,
  scoreScaleVersion?: number,
  totalQuestions?: number
): number {
  const n = Number(score);
  if (!Number.isFinite(n) || n < 0) return 0;
  // totalQuestions는 향후 확장을 위해 파라미터로 받되, 현재는 버전 기반 정규화를 사용한다.
  void totalQuestions;
  if (Number(scoreScaleVersion) >= SCORE_SCALE_VERSION) {
    return Math.min(n, MAX_GAME_SCORE);
  }
  // 과거 체계(v1/미지정): 100 초과 저장값은 10으로 나눈다.
  if (n > MAX_GAME_SCORE) {
    return Math.min(Math.round(n / 10), MAX_GAME_SCORE);
  }
  return Math.min(n, MAX_GAME_SCORE);
}