/**
 * 티키타카(tikitaka) 게임 클라이언트 공용 순수 함수.
 *
 * 보안: 정답 판정은 클라이언트에서 수행하지 않고 Backend 판정 함수(judgeTikitakaAnswer)를 사용한다.
 * 이 모듈은 선택지 섞기·문제 정규화만 담당하며, correct_answer를 요구하지 않는다
 * (최초 문제 조회 응답에는 correct_answer가 포함되지 않는다).
 * 서버 판정 로직은 base44/shared/tikitakaJudge.ts 의 단일 원본을 사용한다.
 *
 * 티키타카는 한국어 전용 게임이다.
 */

/**
 * 선택지 배열을 무작위로 섞는다(Fisher–Yates).
 * 원본은 변경하지 않고 새 배열을 반환한다.
 */
export function shuffleOptions(options) {
  const result = Array.isArray(options) ? [...options] : [];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * 선택지 형태 검사 — 정확히 4개 + 중복 없음.
 * correct_answer 유무는 검사하지 않는다 (초기 응답에 포함되지 않음).
 */
export function isOptionsShapeValid(options) {
  if (!Array.isArray(options) || options.length !== 4) return false;
  const keys = new Set();
  for (const o of options) {
    const k = String(o ?? "").replace(/\s+/g, "");
    if (!k || keys.has(k)) return false;
    keys.add(k);
  }
  return true;
}

/**
 * 백엔드 문제 응답을 표준 티키타카 문제 모델로 정규화.
 * - prompt 필수 (가: 질문 / 나: ___ 형식으로 백엔드에서 조합되어 전달됨)
 * - options 4개 + 중복 없음 필수
 * - correct_answer는 선택 (초기 응답에는 없고 서버 판정 결과로만 채워짐)
 * 유효하지 않은 문제는 null 반환.
 */
export function normalizeTikitakaQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const prompt = String(raw.prompt ?? "").trim();
  const options = Array.isArray(raw.options)
    ? raw.options.map((o) => String(o ?? "")).filter((o) => o.length > 0)
    : [];
  if (!prompt) return null;
  if (!isOptionsShapeValid(options)) return null;
  const correctAnswer = String(raw.correct_answer ?? raw.correctAnswer ?? "").trim();
  return {
    question_code: String(raw.question_code ?? raw.questionCode ?? ""),
    revision: Number(raw.revision) || 0,
    game_type: "tikitaka",
    source_batch_code: String(raw.source_batch_code ?? raw.sourceBatchCode ?? ""),
    prompt,
    options,
    // 초기 응답에는 비어 있음 — 서버 판정(judgeTikitakaAnswer) 결과로만 채워진다.
    correct_answer: correctAnswer,
    meaning: String(raw.meaning ?? ""),
    hint: String(raw.hint ?? ""),
    example: String(raw.example ?? ""),
    example_translation: String(raw.example_translation ?? raw.exampleTranslation ?? ""),
    pronunciation: String(raw.pronunciation ?? ""),
    pronunciation_symbol: String(raw.pronunciation_symbol ?? raw.pronunciationSymbol ?? ""),
  };
}