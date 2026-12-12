/**
 * 말문클릭 공통 게임 규칙 설정
 *
 * 모든 게임이 공통으로 사용하는 규칙을 한 곳에 정의합니다.
 * 게임마다 복사하여 따로 구현하지 않습니다.
 *
 * 이 파일은 순수 설정 값만 포함하며 React 상태나 Entity 호출을 하지 않습니다.
 */

import {
  POINTS_PER_CORRECT,
  POINTS_PER_WRONG,
  QUESTIONS_PER_GAME,
  MAX_GAME_SCORE,
  SCORE_SCALE_VERSION,
  normalizeGameScore,
} from "../../base44/shared/scoringConfig";

export {
  POINTS_PER_CORRECT,
  POINTS_PER_WRONG,
  QUESTIONS_PER_GAME,
  MAX_GAME_SCORE,
  SCORE_SCALE_VERSION,
  normalizeGameScore,
};

export const GAME_RULES_VERSION = 1;

/**
 * 공통 게임 규칙
 *
 * 적용 범위:
 * - 모든 게임 공통: 문제당 1회 판정, 정답·오답 후 다음 문제 이동,
 *   정답·오답 카운터, 문제별 결과 기록, 전체 결과와 오답 풀이,
 *   정상 완료 시 학습 이력과 랭킹 연결
 *
 * 텍스트 입력형 게임 공통 (textAnswerUtils.js 사용):
 * - typing (타이핑)
 * - verb_typing (동사 타이핑)
 * - spelling (맞춤법 입력)
 * - listening_dictation (받아쓰기)
 * - listening (듣고 입력하기)
 * - fill_blank (텍스트 입력 방식의 빈칸 채우기)
 *
 * 비텍스트 입력형 게임 (textAnswerUtils 사용 안 함):
 * - image_click, card_flip, sentence_order 등
 */
export const COMMON_GAME_RULES = {
  /** 한 문제의 최종 판정 횟수 — 항상 1회, 재입력 금지 */
  attemptsPerQuestion: 1,

  /** [legacy/미사용] 정답·오답 후 자동 이동 여부 선언. 실제 progression은 각 GameRunner가 결정 —
   *  학습형(Listening/Dictation/FillBlank/Tikitaka/WrongSentence/SentenceOrder/ImageSceneChoice)=수동 다음 문제,
   *  속도형(Typing/VerbTyping/WordRush)=자동 이동. 현재 이 값을 읽는 곳 없음(참고용 선언). */
  advanceAfterAnswer: true,

  /** 속도형 게임(Typing/VerbTyping)의 자동 다음 문제 이동 대기 시간(ms).
   *  학습형 게임은 수동 "다음 문제" 버튼을 사용하므로 이 값을 사용하지 않는다. */
  feedbackDelayMs: 800,

  /** [AUTO NEXT V2] 입력형 게임(받아쓰기/타이핑/동사타이핑/문장변형 입력/이미지단어/이미지문장)의
   *  정답·오답 결과 표시 시간(ms) — 1.2초 후 자동 다음 문제 이동. "다음 문제" 버튼은 병행 유지. */
  autoAdvanceDelayMs: 1200,

  /** [legacy/미사용] 오답 후 자동 이동 대기 시간 선언. 실제로는 오답도 feedbackDelayMs(800ms)와 동일하게 동작.
   *  현재 이 값을 읽는 곳 없음(참고용 선언). */
  wrongFeedbackDelayMs: 1200,

  /** 오답이면 원래 정답 표시 */
  showCorrectAnswerAfterWrong: true,

  /** 정답 수 기록 */
  trackCorrectCount: true,

  /** 오답 수 기록 */
  trackWrongCount: true,

  /** 문제별 사용자 답과 정답을 기록 */
  trackAnswerRecords: true,

  /** 한 게임의 표준 최대 점수 (문제당 10점 × 10문제 = 100점) */
  maxPointsPerGame: MAX_GAME_SCORE,
};