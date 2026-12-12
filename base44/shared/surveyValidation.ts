/**
 * 설문(말문클릭 사용자 경험 조사) 검증·매핑 공용 모듈.
 * - getSurveyState / submitSurveyResponse 백엔드가 공유한다.
 * - 프론트 필수 검증(SurveyField.isFieldFilled)과 타입 규칙이 일치해야 한다.
 * - 기존 completed 응답은 임시저장 복원(restore)을 위한 읽기 외에는 다루지 않는다.
 *
 * 스키마 버전 정책(survey_schema_version / client_schema_version):
 * - 1(legacy): V2 마케팅/투자자 검증 문항(improvement_self 등)이 존재하지 않는 구버전 프론트 번들.
 *   V2 필수 문항 누락을 missing_field로 처리하지 않는다(구버전 화면 보호 — 정상 사용자 제출 실패 방지).
 * - 2(current): V2 문항을 포함한 전체 필수 검증. 최신 프론트가 이 값을 전송한다.
 */

export const SURVEY_CLIENT_SCHEMA_VERSION = 2;
export const SURVEY_LEGACY_SCHEMA_VERSION = 1;

// 필수 문항 필드별 타입 — '채워짐' 여부를 타입별로 판정한다.
// bool: true/false 모두 유효한 답변 (promo_consent=false도 정상 답변)
// score: 유한 숫자이며 지정 범위 내 (nps_score 0점도 유효)
// array: 1개 이상 선택
// string: 공백 제거 후 1자 이상
// text: optional 자유 텍스트(빈 값 허용)
export const SURVEY_FIELD_TYPES: Record<string, string> = {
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

export const SURVEY_SCORE_RANGES: Record<string, [number, number]> = {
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

// legacy(구버전 번들) 시점의 필수 문항 — V2 미포함
export const SURVEY_LEGACY_REQUIRED_FIELDS = [
  "country", "age_group", "korean_level", "learning_purposes",
  "difficulty_points",
  "usage_reason", "learning_help_score", "fun_score", "overall_satisfaction",
  "continue_willingness", "miss_if_gone", "nps_score",
  "paid_willingness", "preferred_price", "acquisition_channel",
  "battlelingo_willingness",
];

// V2(마케팅/투자자 검증)에서 추가된 필수 문항.
// client_schema_version < 2 제출에서는 이 문항 누락을 missing_field로 처리하지 않는다.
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

// client_schema_version 미지정(구버전 번들) → legacy(1)로 해석
export function normalizeSchemaVersion(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : SURVEY_LEGACY_SCHEMA_VERSION;
}

// 타입별 '채워짐' 판정 — if (!value) 방식의 오답(false/0 누락 취급)을 방지한다.
export function isAnswerFilled(type: string, v: unknown): boolean {
  if (type === "bool") return typeof v === "boolean" || v === "true" || v === "false";
  if (type === "score") return Number.isFinite(Number(v));
  if (type === "array") return Array.isArray(v) && v.length > 0;
  if (v === undefined || v === null) return false;
  return String(v).trim().length > 0;
}

export type SurveyValidationResult =
  | { ok: true }
  | { ok: false; error: "missing_field" | "invalid_score"; field: string };

/**
 * 필수 문항 검증(타입별 + 스키마 버전 하위 호환).
 * - false / 0 / optional 빈값은 정상 답변으로 취급한다.
 * - legacy 버전 제출은 V2 필수 문항을 요구하지 않는다.
 */
export function validateSurveyAnswers(answers: unknown, clientSchemaVersion: unknown): SurveyValidationResult {
  const version = normalizeSchemaVersion(clientSchemaVersion);
  const a = (answers && typeof answers === "object" ? answers : {}) as Record<string, unknown>;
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
    if (raw === undefined || raw === null || raw === "") continue; // 미응답(legacy)은 분모 제외 — 범위 검증 대상 아님
    const n = Number(raw);
    if (!Number.isFinite(n) || n < range[0] || n > range[1]) {
      return { ok: false, error: "invalid_score", field: k };
    }
  }
  return { ok: true };
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const arr = (v: unknown) => (Array.isArray(v) ? v : []);
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : null);

/**
 * 검증 통과한 answers를 SurveyResponse 저장 payload로 매핑.
 * status: "completed"(제출) | "in_progress"(임시저장).
 * legacy 제출에서 V2 문항이 없으면 null로 저장(기존 정책: 과거 응답 분모 제외).
 */
export function mapSurveyAnswersToPayload(
  answers: unknown,
  opts: {
    ownerUserId: string;
    surveyId: string;
    status: "completed" | "in_progress";
    startedAt: string;
    now: string;
    gameCount: number;
  }
): Record<string, unknown> {
  const a = (answers && typeof answers === "object" ? answers : {}) as Record<string, unknown>;
  const payload: Record<string, unknown> = {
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

/**
 * in_progress 임시저장 레코드 → 프론트 values 객체 복원.
 * 새로고침/재방문 시 기존 답변을 그대로 되살린다. 개인정보 추가 수집 없음.
 */
export function restoreDraftValuesFromRecord(record: unknown): Record<string, unknown> {
  const r = (record && typeof record === "object" ? record : {}) as Record<string, unknown>;
  const values: Record<string, unknown> = {};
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

/**
 * 제출/임시저장 실패 추적용 단계 로그 — 개인정보·설문 답변 내용은 절대 남기지 않는다.
 * stage: auth | survey_lookup | eligibility | validation | response_create | response_update | verification
 */
export function logSurveyStage(stage: string, data: Record<string, unknown>): void {
  try {
    console.log(
      JSON.stringify({
        survey_log: true,
        stage,
        request_id: data.request_id || null,
        user_id: data.user_id || null,
        survey_id: data.survey_id || null,
        client_schema_version: data.client_schema_version ?? null,
        action: data.action || null,
        error_code: data.error_code ?? null,
        field: data.field || null,
        game_count: data.game_count ?? null,
        min: data.min ?? null,
        via: data.via || null,
      })
    );
  } catch {
    // 로깅 실패가 응답 흐름을 방해하지 않는다
  }
}