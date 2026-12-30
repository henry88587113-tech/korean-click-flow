/**
 * 타이핑 게임 전용 정답 정규화/비교 (초급·중급·고급 공통 단일 원본).
 * =========================================================================
 * - 일반 타이핑 게임(game_type=typing) 전용. 동사 타이핑·받아쓰기·듣고입력·빈칸 등
 *   다른 게임은 공용 textAnswerUtils.ts 를 그대로 사용하며 본 파일을 사용하지 않는다.
 * - 타이핑 게임은 클라이언트 채점이 source-of-truth(서버 재판정 없음).
 *   실시간 채점과 결과 화면이 동일 compareTypingAnswers 를 사용하므로 불일치가 없다.
 *
 * 정규화 순서(normalizeTypingAnswer):
 *   1. null/undefined → 빈 문자열
 *   2. String 변환
 *   3. Unicode NFKC 정규화 (전각→반각, 호환 자모 통합)
 *   4. 모든 whitespace 제거 (공백/탭/줄바꿈/Unicode whitespace)
 *   5. Unicode 문장부호(\p{P}) + 물결표(~) 제거
 *
 * 절대 제거/수정하지 않는 것:
 *   한글 글자, 영문 글자, 숫자. 글자 누락/추가/오타/다른 단어는 오답로 유지.
 *
 * 판정:
 *   - 정규화 후 일치 → CORRECT (띄어쓰기·문장부호 차이만 있으면 CORRECT)
 *   - 빈 입력 → WRONG(empty)
 *   - 그 외(글자 누락/추가/오타/다른 단어) → WRONG
 * =========================================================================
 */

export function normalizeTypingAnswer(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  const nfkc = str.normalize("NFKC");
  // 4. 모든 whitespace 제거
  const noSpace = nfkc.replace(/\s+/gu, "");
  // 5. Unicode 문장부호(\p{P}: Pc Pd Pe Pf Pi Po Ps) + 물결표(~) 제거.
  //    ~ 는 Unicode Sm(기호)라 \p{P} 에 미포함이나 사용자 요청 제거 대상.
  const noPunct = noSpace.replace(/[\p{P}~]/gu, "");
  return noPunct;
}

/** 짧은 쪽 글자가 긴 쪽 안에 같은 순서로 들어 있는지(글자 누락인지, 다른 단어인지 구분) */
function isSubsequence(shortText: string, longText: string): boolean {
  let i = 0;
  for (let j = 0; j < longText.length && i < shortText.length; j += 1) {
    if (shortText[i] === longText[j]) i += 1;
  }
  return i === shortText.length;
}

export interface TypingAnswerComparison {
  isCorrect: boolean;
  normalizedUserAnswer: string;
  normalizedCorrectAnswer: string;
  errorType: "none" | "empty" | "missing_character" | "extra_character" | "typo_or_order" | "wrong_script" | "wrong_order";
  errorDetail: string;
}

/**
 * 타이핑 답안 비교(채점). 띄어쓰기·문장부호 차이는 CORRECT, 글자 단위 차이는 WRONG.
 */
export function compareTypingAnswers({
  userAnswer,
  correctAnswer,
}: {
  userAnswer: unknown;
  correctAnswer: unknown;
}): TypingAnswerComparison {
  const normalizedUserAnswer = normalizeTypingAnswer(userAnswer);
  const normalizedCorrectAnswer = normalizeTypingAnswer(correctAnswer);

  if (normalizedUserAnswer === "") {
    return {
      isCorrect: false,
      normalizedUserAnswer,
      normalizedCorrectAnswer,
      errorType: "empty",
      errorDetail: "입력이 비어 있습니다.",
    };
  }

  if (normalizedUserAnswer === normalizedCorrectAnswer) {
    return {
      isCorrect: true,
      normalizedUserAnswer,
      normalizedCorrectAnswer,
      errorType: "none",
      errorDetail: "일치합니다.",
    };
  }

  let errorType: TypingAnswerComparison["errorType"] = "typo_or_order";
  let errorDetail = "글자가 누락되었거나, 추가되었거나, 오타 또는 순서가 다릅니다.";
  const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/u;
  const LATIN = /[A-Za-z]/;
  if (HANGUL.test(normalizedCorrectAnswer) && !HANGUL.test(normalizedUserAnswer) && LATIN.test(normalizedUserAnswer)) {
    // 영어(알파벳)로 바꿔 쓴 답 — 예전에는 '글자가 누락되었습니다'로 잘못 진단했다.
    errorType = "wrong_script";
    errorDetail = "영어로 입력되었습니다. 한국어(한글)로 입력해 주세요.";
  } else if (
    normalizedUserAnswer.length === normalizedCorrectAnswer.length
    && normalizedUserAnswer.split("").sort().join("") === normalizedCorrectAnswer.split("").sort().join("")
  ) {
    // 같은 글자를 다른 순서로 적은 경우
    errorType = "wrong_order";
    errorDetail = "글자 순서가 다릅니다.";
  } else if (normalizedUserAnswer.length < normalizedCorrectAnswer.length) {
    // 2026-12-31 뮤즈 FAIL: 정답 문장을 다른 단어로 바꿔 쓴 오답(예: 정답 '…먹어요'에 '먹다')에게
    // "글자가 누락되었습니다"라고 하면 틀린 설명이었다 → 진짜로 글자만 빠진 경우(같은 순서로 다 들어 있음)에만 누락이라 한다.
    if (isSubsequence(normalizedUserAnswer, normalizedCorrectAnswer)) {
      errorType = "missing_character";
      errorDetail = "글자가 누락되었습니다.";
    } else {
      errorType = "typo_or_order";
      errorDetail = "정답과 다른 단어·문장입니다. 정답 문장을 다시 확인해 주세요.";
    }
  } else if (normalizedUserAnswer.length > normalizedCorrectAnswer.length) {
    if (isSubsequence(normalizedCorrectAnswer, normalizedUserAnswer)) {
      errorType = "extra_character";
      errorDetail = "글자가 추가되었습니다.";
    } else {
      errorType = "typo_or_order";
      errorDetail = "정답과 다른 단어·문장입니다. 정답 문장을 다시 확인해 주세요.";
    }
  }

  return {
    isCorrect: false,
    normalizedUserAnswer,
    normalizedCorrectAnswer,
    errorType,
    errorDetail,
  };
}