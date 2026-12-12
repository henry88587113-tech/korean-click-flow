/**
 * 공통 텍스트 정답 판정 유틸리티 (shared 단일 원본)
 *
 * 텍스트 입력형 게임 공통 (타이핑, 동사 타이핑, 맞춤법 입력, 받아쓰기, 듣고 입력하기, 텍스트 빈칸 채우기)
 * 이미지 클릭, 카드 뒤집기, 문장 배열 등 텍스트를 직접 입력하지 않는 게임은 사용하지 않습니다.
 *
 * 본 파일은 React, DOM, window, document, localStorage, Base44 Entity, SDK에 의존하지 않습니다.
 * 클라이언트와 Backend Function이 동일한 판정 함수를 사용합니다.
 *
 * 정규화 규칙:
 * - null/undefined → 빈 문자열
 * - String 변환
 * - Unicode NFKC 정규화
 * - 띄어쓰기, 문장부호, 대소문자, 작은따옴표, 하이픈 모두 유지
 * - 한글 글자/철자/순서 변경 없음
 */

/**
 * 텍스트 답안 정규화
 * 원본 값은 변경하지 않고 새 문자열을 반환합니다.
 *
 * NFKC 정규화만 수행하며 띄어쓰기·문장부호·대소문자·작은따옴표·하이픈을
 * 모두 유지합니다. 원문과 완전히 일치해야 정답으로 인정됩니다.
 */
export function normalizeTextAnswer(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  return str.normalize("NFKC");
}

/**
 * compareTextAnswers 반환 타입
 */
export interface TextAnswerComparison {
  isCorrect: boolean;
  normalizedUserAnswer: string;
  normalizedCorrectAnswer: string;
  errorType: "none" | "empty" | "spacing" | "missing_character" | "extra_character" | "typo_or_order";
  errorDetail: string;
}

/**
 * 텍스트 답안 비교 (채점)
 *
 * 반환:
 * {
 *   isCorrect: boolean,
 *   normalizedUserAnswer: string,
 *   normalizedCorrectAnswer: string,
 *   errorType: "none" | "empty" | "spacing"
 *            | "missing_character" | "extra_character" | "typo_or_order",
 *   errorDetail: string
 * }
 *
 * 정답 규칙:
 * - NFKC 정규화 후 완전히 일치하면 정답
 * - 띄어쓰기, 문장부호, 대소문자, 작은따옴표, 하이픈 차이는 오답
 * - 글자 누락/추가/오타/순서 오류는 오답
 */
export function compareTextAnswers({
  userAnswer,
  correctAnswer,
}: {
  userAnswer: unknown;
  correctAnswer: unknown;
}): TextAnswerComparison {
  const rawUser = userAnswer === null || userAnswer === undefined ? "" : String(userAnswer);
  const rawCorrect = correctAnswer === null || correctAnswer === undefined ? "" : String(correctAnswer);

  const normalizedUserAnswer = normalizeTextAnswer(rawUser);
  const normalizedCorrectAnswer = normalizeTextAnswer(rawCorrect);

  // 1. 빈 입력
  if (normalizedUserAnswer === "") {
    return {
      isCorrect: false,
      normalizedUserAnswer,
      normalizedCorrectAnswer,
      errorType: "empty",
      errorDetail: "입력이 비어 있습니다.",
    };
  }

  // 2. NFKC 정규화 후 일치 → 정답 (원본 일치 포함)
  if (normalizedUserAnswer === normalizedCorrectAnswer) {
    return {
      isCorrect: true,
      normalizedUserAnswer,
      normalizedCorrectAnswer,
      errorType: "none",
      errorDetail: "완전히 일치합니다.",
    };
  }

  // 3. 띄어쓰기 차이만 있는지 확인 → 오답 (spacing)
  const userNoSpace = normalizedUserAnswer.replace(/\s+/gu, "");
  const correctNoSpace = normalizedCorrectAnswer.replace(/\s+/gu, "");
  if (userNoSpace === correctNoSpace) {
    return {
      isCorrect: false,
      normalizedUserAnswer,
      normalizedCorrectAnswer,
      errorType: "spacing",
      errorDetail: "띄어쓰기가 다릅니다.",
    };
  }

  // 4. 글자 누락 / 추가 / 오타 / 순서 오류
  let errorType: TextAnswerComparison["errorType"] = "typo_or_order";
  let errorDetail = "글자가 누락되었거나, 추가되었거나, 오타 또는 순서가 다릅니다.";
  if (normalizedUserAnswer.length < normalizedCorrectAnswer.length) {
    errorType = "missing_character";
    errorDetail = "글자가 누락되었습니다.";
  } else if (normalizedUserAnswer.length > normalizedCorrectAnswer.length) {
    errorType = "extra_character";
    errorDetail = "글자가 추가되었습니다.";
  }

  return {
    isCorrect: false,
    normalizedUserAnswer,
    normalizedCorrectAnswer,
    errorType,
    errorDetail,
  };
}