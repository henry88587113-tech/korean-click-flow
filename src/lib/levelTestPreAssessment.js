// 레벨테스트 사전 학습 경험 확인 — 화면용 정의.
// 서버 진본은 base44/shared/levelTestPreAssessment.ts 이며(서버 검증·저장),
// 화면은 아래 값을 같은 규칙으로 사용한다. 값(선택지 코드)이 바뀌면 두 파일을 함께 맞춘다.
// 이 값은 '응시 전 자기평가'이며 시험 점수·채점·레벨 판정에는 사용하지 않는다.

export const PRE_ASSESSMENT_QUESTIONS = [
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

export const PRE_ANSWER_KEYS = PRE_ASSESSMENT_QUESTIONS.map((q) => q.key);

export const PRE_ASSESSMENT_NOTICE_TITLE = "한글 기초 학습을 먼저 추천합니다";

export const PRE_ASSESSMENT_NOTICE = [
  "말문클릭은 한국어 말하기 훈련을 중심으로 게임과 교재를 제공하는 학습 플랫폼입니다.",
  "레벨테스트는 기본적인 한글 읽기가 가능한 학습자를 대상으로 합니다.",
  "아직 한글을 모르거나 읽기 어렵다면 먼저 한글 자음·모음과 기초 읽기를 공부한 후 레벨테스트에 참여하시는 것을 권장합니다.",
];

export const EMPTY_PRE_ANSWERS = { hangul: "", reading: "", vocabulary: "", study: "" };

export function findPreQuestion(key) {
  return PRE_ASSESSMENT_QUESTIONS.find((q) => q.key === key) || null;
}

export function preAnswerLabel(key, value) {
  if (!value) return "-";
  const question = findPreQuestion(key);
  return question?.options.find((o) => o.value === value)?.label || String(value);
}

function allowedValues(key) {
  return findPreQuestion(key)?.options.map((o) => o.value) || [];
}

export function isPreAnswersComplete(answers) {
  if (!answers) return false;
  return PRE_ANSWER_KEYS.every((key) => allowedValues(key).includes(String(answers[key] || "")));
}

/** 레벨테스트 진행 가능 여부: 한글 자음·모음을 알고, 기초 문장 읽기가 가능한 경우만 */
export function isLevelTestEligible(answers) {
  return answers?.hangul === "yes" && answers?.reading === "yes";
}

/** 한글 기초 학습을 먼저 권해야 하는 응답인지: 한글을 전혀 모름 또는 읽을 수 없음 */
export function needsHangulGuide(answers) {
  return answers?.hangul === "no" || answers?.reading === "no";
}

export function parsePreAnswersJson(json) {
  if (!json || typeof json !== "string") return null;
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return null;
    const answers = {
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

function buildChanges(first, latest) {
  if (!first || !latest) return [];
  const changes = [];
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

export function buildPreAssessment({ latestJson, firstJson, answeredAt } = {}) {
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

/** UserProfile 레코드 → 사전 확인 상태 */
export function preAssessmentFromProfile(profile) {
  return buildPreAssessment({
    latestJson: profile?.level_test_pre_answers_json,
    firstJson: profile?.level_test_pre_first_json,
    answeredAt: profile?.level_test_pre_answered_at,
  });
}