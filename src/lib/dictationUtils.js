/**
 * 듣기 받아쓰기(listening_dictation) 게임 클라이언트 공용 순수 함수.
 *
 * 보안: 정답 판정은 클라이언트에서 수행하지 않고 Backend 판정 함수(judgeDictationAnswer)를 사용한다.
 * 이 모듈은 문제 정규화만 담당하며, correct_answer를 요구하지 않는다
 * (최초 문제 조회 응답에는 correct_answer가 포함되지 않는다).
 * 서버 판정 로직은 base44/shared/dictationJudge.ts 의 단일 원본을 사용한다.
 */

/** 문제당 최대 음성 재생 횟수 (초급·중급·고급 공통 2회) */
export const DICTATION_MAX_PLAYS = 2;

/**
 * 백엔드 문제 응답을 표준 받아쓰기 문제 모델로 정규화.
 * - prompt 필수 (음성 재생용 한국어 문장, 화면에는 렌더하지 않음)
 * - correct_answer는 선택 (초기 응답에는 없고 서버 판정 결과로만 채워짐)
 * - 선택지(options)를 사용하지 않는다 (텍스트 직접 입력형).
 * 유효하지 않은 문제는 null 반환.
 */
export function normalizeDictationQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const prompt = String(raw.prompt ?? "").trim();
  if (!prompt) return null;
  return {
    question_code: String(raw.question_code ?? raw.questionCode ?? ""),
    revision: Number(raw.revision) || 0,
    game_type: "listening_dictation",
    source_batch_code: String(raw.source_batch_code ?? raw.sourceBatchCode ?? ""),
    prompt,
    // 초기 응답에는 비어 있음 — 서버 판정(judgeDictationAnswer) 결과로만 채워진다.
    correct_answer: String(raw.correct_answer ?? raw.correctAnswer ?? "").trim(),
    meaning: String(raw.meaning ?? ""),
    hint: String(raw.hint ?? ""),
    pronunciation: String(raw.pronunciation ?? ""),
    pronunciation_symbol: String(raw.pronunciation_symbol ?? raw.pronunciationSymbol ?? ""),
  };
}