/**
 * 말문클릭 '나의 한국어 레벨테스트' — 사전 학습 경험 확인(자기평가 4문항) 단일 원본
 * ── 원칙
 *   · 문항/선택지/라벨은 이 파일 한 곳에서만 정의한다(화면과 서버 검증이 같은 값을 쓴다).
 *   · 이 값은 '응시 전 자기평가'이며 시험 점수·자동 채점·레벨 판정에는 절대 사용하지 않는다.
 *   · 저장 위치는 새 엔티티가 아니라 기존 UserProfile(사용자 정보) 필드다.
 *   · 한글 자음·모음을 알고(yes) 기초 문장 읽기가 가능(yes)한 경우에만 레벨테스트 진행 대상이다.
 */

export type PreAnswerKey = "hangul" | "reading" | "vocabulary" | "study";

export type PreAnswerOption = { value: string; label: string };

export type PreAssessmentQuestion = {
  key: PreAnswerKey;
  /** 요약 표시용 짧은 항목명 */
  short: string;
  title: string;
  options: PreAnswerOption[];
};

export const PRE_ASSESSMENT_QUESTIONS: PreAssessmentQuestion[] = [
  {
    key: "hangul",
    short: "한글 자음·모음",
    title: "한국어 알파벳(한글 자음·모음)을 알고 있습니까?",
    options: [
      { value: "yes", label: "네, 알고 있습니다" },
      { value: "partial", label: "조금 알고 있습니다" },
      { value: "no", label: "전혀 모릅니다" },
    ],
  },
  {
    key: "reading",
    short: "단어·문장 읽기",
    title: "간단한 한국어 단어와 문장을 읽을 수 있습니까?",
    options: [
      { value: "yes", label: "네, 읽을 수 있습니다" },
      { value: "word_only", label: "단어는 읽지만 문장은 어렵습니다" },
      { value: "no", label: "아직 읽을 수 없습니다" },
    ],
  },
  {
    key: "vocabulary",
    short: "단어 어휘량",
    title: "한국어 단어를 얼마나 알고 있습니까?",
    options: [
      { value: "under_10", label: "10개 미만" },
      { value: "10_50", label: "10~50개" },
      { value: "51_200", label: "51~200개" },
      { value: "over_200", label: "200개 이상" },
      { value: "unknown", label: "잘 모르겠습니다" },
    ],
  },
  {
    key: "study",
    short: "학습 기간",
    title: "한국어를 얼마나 공부했습니까?",
    options: [
      { value: "none", label: "공부한 적 없습니다" },
      { value: "under_1m", label: "1개월 미만" },
      { value: "1_6m", label: "1~6개월" },
      { value: "6_12m", label: "6개월~1년" },
      { value: "over_1y", label: "1년 이상" },
    ],
  },
];

export const PRE_ANSWER_KEYS: PreAnswerKey[] = PRE_ASSESSMENT_QUESTIONS.map((q) => q.key);

export type PreAnswers = {
  hangul: string;
  reading: string;
  vocabulary: string;
  study: string;
  answeredAt?: string | null;
};

export type PreAnswerChange = {
  key: PreAnswerKey;
  short: string;
  from: string;
  to: string;
};

export type PreAssessment = {
  answered: boolean;
  latest: PreAnswers | null;
  first: PreAnswers | null;
  answeredAt: string | null;
  firstAnsweredAt: string | null;
  changed: boolean;
  changes: PreAnswerChange[];
  /** 레벨테스트 진행 대상 여부(한글 인지 + 문장 읽기 가능) */
  eligible: boolean;
};

export function emptyPreAnswers(): PreAnswers {
  return { hangul: "", reading: "", vocabulary: "", study: "" };
}

export function findPreQuestion(key: PreAnswerKey): PreAssessmentQuestion | null {
  return PRE_ASSESSMENT_QUESTIONS.find((q) => q.key === key) || null;
}

export function preAnswerLabel(key: PreAnswerKey, value?: string | null): string {
  if (!value) return "-";
  const question = findPreQuestion(key);
  return question?.options.find((o) => o.value === value)?.label || String(value);
}

function allowedValues(key: PreAnswerKey): string[] {
  return findPreQuestion(key)?.options.map((o) => o.value) || [];
}

export function isPreAnswersComplete(answers?: Partial<PreAnswers> | null): boolean {
  if (!answers) return false;
  return PRE_ANSWER_KEYS.every((key) => allowedValues(key).includes(String((answers as any)[key] || "")));
}

/** 레벨테스트 진행 가능 여부: 한글 자음·모음을 알고, 기초 문장 읽기가 가능한 경우만 */
export function isLevelTestEligible(answers?: Partial<PreAnswers> | null): boolean {
  return answers?.hangul === "yes" && answers?.reading === "yes";
}

/** 한글 기초 학습을 먼저 권해야 하는 응답인지: 한글을 전혀 모름 또는 읽을 수 없음 */
export function needsHangulGuide(answers?: Partial<PreAnswers> | null): boolean {
  return answers?.hangul === "no" || answers?.reading === "no";
}

export function parsePreAnswersJson(json?: string | null): PreAnswers | null {
  if (!json || typeof json !== "string") return null;
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return null;
    const answers: PreAnswers = {
      hangul: String(parsed.hangul || ""),
      reading: String(parsed.reading || ""),
      vocabulary: String(parsed.vocabulary || ""),
      study: String(parsed.study || ""),
      answeredAt: parsed.answeredAt ? String(parsed.answeredAt) : null,
    };
    return isPreAnswersComplete(answers) ? answers : null;
  } catch {
    return null;
  }
}

/** 서버 검증 — 정의된 선택지 값만 허용한다. */
export function validatePreAnswers(
  input: any
): { ok: true; answers: PreAnswers } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "invalid_answers" };
  const answers: PreAnswers = {
    hangul: String(input.hangul || ""),
    reading: String(input.reading || ""),
    vocabulary: String(input.vocabulary || ""),
    study: String(input.study || ""),
  };
  for (const key of PRE_ANSWER_KEYS) {
    if (!allowedValues(key).includes(answers[key])) return { ok: false, error: `invalid_${key}` };
  }
  return { ok: true, answers };
}

function buildChanges(first: PreAnswers | null, latest: PreAnswers | null): PreAnswerChange[] {
  if (!first || !latest) return [];
  const changes: PreAnswerChange[] = [];
  for (const key of PRE_ANSWER_KEYS) {
    if (first[key] === latest[key]) continue;
    changes.push({
      key,
      short: findPreQuestion(key)?.short || key,
      from: preAnswerLabel(key, first[key]),
      to: preAnswerLabel(key, latest[key]),
    });
  }
  return changes;
}

export function buildPreAssessment({
  latestJson,
  firstJson,
  answeredAt,
}: {
  latestJson?: string | null;
  firstJson?: string | null;
  answeredAt?: string | null;
}): PreAssessment {
  const latest = parsePreAnswersJson(latestJson);
  const first = parsePreAnswersJson(firstJson);
  const changes = buildChanges(first, latest);
  return {
    answered: !!latest,
    latest,
    first,
    answeredAt: latest?.answeredAt || answeredAt || null,
    firstAnsweredAt: first?.answeredAt || null,
    changed: changes.length > 0,
    changes,
    eligible: latest ? isLevelTestEligible(latest) : false,
  };
}

/** 안내 팝업 제목·문구(요구 문구 그대로) */
export const PRE_ASSESSMENT_NOTICE_TITLE = "한글 기초 학습을 먼저 추천합니다";

export const PRE_ASSESSMENT_NOTICE = [
  "말문클릭은 한국어 말하기 훈련을 중심으로 게임과 교재를 제공하는 학습 플랫폼입니다.",
  "레벨테스트는 기본적인 한글 읽기가 가능한 학습자를 대상으로 합니다.",
  "아직 한글을 모르거나 읽기 어렵다면 먼저 한글 자음·모음과 기초 읽기를 공부한 후 레벨테스트에 참여하시는 것을 권장합니다.",
];