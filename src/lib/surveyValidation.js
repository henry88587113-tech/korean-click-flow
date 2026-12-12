/**
 * 설문 검증·매핑 — 프론트엔드 사본.
 *
 * ⚠️ 단일 소스가 아님: 서버 진본은 base44/shared/surveyValidation.ts이며,
 * 두 파일은 반드시 같은 로직/버전을 유지해야 한다(프론트-백엔드 불일치 방지).
 * 이 사본은 자동 테스트(src/test/surveyStabilization.test.jsx)가
 * "프론트 isFieldFilled ↔ 백엔드 검증 규칙 일치"를 같은 fixture로 검증하는 데 사용된다.
 *
 * 스키마 버전 정책(survey_schema_version / client_schema_version):
 * - 1(legacy): V2 마케팅/투자자 검증 문항이 없는 구버전 프론트 번들.
 *   V2 필수 문항 누락을 missing_field로 처리하지 않는다(구버전 화면 보호).
 * - 2(current): V2 문항 포함 전체 필수 검증.
 */

export const SURVEY_CLIENT_SCHEMA_VERSION = 2;
export const SURVEY_LEGACY_SCHEMA_VERSION = 1;

export const SURVEY_FIELD_TYPES = {
  country: "string",
  age_group: "string",
  korean_level: "string",
  learning_purposes: "array",
  difficulty_points: "array",
  usage_reason: "array",
  learning_help_score: "score",
  fun_score: "score",
  overall_satisfaction: "score",
  continue_willingness: "string",
  miss_if_gone: "score",
  nps_score: "score",
  favorite_feature: "array",
  improvement_feature: "array",
  paid_willingness: "string",
  preferred_price: "string",
  acquisition_channel: "string",
  promo_consent: "bool",
  battlelingo_willingness: "string",
  improvement_self: "string",
  improvement_areas: "array",
  game_continue_help: "score",
  continue_usage_score: "score",
  favorite_feature_v2: "string",
  paid_feature_willingness: "array",
  competition_interest: "score",
  free_competition_attendance: "string",
  prize_competition_interest: "score",
  free_review: "text",
  improvement_feedback: "text",
  one_line_review: "text",
  learning_purpose_other: "text",
  difficulty_other: "text",
  usage_reason_other: "text",
  acquisition_channel_other: "text",
};

export const SURVEY_SCORE_RANGES = {
  learning_help_score: [1, 5],
  fun_score: [1, 5],
  overall_satisfaction: [1, 5],
  miss_if_gone: [1, 5],
  nps_score: [0, 10],
  game_continue_help: [1, 5],
  continue_usage_score: [1, 5],
  competition_interest: [1, 5],
  prize_competition_interest: [1, 5],
};

export const SURVEY_LEGACY_REQUIRED_FIELDS = [
  "country", "age_group", "korean_level", "learning_purposes",
  "difficulty_points",
  "usage_reason", "learning_help_score", "fun_score", "overall_satisfaction",
  "continue_willingness", "miss_if_gone", "nps_score",
  "paid_willingness", "preferred_price", "acquisition_channel",
  "battlelingo_willingness",
];

export const SURVEY_V2_REQUIRED_FIELDS = [
  "improvement_self",
  "improvement_areas",
  "game_continue_help",
  "continue_usage_score",
  "favorite_feature_v2",
  "paid_feature_willingness",
  "competition_interest",
  "free_competition_attendance",
  "prize_competition_interest",
];

export function normalizeSchemaVersion(raw) {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : SURVEY_LEGACY_SCHEMA_VERSION;
}

// 타입별 '채워짐' 판정 — if (!value) 방식의 오답(false/0 누락 취급)을 방지한다.
export function isAnswerFilled(type, v) {
  if (type === "bool") return typeof v === "boolean" || v === "true" || v === "false";
  if (type === "score") return Number.isFinite(Number(v));
  if (type === "array") return Array.isArray(v) && v.length > 0;
  if (v === undefined || v === null) return false;
  return String(v).trim().length > 0;
}

export function validateSurveyAnswers(answers, clientSchemaVersion) {
  const version = normalizeSchemaVersion(clientSchemaVersion);
  const a = answers && typeof answers === "object" ? answers : {};
  const required =
    version >= SURVEY_CLIENT_SCHEMA_VERSION
      ? [...SURVEY_LEGACY_REQUIRED_FIELDS, ...SURVEY_V2_REQUIRED_FIELDS]
      : SURVEY_LEGACY_REQUIRED_FIELDS;

  for (const k of required) {
    const type = SURVEY_FIELD_TYPES[k] || "string";
    if (!isAnswerFilled(type, a[k])) {
      return { ok: false, error: "missing_field", field: k };
    }
  }
  for (const [k, range] of Object.entries(SURVEY_SCORE_RANGES)) {
    const raw = a[k];
    if (raw === undefined || raw === null || raw === "") continue;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < range[0] || n > range[1]) {
      return { ok: false, error: "invalid_score", field: k };
    }
  }
  return { ok: true };
}

const str = (v) => (v === undefined || v === null ? "" : String(v));
const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

export function mapSurveyAnswersToPayload(answers, opts) {
  const a = answers && typeof answers === "object" ? answers : {};
  const payload = {
    owner_user_id: opts.ownerUserId,
    survey_id: opts.surveyId,
    status: opts.status,
    started_at: opts.startedAt,
    country: str(a.country),
    country_code: str(a.country_code),
    age_group: str(a.age_group),
    korean_level: str(a.korean_level),
    learning_purposes: arr(a.learning_purposes),
    learning_purpose_other: str(a.learning_purpose_other),
    difficulty_points: arr(a.difficulty_points),
    difficulty_other: str(a.difficulty_other),
    game_play_count_at_survey: opts.gameCount,
    usage_reason: arr(a.usage_reason),
    usage_reason_other: str(a.usage_reason_other),
    learning_help_score: num(a.learning_help_score),
    fun_score: num(a.fun_score),
    overall_satisfaction: num(a.overall_satisfaction),
    continue_willingness: str(a.continue_willingness),
    miss_if_gone: num(a.miss_if_gone),
    nps_score: num(a.nps_score),
    favorite_feature: arr(a.favorite_feature),
    improvement_feature: arr(a.improvement_feature),
    paid_willingness: str(a.paid_willingness),
    preferred_price: str(a.preferred_price),
    acquisition_channel: str(a.acquisition_channel),
    acquisition_channel_other: str(a.acquisition_channel_other),
    free_review: str(a.free_review).slice(0, 5000),
    promo_consent: a.promo_consent === true || a.promo_consent === "true",
    battlelingo_willingness: str(a.battlelingo_willingness),
    improvement_self: str(a.improvement_self),
    improvement_areas: arr(a.improvement_areas),
    game_continue_help: num(a.game_continue_help),
    continue_usage_score: num(a.continue_usage_score),
    favorite_feature_v2: str(a.favorite_feature_v2),
    paid_feature_willingness: arr(a.paid_feature_willingness),
    competition_interest: num(a.competition_interest),
    free_competition_attendance: str(a.free_competition_attendance),
    prize_competition_interest: num(a.prize_competition_interest),
    improvement_feedback: str(a.improvement_feedback).slice(0, 5000),
    one_line_review: str(a.one_line_review).slice(0, 1000),
  };
  if (opts.status === "completed") {
    payload.completed_at = opts.now;
    payload.completed_date = opts.now.slice(0, 10);
    payload.game_play_count = "";
  }
  return payload;
}

export function restoreDraftValuesFromRecord(record) {
  const r = record && typeof record === "object" ? record : {};
  const values = {};
  if (r.country_code || r.country) {
    values.country = String(r.country_code || "");
    values.__country_label = String(r.country || "");
  }
  const stringKeys = [
    "age_group", "korean_level", "continue_willingness", "paid_willingness",
    "preferred_price", "acquisition_channel", "battlelingo_willingness",
    "improvement_self", "favorite_feature_v2", "free_competition_attendance",
    "learning_purpose_other", "difficulty_other", "usage_reason_other",
    "acquisition_channel_other", "free_review", "improvement_feedback", "one_line_review",
  ];
  const arrayKeys = [
    "learning_purposes", "difficulty_points", "usage_reason", "favorite_feature",
    "improvement_feature", "improvement_areas", "paid_feature_willingness",
  ];
  const numberKeys = [
    "learning_help_score", "fun_score", "overall_satisfaction", "miss_if_gone",
    "nps_score", "game_continue_help", "continue_usage_score", "competition_interest",
    "prize_competition_interest",
  ];
  for (const k of stringKeys) {
    const v = r[k];
    if (v !== undefined && v !== null && String(v) !== "") values[k] = v;
  }
  for (const k of arrayKeys) {
    const v = r[k];
    if (Array.isArray(v) && v.length > 0) values[k] = v;
  }
  for (const k of numberKeys) {
    const v = r[k];
    if (v !== undefined && v !== null && v !== "" && Number.isFinite(Number(v))) values[k] = Number(v);
  }
  if (typeof r.promo_consent === "boolean") values.promo_consent = r.promo_consent;
  return values;
}