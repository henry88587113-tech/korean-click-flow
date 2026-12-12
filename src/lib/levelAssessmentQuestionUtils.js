/**
 * 레벨테스트 문제 데이터 공통 규격과 검증 유틸리티.
 * 나중에 CSV 또는 Entity에서 문제를 불러올 때 이 구조를 받을 수 있게 함.
 */

import {
  PROBE_LEVEL_CODES,
  ASSESSMENT_GAME_TYPES,
} from "@/lib/levelAssessmentConfig";

// 문제 객체 기본 구조 (새 객체 생성용)
export function createEmptyQuestion() {
  return {
    question_id: "",
    assessment_version: 1,
    probe_level_code: "",
    game_type: "",
    skill_domain: "",
    prompt: "",
    correct_answer: "",
    accepted_answers: [],
    options: [],
    sentence_parts: [],
    audio_url: "",
    image_urls: [],
    pronunciation: "",
    pronunciation_symbol: "",
    target_response_seconds: 10,
    explanation: "",
    is_active: true,
  };
}

/**
 * 문제 객체를 검증하고 정규화된 새 객체를 반환.
 * 원본을 변경하지 않음.
 *
 * @param {object} question
 * @returns {{ valid: boolean, normalizedQuestion?: object, errors?: array }}
 */
export function validateAssessmentQuestion(question) {
  const errors = [];

  if (!question || typeof question !== "object" || Array.isArray(question)) {
    return {
      valid: false,
      errors: [
        {
          field: "_root",
          code: "INVALID_OBJECT",
          message: "문제 객체가 필요합니다.",
        },
      ],
    };
  }

  // question_id
  if (!question.question_id || typeof question.question_id !== "string" || !question.question_id.trim()) {
    errors.push({ field: "question_id", code: "REQUIRED", message: "문제 ID가 필요합니다." });
  }

  // assessment_version
  if (
    typeof question.assessment_version !== "number" ||
    !Number.isFinite(question.assessment_version) ||
    question.assessment_version <= 0
  ) {
    errors.push({ field: "assessment_version", code: "INVALID", message: "평가 버전은 유효한 양수여야 합니다." });
  }

  // probe_level_code
  if (!PROBE_LEVEL_CODES.includes(question.probe_level_code)) {
    errors.push({ field: "probe_level_code", code: "INVALID", message: "6개 기준 단계 중 하나여야 합니다." });
  }

  // game_type
  if (!ASSESSMENT_GAME_TYPES.includes(question.game_type)) {
    errors.push({ field: "game_type", code: "INVALID", message: "5개 문제 유형 중 하나여야 합니다." });
  }

  // prompt
  if (!question.prompt || typeof question.prompt !== "string" || !question.prompt.trim()) {
    errors.push({ field: "prompt", code: "REQUIRED", message: "문제가 필요합니다." });
  }

  // correct_answer
  if (!question.correct_answer || typeof question.correct_answer !== "string" || !question.correct_answer.trim()) {
    errors.push({ field: "correct_answer", code: "REQUIRED", message: "정답이 필요합니다." });
  }

  // target_response_seconds
  if (
    typeof question.target_response_seconds !== "number" ||
    !Number.isFinite(question.target_response_seconds) ||
    question.target_response_seconds <= 0
  ) {
    errors.push({ field: "target_response_seconds", code: "INVALID", message: "목표 응답 시간은 양수여야 합니다." });
  }

  // is_active
  if (typeof question.is_active !== "boolean") {
    errors.push({ field: "is_active", code: "INVALID", message: "활성 여부는 boolean이어야 합니다." });
  }

  // 유형별 검증
  const gameType = question.game_type;

  if (gameType === "image_click") {
    if (!Array.isArray(question.image_urls) || question.image_urls.length === 0) {
      errors.push({ field: "image_urls", code: "REQUIRED", message: "이미지 선택 문제는 이미지가 필요합니다." });
    }
    if (!Array.isArray(question.options) || question.options.length === 0) {
      errors.push({ field: "options", code: "REQUIRED", message: "이미지 선택 문제는 보기가 필요합니다." });
    }
  }

  if (gameType === "sentence_order") {
    if (!Array.isArray(question.sentence_parts) || question.sentence_parts.length < 2) {
      errors.push({ field: "sentence_parts", code: "REQUIRED", message: "문장 배열 문제는 2개 이상의 조각이 필요합니다." });
    }
  }

  if (gameType === "listening") {
    if (!question.audio_url || typeof question.audio_url !== "string" || !question.audio_url.trim()) {
      errors.push({ field: "audio_url", code: "REQUIRED", message: "듣기 문제는 음성 URL이 필요합니다." });
    }
  }

  if (gameType === "typing" || gameType === "fill_blank") {
    if (!question.correct_answer || !String(question.correct_answer).trim()) {
      // 이미 위에서 검증했지만 유형별로도 명시
      errors.push({ field: "correct_answer", code: "REQUIRED", message: `${gameType} 문제는 정답이 필요합니다.` });
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  // 정규화된 새 객체 (원본 변경 X)
  const normalizedQuestion = {
    question_id: String(question.question_id).trim(),
    assessment_version: Number(question.assessment_version),
    probe_level_code: question.probe_level_code,
    game_type: question.game_type,
    skill_domain: question.skill_domain ? String(question.skill_domain).trim() : "",
    prompt: String(question.prompt).trim(),
    correct_answer: String(question.correct_answer).trim(),
    accepted_answers: Array.isArray(question.accepted_answers)
      ? question.accepted_answers.filter((a) => typeof a === "string" && a.trim())
      : [],
    options: Array.isArray(question.options)
      ? question.options.filter((o) => typeof o === "string" && o.trim())
      : [],
    sentence_parts: Array.isArray(question.sentence_parts)
      ? question.sentence_parts.filter((p) => typeof p === "string" && p.trim())
      : [],
    audio_url: question.audio_url ? String(question.audio_url).trim() : "",
    image_urls: Array.isArray(question.image_urls)
      ? question.image_urls.filter((u) => typeof u === "string" && u.trim())
      : [],
    pronunciation: question.pronunciation ? String(question.pronunciation).trim() : "",
    pronunciation_symbol: question.pronunciation_symbol ? String(question.pronunciation_symbol).trim() : "",
    target_response_seconds: Number(question.target_response_seconds),
    explanation: question.explanation ? String(question.explanation).trim() : "",
    is_active: Boolean(question.is_active),
  };

  return { valid: true, normalizedQuestion };
}