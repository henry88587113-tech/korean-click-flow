/**
 * 설문 결과 Excel/CSV 다운로드(클라이언트, SheetJS xlsx 사용).
 */
import { loadXLSX } from "@/lib/lazyCdn";

let XLSX = null;
async function ensureXlsx() {
  if (!XLSX) XLSX = await loadXLSX();
  return XLSX;
}
import {
  responseToRow,
  FULL_EXPORT_COLUMNS,
  computeSurveySummary,
  computeCountryBreakdown,
  computeAgeBreakdown,
  computeLevelBreakdown,
  computePriceBreakdown,
  computePromoReviews,
  computeReviewList,
  computeImprovementAreasBreakdown,
  computeFavoriteFeatureV2Breakdown,
  computePaidFeatureWillingnessBreakdown,
} from "@/lib/surveyStats";

function saveWorkbook(wb, filename) {
  XLSX.writeFile(wb, filename);
}

function sheetFromRows(rows) {
  return XLSX.utils.json_to_sheet(rows);
}

/** 전체 응답 Excel — 응답자 1행 */
export async function downloadFullExcel(responses, surveyTitle = "설문") {
  await ensureXlsx();
  const rows = responses.map((r, i) => responseToRow(r, i));
  // 컬럼 순서 보정
  const ordered = rows.map((r) => {
    const o = {};
    for (const c of FULL_EXPORT_COLUMNS) o[c] = r[c] ?? "";
    return o;
  });
  const ws = sheetFromRows(ordered);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "전체 응답");
  saveWorkbook(wb, `말문클릭_설문_${safeName(surveyTitle)}_전체응답.xlsx`);
}

/** 전체 응답 CSV */
export async function downloadFullCsv(responses, surveyTitle = "설문") {
  await ensureXlsx();
  const rows = responses.map((r, i) => responseToRow(r, i));
  const ordered = rows.map((r) => {
    const o = {};
    for (const c of FULL_EXPORT_COLUMNS) o[c] = r[c] ?? "";
    return o;
  });
  const ws = sheetFromRows(ordered);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
  triggerBlob(blob, `말문클릭_설문_${safeName(surveyTitle)}_전체응답.csv`);
}

/** 통계 요약 Excel — 6시트 */
export async function downloadSummaryExcel(responses, surveyTitle = "설문") {
  await ensureXlsx();
  const wb = XLSX.utils.book_new();

  // Sheet 1: 전체 요약
  const s = computeSurveySummary(responses);
  const summaryRows = [
    { 항목: "총 응답자", 값: s.total },
    { 항목: "평균 만족도", 값: s.avgSatisfaction ?? "—" },
    { 항목: "학습 도움 평균", 값: s.avgLearningHelp ?? "—" },
    { 항목: "재미 평균", 값: s.avgFun ?? "—" },
    { 항목: "지속 이용 긍정 비율(%)", 값: s.continuePositiveRatio },
    { 항목: "평균 추천점수", 값: s.avgNpsScore ?? "—" },
    { 항목: "NPS", 값: s.nps ?? "—" },
    { 항목: "유료 이용 긍정 비율(%)", 값: s.paidPositiveRatio },
    { 항목: "배틀링고 참여 긍정 비율(%)", 값: s.battlelingoPositiveRatio },
    { 항목: "한국어 향상 긍정률(%)", 값: s.improvementPositiveRatio },
    { 항목: "게임형 학습 도움 긍정률(%)", 값: s.gameContinueHelpPositiveRatio },
    { 항목: "지속 사용 긍정률(%)", 값: s.continueUsagePositiveRatio },
    { 항목: "평균 추천 점수(0~10)", 값: s.avgNpsScore ?? "—" },
    { 항목: "유료 사용 긍정률(%)", 값: s.paidPositiveRatio },
    { 항목: "배틀링고 V2 참여 긍정률(%)", 값: s.battlelingoV2PositiveRatio },
    { 항목: "대회 겨루기 흥미 평균(1-5)", 값: s.avgCompetitionInterest ?? "—" },
    { 항목: "상금 대회 의향 평균(1-5)", 값: s.avgPrizeCompetitionInterest ?? "—" },
  ];
  XLSX.utils.book_append_sheet(wb, sheetFromRows(summaryRows), "전체 요약");

  // Sheet 2: 국가별 분석
  const countryRows = computeCountryBreakdown(responses).map((c) => ({
    국가: c.label, "참여자 수": c.count, "참여 비율(%)": c.ratio,
    "평균 만족도": c.avgSatisfaction ?? "—", "지속 이용 의향(%)": c.continueRatio,
    "유료 이용 의향(%)": c.paidRatio, "가장 선호 가격": c.preferredPrice ?? "—",
    "배틀링고 참가 의향(%)": c.battlelingoRatio,
    "한국어 향상 긍정률(%)": c.improvementRatio,
    "배틀링고 V2 참여 긍정률(%)": c.battlelingoV2Ratio,
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(countryRows), "국가별 분석");

  // Sheet 3: 연령별 분석
  const ageRows = computeAgeBreakdown(responses).map((a) => ({
    연령대: a.age, "참여자 수": a.count, "만족도": a.satisfaction ?? "—",
    "추천점수": a.nps ?? "—", "유료 이용 의향(%)": a.paidRatio,
    "배틀링고 참가 의향(%)": a.battlelingoRatio,
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(ageRows), "연령별 분석");

  // Sheet 4: 한국어 수준별 분석
  const levelRows = computeLevelBreakdown(responses).map((l) => ({
    "한국어 수준": l.level, "참여자 수": l.count, "만족도": l.satisfaction ?? "—",
    "학습 도움": l.learningHelp ?? "—", "추천점수": l.nps ?? "—",
    "유료 이용 의향(%)": l.paidRatio, "배틀링고 참가 의향(%)": l.battlelingoRatio,
    "한국어 향상 긍정률(%)": l.improvementRatio,
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(levelRows), "수준별 분석");

  // Sheet 5: 가격 분석
  const priceRows = computePriceBreakdown(responses).map((p) => ({
    국가: p.label, "참여자 수": p.count,
    "$3 선택 비율(%)": p.price3, "$5 선택 비율(%)": p.price5,
    "$7 선택 비율(%)": p.price7, "$9 선택 비율(%)": p.price9,
    "$9 이상 비율(%)": p.price9plus, "무료만 이용(%)": p.freeOnly,
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(priceRows), "가격 분석");

  // Sheet 6: 자유 후기
  const reviewRows = computeReviewList(responses).map((r) => ({
    국가: r.country, 연령대: r.age_group, "한국어 수준": r.korean_level,
    "자유 후기": r.free_review, "홍보 활용 동의": r.promo_consent ? "YES" : "NO",
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(reviewRows), "자유 후기");

  // V2 시트: 향상 영역 / 선호 기능 / 유료 희망 기능
  const improvementAreaRows = computeImprovementAreasBreakdown(responses).map((a) => ({
    "향상 영역": a.value, "응답 수": a.count, "비율(%)": a.ratio,
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(improvementAreaRows), "향상 영역(V2)");

  const favoriteFeatureRows = computeFavoriteFeatureV2Breakdown(responses).map((a) => ({
    "선호 기능": a.value, "응답 수": a.count, "비율(%)": a.ratio,
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(favoriteFeatureRows), "선호 기능(V2)");

  const paidFeatureRows = computePaidFeatureWillingnessBreakdown(responses).map((a) => ({
    "유료 희망 기능": a.value, "응답 수": a.count, "비율(%)": a.ratio,
  }));
  XLSX.utils.book_append_sheet(wb, sheetFromRows(paidFeatureRows), "유료 희망 기능(V2)");

  saveWorkbook(wb, `말문클릭_설문_${safeName(surveyTitle)}_통계요약.xlsx`);
}

/** 현재 필터 결과 Excel */
export async function downloadFilteredExcel(responses, surveyTitle = "설문") {
  await ensureXlsx();
  await downloadFullExcel(responses, surveyTitle + "_필터결과");
}

/** 홍보 활용 동의 후기만 Excel/CSV */
export async function downloadPromoReviews(responses, asCsv = false) {
  await ensureXlsx();
  const rows = computePromoReviews(responses).map((r) => ({
    국가: r.country, 연령대: r.age_group, "한국어 수준": r.korean_level,
    후기: r.free_review, "작성 날짜": r.completed_date, "홍보 활용 동의": "YES",
  }));
  if (asCsv) {
    const ws = sheetFromRows(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    triggerBlob(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" }), "말문클릭_홍보동의_후기.csv");
  } else {
    const ws = sheetFromRows(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "홍보 동의 후기");
    saveWorkbook(wb, "말문클릭_홍보동의_후기.xlsx");
  }
}

/** 자유 후기 전체 Excel/CSV */
export async function downloadAllReviews(responses, asCsv = false) {
  await ensureXlsx();
  const rows = computeReviewList(responses).map((r) => ({
    국가: r.country, 연령대: r.age_group, "한국어 수준": r.korean_level,
    후기: r.free_review, "작성 날짜": r.completed_date,
    "홍보 활용 동의": r.promo_consent ? "YES" : "NO",
  }));
  if (asCsv) {
    const ws = sheetFromRows(rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    triggerBlob(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" }), "말문클릭_자유후기_전체.csv");
  } else {
    const ws = sheetFromRows(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "자유 후기");
    saveWorkbook(wb, "말문클릭_자유후기_전체.xlsx");
  }
}

function triggerBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function safeName(s) {
  return String(s || "설문").replace(/[\\/:*?"<>|]/g, "_").slice(0, 40);
}