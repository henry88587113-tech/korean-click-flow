/**
 * 이미지 장면 문장 입력(image_word_typing intermediate/advanced) 클라이언트 공용 순수 함수.
 *
 * - 기존 beginner imageWordTypingUtils.js 동작에 영향 없음.
 * - 판정 권위는 Backend(judgeImageSceneAnswer)에 있으며, 클라이언트는 표시/입력 보조만 수행.
 * - runtime AI 호출 없음. deterministic 기반.
 */
import {
  normalizeKoreanText,
  normalizeForCompare,
  normalizePunctuation,
  judgeSceneSentence,
  judgeSceneExpression,
  extractConceptSlots,
  computeDetailScore,
  isSameMeaningGroup,
} from "../../base44/shared/imageSceneJudge";

export {
  normalizeKoreanText,
  normalizeForCompare,
  normalizePunctuation,
  judgeSceneSentence,
  judgeSceneExpression,
  extractConceptSlots,
  computeDetailScore,
  isSameMeaningGroup,
};

/**
 * Backend 문제 응답을 표준 장면 문장 문제 모델로 정규화.
 * 유효하지 않은 문제는 null 반환.
 *
 * intermediate/advanced public_payload는 image_url, time_limit, required_count, display_instruction만 포함
 * (accepted_patterns는 secret_answer_payload_json에 비공개).
 */
export function normalizeImageSceneQuestion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const imageUrl = String(raw.image_url ?? raw.imageUrl ?? "").trim();
  const timeLimit = Number(raw.time_limit ?? raw.timeLimit ?? 60) || 60;
  const requiredCount = Number(raw.required_count ?? raw.requiredCount ?? 3) || 3;
  const displayInstruction = String(raw.display_instruction ?? raw.displayInstruction ?? "").trim();
  const questionCode = String(raw.question_code ?? raw.questionCode ?? "");
  const sourceBatchCode = String(raw.source_batch_code ?? raw.sourceBatchCode ?? "");
  if (!imageUrl) return null;
  return {
    question_code: questionCode,
    revision: Number(raw.revision) || 0,
    game_type: "image_word_typing",
    source_batch_code: sourceBatchCode,
    image_url: imageUrl,
    time_limit: timeLimit,
    required_count: requiredCount,
    display_instruction: displayInstruction,
  };
}