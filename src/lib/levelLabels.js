/**
 * 난이도 표시용 공통 매핑 (단일 소스).
 *
 * 내부 데이터 값은 기존 구조(beginner/intermediate/advanced)를 그대로 유지하되,
 * 사용자 화면에 출력하는 난이도 문구는 반드시 이 모듈의 상수/함수를 통해
 * 초급자·중급자·고급자 3가지로 통일한다.
 *
 * 매핑 규칙:
 *   beginner / 초급 / 초급자 / 초보자 → 초급자
 *   intermediate / 중급 / 중급자        → 중급자
 *   advanced / 고급 / 고급자            → 고급자
 *   알 수 없는 값 → 기본값 초급자 (개발 환경에서 console.warn)
 */
export const LEVEL_LABELS = {
  beginner: "초급자",
  intermediate: "중급자",
  advanced: "고급자",
};

const LEVEL_NORMALIZE = {
  beginner: "beginner",
  intermediate: "intermediate",
  advanced: "advanced",
  초급: "beginner",
  초급자: "beginner",
  초보자: "beginner",
  중급: "intermediate",
  중급자: "intermediate",
  고급: "advanced",
  고급자: "advanced",
};

export function normalizeLevelCode(level) {
  if (level == null) return "";
  const raw = String(level).trim();
  if (!raw) return "";
  if (LEVEL_NORMALIZE[raw]) return LEVEL_NORMALIZE[raw];
  const key = raw.toLowerCase();
  return LEVEL_NORMALIZE[key] || "";
}

export function getLevelLabel(level) {
  const code = normalizeLevelCode(level);
  const label = LEVEL_LABELS[code];
  if (!label) {
    if (typeof console !== "undefined") {
      console.warn(`[levelLabels] 알 수 없는 난이도 값: ${level} (기본값: 초급자)`);
    }
    return "초급자";
  }
  return label;
}