/**
 * 타이핑 게임 정답 판정 유틸리티 (타이핑 전용 단일 원본 re-export).
 *
 * 실제 판정 로직은 base44/shared/typingAnswerUtils.ts 에 위치한다.
 * 일반 타이핑 게임(typing)만 사용하며, 띄어쓰기·문장부호 차이는 CORRECT,
 * 글자 누락/추가/오타/다른 단어는 WRONG으로 판정한다.
 *
 * 동사 타이핑·받아쓰기·듣고입력·빈칸 등 다른 게임은 공용 textAnswerUtils.ts 를
 * 그대로 사용하므로 본 파일의 변경이 다른 게임에 영향을 주지 않는다.
 *
 * 기존 TypingGameRunner가 두 개의 위치 인자로 호출하므로 객체 형식으로 변환하는
 * 래퍼를 제공한다. 중복 정규화 코드를 두 파일에 남기지 않는다.
 */
import { normalizeTypingAnswer, compareTypingAnswers } from "../../base44/shared/typingAnswerUtils";

/**
 * 기존 호출 방식: gradeTypingAnswer(userInput, correctAnswer)
 * 공통 함수 호출 방식: compareTypingAnswers({ userAnswer, correctAnswer })
 */
export function gradeTypingAnswer(userInput, correctAnswer) {
  return compareTypingAnswers({
    userAnswer: userInput,
    correctAnswer,
  });
}

export { normalizeTypingAnswer };