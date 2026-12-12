import { describe, it, expect, vi } from "vitest";

// SurveyField는 CountrySearchSelect/base44Client를 import하므로 순수 로직 검증을 위해 목 처리
vi.mock("@/api/base44Client", () => ({
  base44: { analytics: { track: vi.fn() }, functions: { invoke: vi.fn() } },
}));
vi.mock("@/components/survey/CountrySearchSelect", () => ({ default: () => null }));

import {
  validateSurveyAnswers,
  normalizeSchemaVersion,
  restoreDraftValuesFromRecord,
  mapSurveyAnswersToPayload,
  SURVEY_CLIENT_SCHEMA_VERSION,
  SURVEY_V2_REQUIRED_FIELDS,
} from "@/lib/surveyValidation";
import { isFieldFilled } from "@/components/survey/SurveyField";
import { SURVEY_STEPS, SURVEY_CLIENT_SCHEMA_VERSION as FRONTEND_VERSION } from "@/lib/surveyConfig";

// V2(최신) 전체 유효 답변 — promo_consent=false, nps_score=0, optional 빈값 포함.
// 프론트 isFieldFilled와 백엔드 검증(서버 진본과 동일 로직의 src/lib 미러)을
// 같은 fixture로 검증해 규칙 불일치를 잡아낸다.
const validV2Answers = {
  country: "나이지리아",
  country_code: "NG",
  age_group: "18~24세",
  korean_level: "초급",
  learning_purposes: ["취미"],
  difficulty_points: ["어휘"],
  usage_reason: ["재미있게 배워서"],
  learning_help_score: 4,
  fun_score: 5,
  overall_satisfaction: 4,
  continue_willingness: "적극 의향 있음",
  miss_if_gone: 5,
  nps_score: 0, // 0점도 정상 답변
  favorite_feature: [],
  improvement_feature: [],
  paid_willingness: "잘 모르겠음",
  preferred_price: "$3",
  acquisition_channel: "친구 추천",
  promo_consent: false, // false도 정상 답변
  battlelingo_willingness: "참여하고 싶다",
  improvement_self: "향상되었다",
  improvement_areas: ["듣기"],
  game_continue_help: 4,
  continue_usage_score: 5,
  favorite_feature_v2: "타이핑 게임",
  paid_feature_willingness: ["더 많은 한국어 게임"],
  competition_interest: 3,
  free_competition_attendance: "반드시 참가",
  prize_competition_interest: 4,
  free_review: "", // optional 빈값
  improvement_feedback: "",
  one_line_review: "",
};

// 프론트 SURVEY_STEPS 기준 '필수 문항 전체 충족' 검증 —
// SurveyPage 제출 전 검증과 동일한 방식(isFieldFilled)으로 동작한다.
function allStepsFilled(values) {
  return SURVEY_STEPS.every((s) => s.fields.every((f) => isFieldFilled(f, values)));
}

describe("설문 스키마 버전 호환", () => {
  it("프론트 전송 버전과 검증 모듈 버전이 일치한다", () => {
    expect(FRONTEND_VERSION).toBe(SURVEY_CLIENT_SCHEMA_VERSION);
    expect(FRONTEND_VERSION).toBe(2);
  });

  it("미전송(구버전 번들)은 legacy(1)로 해석한다", () => {
    expect(normalizeSchemaVersion(undefined)).toBe(1);
    expect(normalizeSchemaVersion(null)).toBe(1);
    expect(normalizeSchemaVersion("2")).toBe(2);
    expect(normalizeSchemaVersion(2)).toBe(2);
  });

  it("구버전(legacy) 제출은 V2 문항이 없어도 missing_field로 실패하지 않는다", () => {
    const legacyAnswers = { ...validV2Answers };
    for (const k of SURVEY_V2_REQUIRED_FIELDS) delete legacyAnswers[k];
    expect(validateSurveyAnswers(legacyAnswers, 1).ok).toBe(true);
  });

  it("최신(v2) 제출에서 V2 필수 문항 누락은 정확한 필드와 함께 실패한다", () => {
    const bad = { ...validV2Answers, improvement_self: "" };
    const r = validateSurveyAnswers(bad, 2);
    expect(r.ok).toBe(false);
    expect(r.error).toBe("missing_field");
    expect(r.field).toBe("improvement_self");
  });
});

describe("타입별 required 검증 (false/0/optional 빈값 오분류 방지)", () => {
  it("정상 V2 답변 전체가 백엔드 규칙과 프론트 규칙 모두 통과한다", () => {
    expect(validateSurveyAnswers(validV2Answers, 2).ok).toBe(true);
    expect(allStepsFilled(validV2Answers)).toBe(true);
  });

  it("promo_consent=false는 누락이 아니다", () => {
    expect(validateSurveyAnswers({ ...validV2Answers, promo_consent: false }, 2).ok).toBe(true);
  });

  it("nps_score=0은 정상 답변이다", () => {
    expect(validateSurveyAnswers({ ...validV2Answers, nps_score: 0 }, 2).ok).toBe(true);
  });

  it("optional 자유 텍스트 빈값은 정상이다", () => {
    expect(validateSurveyAnswers({ ...validV2Answers, free_review: "" }, 2).ok).toBe(true);
  });

  it("필수 문항 누락 시 필드명과 함께 missing_field를 반환한다", () => {
    const bad = { ...validV2Answers, country: "" };
    const r = validateSurveyAnswers(bad, 2);
    expect(r.ok).toBe(false);
    expect(r.error).toBe("missing_field");
    expect(r.field).toBe("country");
  });

  it("필수 다중선택 빈 배열은 누락으로 처리한다", () => {
    const bad = { ...validV2Answers, learning_purposes: [] };
    const r = validateSurveyAnswers(bad, 2);
    expect(r.ok).toBe(false);
    expect(r.field).toBe("learning_purposes");
  });

  it("범위 밖 점수는 invalid_score로 처리한다", () => {
    const bad = { ...validV2Answers, fun_score: 9 };
    const r = validateSurveyAnswers(bad, 2);
    expect(r.ok).toBe(false);
    expect(r.error).toBe("invalid_score");
    expect(r.field).toBe("fun_score");
  });
});

describe("임시저장 복원(restoreDraftValuesFromRecord)", () => {
  it("레코드의 답변을 프론트 values로 복원한다 — country 라벨/코드, 배열, 숫자, bool", () => {
    const record = {
      country: "나이지리아",
      country_code: "NG",
      age_group: "18~24세",
      learning_purposes: ["취미", "K-POP"],
      learning_help_score: 4,
      nps_score: 0,
      promo_consent: false,
      free_review: "",
    };
    const values = restoreDraftValuesFromRecord(record);
    expect(values.country).toBe("NG");
    expect(values.__country_label).toBe("나이지리아");
    expect(values.age_group).toBe("18~24세");
    expect(values.learning_purposes).toEqual(["취미", "K-POP"]);
    expect(values.learning_help_score).toBe(4);
    expect(values.nps_score).toBe(0);
    expect(values.promo_consent).toBe(false);
    expect(values.free_review).toBeUndefined(); // 빈 텍스트는 복원하지 않는다
  });

  it("null 레코드는 빈 values를 반환한다", () => {
    expect(Object.keys(restoreDraftValuesFromRecord(null)).length).toBe(0);
  });

  it("복원된 값은 빈 문자열 country를 유지하지 않는다(미선택 상태로 복원)", () => {
    const values = restoreDraftValuesFromRecord({ country: "", country_code: "" });
    expect(values.country).toBeUndefined();
    expect(values.__country_label).toBeUndefined();
  });
});

describe("제출 payload 매핑(mapSurveyAnswersToPayload)", () => {
  const now = "2026-09-08T13:00:00.000Z";

  it("completed payload는 status/completed_at/completed_date를 포함한다", () => {
    const payload = mapSurveyAnswersToPayload(validV2Answers, {
      ownerUserId: "u1", surveyId: "s1", status: "completed", startedAt: now, now, gameCount: 6,
    });
    expect(payload.status).toBe("completed");
    expect(payload.completed_at).toBe(now);
    expect(payload.completed_date).toBe("2026-09-08");
    expect(payload.game_play_count_at_survey).toBe(6);
    expect(payload.country).toBe("나이지리아");
    expect(payload.country_code).toBe("NG");
    expect(payload.nps_score).toBe(0);
    expect(payload.promo_consent).toBe(false);
  });

  it("in_progress payload는 completed 필드를 포함하지 않는다", () => {
    const payload = mapSurveyAnswersToPayload(validV2Answers, {
      ownerUserId: "u1", surveyId: "s1", status: "in_progress", startedAt: now, now, gameCount: 0,
    });
    expect(payload.status).toBe("in_progress");
    expect(payload.completed_at).toBeUndefined();
    expect(payload.completed_date).toBeUndefined();
  });

  it("legacy 제출에서 V2 숫자 문항이 없으면 null로 저장된다(과거 응답 분모 제외 정책)", () => {
    const legacy = { ...validV2Answers };
    delete legacy.competition_interest;
    const payload = mapSurveyAnswersToPayload(legacy, {
      ownerUserId: "u1", surveyId: "s1", status: "completed", startedAt: now, now, gameCount: 5,
    });
    expect(payload.competition_interest).toBeNull();
  });
});

describe("프론트 isFieldFilled — 타입별 필수 충족 판정", () => {
  it("bool false는 정상 답변이다(promo_consent=false)", () => {
    const f = { key: "promo_consent", type: "bool", required: true };
    expect(isFieldFilled(f, { promo_consent: false })).toBe(true);
    expect(isFieldFilled(f, { promo_consent: true })).toBe(true);
    expect(isFieldFilled(f, {})).toBe(false);
  });

  it("scale 0점은 정상 답변이다(nps_score)", () => {
    const f = { key: "nps_score", type: "scale", scale: { min: 0, max: 10 }, required: true };
    expect(isFieldFilled(f, { nps_score: 0 })).toBe(true);
    expect(isFieldFilled(f, {})).toBe(false);
  });

  it("multi 빈 배열은 미응답이다", () => {
    const f = { key: "learning_purposes", type: "multi", required: true };
    expect(isFieldFilled(f, { learning_purposes: [] })).toBe(false);
    expect(isFieldFilled(f, { learning_purposes: ["취미"] })).toBe(true);
  });

  it("optional 필드는 빈값이어도 통과한다", () => {
    const f = { key: "free_review", type: "text", required: false };
    expect(isFieldFilled(f, { free_review: "" })).toBe(true);
  });

  it("필수 single 빈 문자열은 미응답이다", () => {
    const f = { key: "age_group", type: "single", required: true };
    expect(isFieldFilled(f, { age_group: "" })).toBe(false);
    expect(isFieldFilled(f, { age_group: "18~24세" })).toBe(true);
  });

  it("필수 country 미선택은 미응답이다", () => {
    const f = { key: "country", type: "country", required: true };
    expect(isFieldFilled(f, { country: "" })).toBe(false);
    expect(isFieldFilled(f, { country: "NG" })).toBe(true);
  });
});