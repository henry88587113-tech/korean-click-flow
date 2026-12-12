/**
 * 설문 응답 통계/다운로드 변환(클라이언트 전용).
 * 응답 배열 → 집계 통계 + Excel/CSV용 행 데이터.
 * 백엔드는 raw responses만 반환하고 모든 변환은 여기서 수행.
 */
import { countryLabelByCode, PRICE_OPTIONS, WILLINGNESS_OPTIONS, KOREAN_LEVELS, AGE_GROUPS, gamePlayCountBucket, IMPROVEMENT_SELF_POSITIVE, FREE_COMPETITION_POSITIVE } from "@/lib/surveyConfig";

const POSITIVE_WILLINGNESS = ["적극 의향 있음", "약간 의향 있음"];
const BATTLELINGO_POSITIVE = ["꼭 참여하고 싶다", "참여하고 싶다"];

function battlelingoYesRatio(values) {
  const total = values.length;
  const yes = values.filter((v) => BATTLELINGO_POSITIVE.includes(v)).length;
  return pct(yes, total);
}

// V2: 단일선택 긍정률 — 분모는 응답이 있는(valid) 응답자만 (과거 응답 null 제외)
function choicePositiveRatio(values, positiveSet) {
  const valid = values.filter((v) => v != null && v !== "" && !(Array.isArray(v) && v.length === 0));
  const pos = valid.filter((v) => positiveSet.includes(v)).length;
  return pct(pos, valid.length);
}

// V2: 5-scale 긍정률 — 긍정 = 4~5, 분모는 유효 점수만
function scalePositiveRatio(scores) {
  const valid = scores.filter((n) => Number.isFinite(Number(n))).map(Number);
  const pos = valid.filter((n) => n >= 4).length;
  return pct(pos, valid.length);
}

// V2: 복수선택 분포 — 분모는 해당 항목에 응답한(배열 비어있지 않은) 응답자 수
function multiOptionBreakdown(responses, key) {
  const map = new Map();
  let respondents = 0;
  for (const r of responses) {
    const arr = Array.isArray(r[key]) ? r[key] : [];
    if (arr.length === 0) continue;
    respondents++;
    for (const v of arr) map.set(v, (map.get(v) || 0) + 1);
  }
  return [...map.entries()]
    .map(([value, count]) => ({ value, count, ratio: pct(count, respondents) }))
    .sort((a, b) => b.count - a.count);
}

// V2: 단일선택 분포 — 분모는 해당 항목에 응답한(비어있지 않은) 응답자 수
function singleOptionBreakdown(responses, key) {
  const map = new Map();
  let respondents = 0;
  for (const r of responses) {
    const v = r[key];
    if (v == null || v === "") continue;
    respondents++;
    map.set(v, (map.get(v) || 0) + 1);
  }
  return [...map.entries()]
    .map(([value, count]) => ({ value, count, ratio: pct(count, respondents) }))
    .sort((a, b) => b.count - a.count);
}

function avg(nums) {
  const valid = nums.filter((n) => Number.isFinite(n));
  if (!valid.length) return null;
  return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 100) / 100;
}

function pct(n, total) {
  if (!total) return 0;
  return Math.round((n / total) * 1000) / 10;
}

function yesRatio(values) {
  const total = values.length;
  const yes = values.filter((v) => POSITIVE_WILLINGNESS.includes(v)).length;
  return pct(yes, total);
}

/** NPS: promoters(9-10) - detractors(0-6), passives 7-8 */
function computeNps(scores) {
  const valid = scores.filter((n) => Number.isFinite(n));
  if (!valid.length) return null;
  const promoters = valid.filter((n) => n >= 9).length;
  const detractors = valid.filter((n) => n <= 6).length;
  return Math.round(((promoters - detractors) / valid.length) * 100);
}

/** 전체 요약 통계 */
export function computeSurveySummary(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  const total = completed.length;
  return {
    total,
    avgSatisfaction: avg(completed.map((r) => r.overall_satisfaction)),
    avgLearningHelp: avg(completed.map((r) => r.learning_help_score)),
    avgFun: avg(completed.map((r) => r.fun_score)),
    continuePositiveRatio: yesRatio(completed.map((r) => r.continue_willingness)),
    avgNpsScore: avg(completed.map((r) => r.nps_score)),
    nps: computeNps(completed.map((r) => r.nps_score)),
    paidPositiveRatio: yesRatio(completed.map((r) => r.paid_willingness)),
    battlelingoPositiveRatio: battlelingoYesRatio(completed.map((r) => r.battlelingo_willingness)),
    // V2 KPI (분모 = 해당 항목 응답자만, 과거 응답 null 제외)
    improvementPositiveRatio: choicePositiveRatio(completed.map((r) => r.improvement_self), IMPROVEMENT_SELF_POSITIVE),
    gameContinueHelpPositiveRatio: scalePositiveRatio(completed.map((r) => r.game_continue_help)),
    continueUsagePositiveRatio: scalePositiveRatio(completed.map((r) => r.continue_usage_score)),
    battlelingoV2PositiveRatio: choicePositiveRatio(completed.map((r) => r.free_competition_attendance), FREE_COMPETITION_POSITIVE),
    avgCompetitionInterest: avg(completed.map((r) => r.competition_interest)),
    avgPrizeCompetitionInterest: avg(completed.map((r) => r.prize_competition_interest)),
  };
}

function groupBreakdown(responses, key) {
  const map = new Map();
  for (const r of responses) {
    const v = r[key] || "(응답 없음)";
    map.set(v, (map.get(v) || 0) + 1);
  }
  return [...map.entries()].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count);
}

/** 국가별 분석 */
export function computeCountryBreakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  const total = completed.length;
  const byCountry = new Map();
  for (const r of completed) {
    const code = r.country_code || r.country || "OTHER";
    const label = r.country || countryLabelByCode(code) || "기타";
    if (!byCountry.has(code)) byCountry.set(code, { code, label, rows: [] });
    byCountry.get(code).rows.push(r);
  }
  return [...byCountry.values()].map((g) => {
    const satisf = avg(g.rows.map((r) => r.overall_satisfaction));
    const continueRatio = yesRatio(g.rows.map((r) => r.continue_willingness));
    const paidRatio = yesRatio(g.rows.map((r) => r.paid_willingness));
    const battleRatio = battlelingoYesRatio(g.rows.map((r) => r.battlelingo_willingness));
    const priceCount = new Map();
    for (const r of g.rows) {
      const p = r.preferred_price || "(응답 없음)";
      priceCount.set(p, (priceCount.get(p) || 0) + 1);
    }
    let preferred = null, max = 0;
    for (const [p, c] of priceCount) { if (c > max) { max = c; preferred = p; } }
    return {
      code: g.code,
      label: g.label,
      count: g.rows.length,
      ratio: pct(g.rows.length, total),
      avgSatisfaction: satisf,
      continueRatio,
      paidRatio,
      preferredPrice: preferred,
      battlelingoRatio: battleRatio,
      improvementRatio: choicePositiveRatio(g.rows.map((r) => r.improvement_self), IMPROVEMENT_SELF_POSITIVE),
      battlelingoV2Ratio: choicePositiveRatio(g.rows.map((r) => r.free_competition_attendance), FREE_COMPETITION_POSITIVE),
    };
  }).sort((a, b) => b.count - a.count);
}

/** 연령별 분석 */
export function computeAgeBreakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  const byAge = new Map();
  for (const r of completed) {
    const a = r.age_group || "(응답 없음)";
    if (!byAge.has(a)) byAge.set(a, []);
    byAge.get(a).push(r);
  }
  return AGE_GROUPS.concat(["(응답 없음)"]).map((age) => {
    const rows = byAge.get(age) || [];
    return {
      age,
      count: rows.length,
      satisfaction: avg(rows.map((r) => r.overall_satisfaction)),
      nps: avg(rows.map((r) => r.nps_score)),
      paidRatio: yesRatio(rows.map((r) => r.paid_willingness)),
      battlelingoRatio: battlelingoYesRatio(rows.map((r) => r.battlelingo_willingness)),
    };
  }).filter((x) => x.count > 0);
}

/** 한국어 수준별 분석 */
export function computeLevelBreakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  const byLevel = new Map();
  for (const r of completed) {
    const l = r.korean_level || "(응답 없음)";
    if (!byLevel.has(l)) byLevel.set(l, []);
    byLevel.get(l).push(r);
  }
  return KOREAN_LEVELS.concat(["(응답 없음)"]).map((level) => {
    const rows = byLevel.get(level) || [];
    return {
      level,
      count: rows.length,
      satisfaction: avg(rows.map((r) => r.overall_satisfaction)),
      learningHelp: avg(rows.map((r) => r.learning_help_score)),
      nps: avg(rows.map((r) => r.nps_score)),
      paidRatio: yesRatio(rows.map((r) => r.paid_willingness)),
      battlelingoRatio: battlelingoYesRatio(rows.map((r) => r.battlelingo_willingness)),
      improvementRatio: choicePositiveRatio(rows.map((r) => r.improvement_self), IMPROVEMENT_SELF_POSITIVE),
      continueUsageRatio: scalePositiveRatio(rows.map((r) => r.continue_usage_score)),
    };
  }).filter((x) => x.count > 0);
}

/** 가격 분석(국가별) */
export function computePriceBreakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  const byCountry = new Map();
  for (const r of completed) {
    const code = r.country_code || r.country || "OTHER";
    const label = r.country || countryLabelByCode(code) || "기타";
    if (!byCountry.has(code)) byCountry.set(code, { code, label, rows: [] });
    byCountry.get(code).rows.push(r);
  }
  return [...byCountry.values()].map((g) => {
    const total = g.rows.length;
    const cnt = (price) => g.rows.filter((r) => r.preferred_price === price).length;
    return {
      code: g.code,
      label: g.label,
      count: total,
      price3: pct(cnt("$3"), total),
      price5: pct(cnt("$5"), total),
      price7: pct(cnt("$7"), total),
      price9: pct(cnt("$9"), total),
      price9plus: pct(cnt("$9 이상"), total),
      freeOnly: pct(cnt("무료만 이용"), total),
    };
  }).sort((a, b) => b.count - a.count);
}

/** 전체 가격 선호 분포(도넛용). 분모 = preferred_price에 응답한 사람만 */
export function computePriceOverallBreakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  const order = ["$3", "$5", "$7", "$9", "$9 이상", "무료만 이용"];
  const cnt = (price) => completed.filter((r) => r.preferred_price === price).length;
  const total = order.reduce((s, p) => s + cnt(p), 0);
  return order
    .map((p) => ({ value: p, count: cnt(p), ratio: pct(cnt(p), total) }))
    .filter((x) => x.count > 0);
}

/** 자유 후기 목록(홍보 동의 여부 포함) */
export function computeReviewList(responses) {
  return responses
    .filter((r) => r.status === "completed" && r.free_review && r.free_review.trim())
    .map((r) => ({
      country: r.country || countryLabelByCode(r.country_code) || "",
      age_group: r.age_group || "",
      korean_level: r.korean_level || "",
      free_review: r.free_review,
      promo_consent: !!r.promo_consent,
      completed_date: r.completed_date || "",
    }));
}

/** 홍보 활용 동의 후기만 */
export function computePromoReviews(responses) {
  return computeReviewList(responses).filter((r) => r.promo_consent);
}

// === V2 분포 분석 (분모 = 해당 항목 응답자만, 과거 응답 null 제외) ===

/** 향상 영역별 응답 비율 (복수선택) */
export function computeImprovementAreasBreakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  return multiOptionBreakdown(completed, "improvement_areas");
}

/** V2 선호 기능별 응답 비율 (단일선택) */
export function computeFavoriteFeatureV2Breakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  return singleOptionBreakdown(completed, "favorite_feature_v2");
}

/** 유료 희망 기능별 응답 비율 (복수선택) */
export function computePaidFeatureWillingnessBreakdown(responses) {
  const completed = responses.filter((r) => r.status === "completed");
  return multiOptionBreakdown(completed, "paid_feature_willingness");
}

// === Excel/CSV 행 변환 ===
const joinArr = (a) => (Array.isArray(a) ? a.join(", ") : a || "");

export function responseToRow(r, index) {
  return {
    "응답번호": index + 1,
    "사용자 ID": r.owner_user_id || "",
    "설문 ID": r.survey_id || "",
    "거주 국가": r.country || "",
    "연령대": r.age_group || "",
    "한국어 수준": r.korean_level || "",
    "한국어 학습 목적": joinArr(r.learning_purposes) + (r.learning_purpose_other ? (r.learning_purposes?.length ? `, 기타(${r.learning_purpose_other})` : `기타(${r.learning_purpose_other})`) : ""),
    "게임 이용 횟수": r.game_play_count_at_survey ?? r.game_play_count ?? "",
    "게임 이용 횟수(구간)": r.game_play_count_at_survey != null ? gamePlayCountBucket(r.game_play_count_at_survey) : (r.game_play_count || ""),
    "한국어 공부의 어려운 점": joinArr(r.difficulty_points) + (r.difficulty_other ? ` 기타(${r.difficulty_other})` : ""),
    "말문클릭 이용 이유": joinArr(r.usage_reason) + (r.usage_reason_other ? ` 기타(${r.usage_reason_other})` : ""),
    "학습 도움 점수": r.learning_help_score ?? "",
    "재미 점수": r.fun_score ?? "",
    "전체 만족도": r.overall_satisfaction ?? "",
    "지속 이용 의향": r.continue_willingness || "",
    "서비스가 없어질 경우 아쉬움": r.miss_if_gone ?? "",
    "추천 점수 0~10": r.nps_score ?? "",
    "가장 마음에 드는 기능": joinArr(r.favorite_feature),
    "개선 희망 기능": joinArr(r.improvement_feature),
    "유료 이용 의향": r.paid_willingness || "",
    "선호 월 이용료": r.preferred_price || "",
    "유입 경로": r.acquisition_channel + (r.acquisition_channel_other ? ` 기타(${r.acquisition_channel_other})` : ""),
    "자유 후기": r.free_review || "",
    "후기 홍보 활용 동의 여부": r.promo_consent ? "YES" : "NO",
    "배틀링고 참여 의향": r.battlelingo_willingness || "",
    "설문 시작 시간": r.started_at || "",
    "설문 완료 시간": r.completed_at || "",
    "설문 완료 날짜": r.completed_date || "",
  };
}

export const FULL_EXPORT_COLUMNS = [
  "응답번호", "사용자 ID", "설문 ID", "거주 국가", "연령대", "한국어 수준",
  "한국어 학습 목적", "게임 이용 횟수", "게임 이용 횟수(구간)", "한국어 공부의 어려운 점", "말문클릭 이용 이유",
  "학습 도움 점수", "재미 점수", "전체 만족도", "지속 이용 의향", "서비스가 없어질 경우 아쉬움",
  "추천 점수 0~10", "가장 마음에 드는 기능", "개선 희망 기능", "유료 이용 의향",
  "선호 월 이용료", "유입 경로", "자유 후기", "후기 홍보 활용 동의 여부",
  "배틀링고 참여 의향", "설문 시작 시간", "설문 완료 시간", "설문 완료 날짜",
];