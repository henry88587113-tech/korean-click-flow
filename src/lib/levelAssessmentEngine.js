/**
 * 적응형 레벨테스트 자동 배치 판정 엔진
 * - classifyAssessmentStage: 단계 판정 (difficult / suitable / excellent)
 * - getNextAssessmentStep: 판정 결과에 따른 다음 단계 이동
 */

import {
  PROBE_LEVEL_CODES,
  LEVEL_DETAIL_MAP,
  isValidProbeLevel,
} from "@/lib/levelAssessmentConfig";

// ──────────────────────────────────────────────
// 1. 단계 판정
// ──────────────────────────────────────────────

/**
 * 정답 수와 응답 시간을 기준으로 단계 판정.
 *
 * 규칙:
 * - 0~2 정답 → difficult
 * - 3 정답 → suitable
 * - 4 정답 → 평균 응답시간 ≤ 목표시간: excellent, 초과 또는 시간 없음: suitable
 * - 5 정답 → excellent
 *
 * 정확도가 주 기준, 속도는 4개 정답 경계에서만 보조 기준.
 * 2개 이하를 매우 빠르게 맞혀도 difficult.
 * 5개를 모두 맞혔다면 조금 느려도 excellent.
 *
 * @param {object} params
 * @param {string} params.probeLevelCode
 * @param {number} params.correctCount
 * @param {number} params.totalQuestions
 * @param {number[]} params.responseTimes
 * @param {number} params.targetResponseSeconds
 * @returns {object} 판정 결과
 */
export function classifyAssessmentStage({
  probeLevelCode,
  correctCount,
  totalQuestions,
  responseTimes = [],
  targetResponseSeconds,
}) {
  // probeLevelCode 검증
  if (!probeLevelCode || !isValidProbeLevel(probeLevelCode)) {
    return {
      valid: false,
      errorCode: "INVALID_PROBE_LEVEL",
      errorMessage: `지원하지 않는 탐색 단계 코드입니다: ${probeLevelCode}`,
    };
  }

  // correctCount 검증
  if (typeof correctCount !== "number" || !Number.isFinite(correctCount) || correctCount < 0) {
    return {
      valid: false,
      errorCode: "INVALID_CORRECT_COUNT",
      errorMessage: "정답 수가 유효하지 않습니다.",
    };
  }

  // totalQuestions 검증
  if (
    typeof totalQuestions !== "number" ||
    !Number.isFinite(totalQuestions) ||
    totalQuestions <= 0 ||
    correctCount > totalQuestions
  ) {
    return {
      valid: false,
      errorCode: "INVALID_TOTAL_QUESTIONS",
      errorMessage: "전체 문제 수가 유효하지 않습니다.",
    };
  }

  // targetResponseSeconds 검증 (선택이지만 제공 시 양수여야 함)
  if (
    targetResponseSeconds != null &&
    (typeof targetResponseSeconds !== "number" ||
      !Number.isFinite(targetResponseSeconds) ||
      targetResponseSeconds <= 0)
  ) {
    return {
      valid: false,
      errorCode: "INVALID_TARGET_RESPONSE",
      errorMessage: "목표 응답 시간이 유효하지 않습니다.",
    };
  }

  // responseTimes 검증
  const validTimes = Array.isArray(responseTimes)
    ? responseTimes.filter(
        (t) => typeof t === "number" && Number.isFinite(t) && t > 0
      )
    : [];

  const accuracyPercent = Math.round((correctCount / totalQuestions) * 100);
  const averageResponseSeconds =
    validTimes.length > 0
      ? Math.round(
          (validTimes.reduce((sum, t) => sum + t, 0) / validTimes.length) * 10
        ) / 10
      : 0;

  let stageResult;
  let reasonCode;

  if (correctCount <= 2) {
    stageResult = "difficult";
    reasonCode = "TOO_FEW_CORRECT";
  } else if (correctCount === 3) {
    stageResult = "suitable";
    reasonCode = "THREE_CORRECT";
  } else if (correctCount === 4) {
    // 보조 기준: 속도
    const hasTarget =
      typeof targetResponseSeconds === "number" && targetResponseSeconds > 0;
    const hasValidTimes = validTimes.length > 0;

    if (hasTarget && hasValidTimes && averageResponseSeconds <= targetResponseSeconds) {
      stageResult = "excellent";
      reasonCode = "FOUR_CORRECT_WITHIN_TARGET";
    } else {
      stageResult = "suitable";
      reasonCode = "FOUR_CORRECT_OVER_TARGET";
    }
  } else {
    // correctCount === totalQuestions (5)
    stageResult = "excellent";
    reasonCode = "ALL_CORRECT";
  }

  return {
    valid: true,
    stageResult,
    correctCount,
    totalQuestions,
    accuracyPercent,
    averageResponseSeconds,
    reasonCode,
  };
}

// ──────────────────────────────────────────────
// 2. 적응형 이동 규칙
// ──────────────────────────────────────────────

// 이동 규칙 테이블: probeLevelCode → stageResult → { action, nextProbeLevelCode?, finalLevelCode? }
const TRANSITION_RULES = {
  beginner_2: {
    difficult: { action: "continue", nextProbeLevelCode: "beginner_1" },
    suitable: { action: "complete", finalLevelCode: "beginner_2" },
    excellent: { action: "continue", nextProbeLevelCode: "intermediate_1" },
  },
  beginner_1: {
    difficult: { action: "complete", finalLevelCode: "beginner_1" },
    suitable: { action: "complete", finalLevelCode: "beginner_2" },
    excellent: { action: "complete", finalLevelCode: "beginner_2" },
  },
  intermediate_1: {
    difficult: { action: "complete", finalLevelCode: "beginner_3" },
    suitable: { action: "complete", finalLevelCode: "intermediate_1" },
    excellent: { action: "continue", nextProbeLevelCode: "intermediate_2" },
  },
  intermediate_2: {
    difficult: { action: "complete", finalLevelCode: "intermediate_1" },
    suitable: { action: "complete", finalLevelCode: "intermediate_2" },
    excellent: { action: "continue", nextProbeLevelCode: "advanced_1" },
  },
  advanced_1: {
    difficult: { action: "complete", finalLevelCode: "intermediate_3" },
    suitable: { action: "complete", finalLevelCode: "advanced_1" },
    excellent: { action: "continue", nextProbeLevelCode: "advanced_2" },
  },
  advanced_2: {
    difficult: { action: "complete", finalLevelCode: "advanced_1" },
    suitable: { action: "complete", finalLevelCode: "advanced_2" },
    excellent: { action: "complete", finalLevelCode: "advanced_3" },
  },
};

/**
 * 판정 결과에 따라 다음 단계를 결정.
 *
 * @param {object} params
 * @param {string} params.probeLevelCode
 * @param {string} params.stageResult - "difficult" | "suitable" | "excellent"
 * @returns {object} 다음 단계 정보
 */
export function getNextAssessmentStep({ probeLevelCode, stageResult }) {
  if (!probeLevelCode || !isValidProbeLevel(probeLevelCode)) {
    return {
      valid: false,
      errorCode: "INVALID_PROBE_LEVEL",
      errorMessage: `지원하지 않는 탐색 단계 코드입니다: ${probeLevelCode}`,
    };
  }

  if (!["difficult", "suitable", "excellent"].includes(stageResult)) {
    return {
      valid: false,
      errorCode: "INVALID_STAGE_RESULT",
      errorMessage: `지원하지 않는 판정 결과입니다: ${stageResult}`,
    };
  }

  const rule = TRANSITION_RULES[probeLevelCode]?.[stageResult];
  if (!rule) {
    return {
      valid: false,
      errorCode: "NO_TRANSITION_RULE",
      errorMessage: "이동 규칙을 찾을 수 없습니다.",
    };
  }

  if (rule.action === "continue") {
    return {
      valid: true,
      action: "continue",
      nextProbeLevelCode: rule.nextProbeLevelCode,
      finalLevelCode: null,
    };
  }

  // complete
  const finalLevelCode = rule.finalLevelCode;
  const detail = LEVEL_DETAIL_MAP[finalLevelCode];

  return {
    valid: true,
    action: "complete",
    nextProbeLevelCode: null,
    finalLevelCode,
    finalLevelGroup: detail ? detail.group : null,
    finalSublevel: detail ? detail.sublevel : 0,
  };
}

// ──────────────────────────────────────────────
// 3. 최대 탐색 단계 수 (무한 루프 방지)
// ──────────────────────────────────────────────

export const MAX_PROBE_STEPS = 5;