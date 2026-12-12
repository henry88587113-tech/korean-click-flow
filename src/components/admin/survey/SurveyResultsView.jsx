import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import DownloadMenu from "@/components/admin/survey/DownloadMenu";
import {
  computeSurveySummary,
  computeCountryBreakdown,
  computeAgeBreakdown,
  computeLevelBreakdown,
  computePriceBreakdown,
  computeReviewList,
  computePromoReviews,
  computeImprovementAreasBreakdown,
  computeFavoriteFeatureV2Breakdown,
  computePaidFeatureWillingnessBreakdown,
  computePriceOverallBreakdown,
} from "@/lib/surveyStats";
import SurveyGraphDashboard from "@/components/admin/survey/SurveyGraphDashboard";
import { COUNTRY_OPTIONS, AGE_GROUPS, KOREAN_LEVELS, GAME_PLAY_COUNTS, WILLINGNESS_OPTIONS, BATTLELINGO_OPTIONS, countryLabelByCode, gamePlayCountBucket } from "@/lib/surveyConfig";

export default function SurveyResultsView({ surveyId, surveyTitle, onBack }) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [allResponses, setAllResponses] = useState([]);
  const [filters, setFilters] = useState({});

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await base44.functions.invoke("getSurveyResults", { survey_id: surveyId });
        const data = res?.data ?? res;
        if (!alive) return;
        if (data?.ok) setAllResponses(data.responses || []);
        else setLoadError(data?.error || "설문 결과를 불러오지 못했습니다.");
      } catch (e) {
        if (alive) setLoadError(e?.message || "설문 결과 요청이 실패했습니다.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [surveyId, reloadKey]);

  const filtered = useMemo(() => {
    return allResponses.filter((r) => {
      if (filters.country && (r.country_code || "") !== filters.country) return false;
      if (filters.age_group && r.age_group !== filters.age_group) return false;
      if (filters.korean_level && r.korean_level !== filters.korean_level) return false;
      if (filters.game_play_count && (gamePlayCountBucket(r.game_play_count_at_survey) || r.game_play_count || "") !== filters.game_play_count) return false;
      if (filters.paid_willingness && r.paid_willingness !== filters.paid_willingness) return false;
      if (filters.battlelingo_willingness && r.battlelingo_willingness !== filters.battlelingo_willingness) return false;
      if (filters.date_from && (r.completed_date || "") < filters.date_from) return false;
      if (filters.date_to && (r.completed_date || "") > filters.date_to) return false;
      return true;
    });
  }, [allResponses, filters]);

  const summary = useMemo(() => computeSurveySummary(filtered), [filtered]);
  const countries = useMemo(() => computeCountryBreakdown(filtered), [filtered]);
  const ages = useMemo(() => computeAgeBreakdown(filtered), [filtered]);
  const levels = useMemo(() => computeLevelBreakdown(filtered), [filtered]);
  const prices = useMemo(() => computePriceBreakdown(filtered), [filtered]);
  const reviews = useMemo(() => computeReviewList(filtered), [filtered]);
  const promoReviews = useMemo(() => computePromoReviews(filtered), [filtered]);
  const improvementAreas = useMemo(() => computeImprovementAreasBreakdown(filtered), [filtered]);
  const favoriteFeatureV2 = useMemo(() => computeFavoriteFeatureV2Breakdown(filtered), [filtered]);
  const paidFeatureWillingness = useMemo(() => computePaidFeatureWillingnessBreakdown(filtered), [filtered]);
  const priceOverall = useMemo(() => computePriceOverallBreakdown(filtered), [filtered]);

  const setF = (k, v) => setFilters((p) => ({ ...p, [k]: v || undefined }));
  const clearF = () => setFilters({});

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onBack} className="rounded-lg">
            <ArrowLeft className="mr-1 h-4 w-4" /> 목록
          </Button>
          <h3 className="text-lg font-bold text-slate-800">{surveyTitle} 결과</h3>
        </div>
        <DownloadMenu allResponses={allResponses} filteredResponses={filtered} surveyTitle={surveyTitle} />
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
      ) : loadError ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 py-12 text-center">
          <p className="text-sm font-semibold text-red-700">설문 결과를 불러오지 못했습니다.</p>
          <p className="mt-1 text-xs text-red-500">{loadError}</p>
          <Button onClick={() => setReloadKey((k) => k + 1)} variant="outline" size="sm" className="mt-3 rounded-lg">
            다시 시도
          </Button>
        </div>
      ) : (
        <>
          {/* 필터 */}
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap items-end gap-2">
              <FilterSelect label="국가" value={filters.country} onChange={(v) => setF("country", v)} options={COUNTRY_OPTIONS.map((c) => ({ value: c.code, label: c.label }))} />
              <FilterSelect label="연령대" value={filters.age_group} onChange={(v) => setF("age_group", v)} options={AGE_GROUPS.map((a) => ({ value: a, label: a }))} />
              <FilterSelect label="한국어 수준" value={filters.korean_level} onChange={(v) => setF("korean_level", v)} options={KOREAN_LEVELS.map((l) => ({ value: l, label: l }))} />
              <FilterSelect label="게임 이용 횟수" value={filters.game_play_count} onChange={(v) => setF("game_play_count", v)} options={GAME_PLAY_COUNTS.map((g) => ({ value: g, label: g }))} />
              <FilterSelect label="유료 이용 의향" value={filters.paid_willingness} onChange={(v) => setF("paid_willingness", v)} options={WILLINGNESS_OPTIONS.map((w) => ({ value: w, label: w }))} />
              <FilterSelect label="배틀링고 의향" value={filters.battlelingo_willingness} onChange={(v) => setF("battlelingo_willingness", v)} options={BATTLELINGO_OPTIONS.map((w) => ({ value: w, label: w }))} />
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">완료일(부터)</label>
                <input type="date" value={filters.date_from || ""} onChange={(e) => setF("date_from", e.target.value)} className="h-9 rounded-lg border border-slate-200 px-2 text-sm" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">완료일(까지)</label>
                <input type="date" value={filters.date_to || ""} onChange={(e) => setF("date_to", e.target.value)} className="h-9 rounded-lg border border-slate-200 px-2 text-sm" />
              </div>
              <Button variant="outline" size="sm" onClick={clearF} className="rounded-lg">필터 초기화</Button>
              <span className="ml-auto text-xs text-slate-400">필터 결과 {filtered.length} / 전체 {allResponses.length}건</span>
            </div>
          </div>

          {/* 요약 카드 */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard label="총 응답자" value={summary.total} />
            <StatCard label="평균 만족도" value={summary.avgSatisfaction ?? "—"} />
            <StatCard label="평균 추천점수" value={summary.avgNpsScore ?? "—"} />
            <StatCard label="NPS" value={summary.nps ?? "—"} />
            <StatCard label="유료 긍정(%)" value={summary.paidPositiveRatio} />
            <StatCard label="학습 도움 평균" value={summary.avgLearningHelp ?? "—"} />
            <StatCard label="재미 평균" value={summary.avgFun ?? "—"} />
            <StatCard label="지속 긍정(%)" value={summary.continuePositiveRatio} />
            <StatCard label="배틀링고 긍정(%)" value={summary.battlelingoPositiveRatio} />
            <StatCard label="한국어 향상 긍정(%)" value={summary.improvementPositiveRatio} />
            <StatCard label="게임형 학습 도움 긍정(%)" value={summary.gameContinueHelpPositiveRatio} />
            <StatCard label="지속 사용 긍정(%)" value={summary.continueUsagePositiveRatio} />
            <StatCard label="배틀링고 V2 참여 긍정(%)" value={summary.battlelingoV2PositiveRatio} />
            <StatCard label="대회 흥미 평균" value={summary.avgCompetitionInterest ?? "—"} />
            <StatCard label="상금 대회 의향 평균" value={summary.avgPrizeCompetitionInterest ?? "—"} />
          </div>

          {/* 그래프 대시보드 */}
          <SurveyGraphDashboard
            summary={summary}
            countries={countries}
            ages={ages}
            levels={levels}
            priceOverall={priceOverall}
            improvementAreas={improvementAreas}
            favoriteFeatureV2={favoriteFeatureV2}
            paidFeatureWillingness={paidFeatureWillingness}
          />

          {/* 국가별 */}
          <BreakdownTable title="국가별 분석" headers={["국가", "참여자", "비율(%)", "만족도", "지속의향(%)", "유료의향(%)", "선호가격", "배틀링고(%)", "한국어 향상 긍정(%)", "배틀링고 V2(%)"]}
            rows={countries.map((c) => [c.label, c.count, c.ratio, c.avgSatisfaction ?? "—", c.continueRatio, c.paidRatio, c.preferredPrice ?? "—", c.battlelingoRatio, c.improvementRatio, c.battlelingoV2Ratio])} />

          {/* 연령별 */}
          <BreakdownTable title="연령별 분석" headers={["연령대", "참여자", "만족도", "추천점수", "유료의향(%)", "배틀링고(%)"]}
            rows={ages.map((a) => [a.age, a.count, a.satisfaction ?? "—", a.nps ?? "—", a.paidRatio, a.battlelingoRatio])} />

          {/* 수준별 */}
          <BreakdownTable title="한국어 수준별 분석" headers={["수준", "참여자", "만족도", "학습도움", "추천점수", "유료의향(%)", "배틀링고(%)", "한국어 향상 긍정(%)"]}
            rows={levels.map((l) => [l.level, l.count, l.satisfaction ?? "—", l.learningHelp ?? "—", l.nps ?? "—", l.paidRatio, l.battlelingoRatio, l.improvementRatio])} />

          {/* 가격 분석 */}
          <BreakdownTable title="가격 분석(국가별)" headers={["국가", "참여자", "$3(%)", "$5(%)", "$7(%)", "$9(%)", "$9이상(%)", "무료만(%)"]}
            rows={prices.map((p) => [p.label, p.count, p.price3, p.price5, p.price7, p.price9, p.price9plus, p.freeOnly])} />

          {/* V2: 향상 영역별 */}
          <BreakdownTable title="향상 영역별 응답 비율 (V2)" headers={["영역", "응답 수", "비율(%)"]}
            rows={improvementAreas.map((a) => [a.value, a.count, a.ratio])} />

          {/* V2: 선호 기능별 */}
          <BreakdownTable title="선호 기능별 응답 비율 (V2)" headers={["기능", "응답 수", "비율(%)"]}
            rows={favoriteFeatureV2.map((a) => [a.value, a.count, a.ratio])} />

          {/* V2: 유료 희망 기능별 */}
          <BreakdownTable title="유료 희망 기능별 응답 비율 (V2)" headers={["기능", "응답 수", "비율(%)"]}
            rows={paidFeatureWillingness.map((a) => [a.value, a.count, a.ratio])} />

          {/* 자유 후기 */}
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-100 px-3 py-2 text-sm font-bold text-slate-700">
              자유 후기 ({reviews.length}건 · 홍보 동의 {promoReviews.length}건)
            </div>
            {reviews.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-400">후기가 없습니다.</p>
            ) : (
              <div className="max-h-96 divide-y divide-slate-50 overflow-y-auto">
                {reviews.map((r, i) => (
                  <div key={i} className="px-3 py-2.5 text-sm">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span>{r.country}</span><span>·</span><span>{r.age_group}</span><span>·</span><span>{r.korean_level}</span>
                      {r.promo_consent && <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-emerald-700">홍보동의</span>}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-keep text-slate-700">{r.free_review}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-500">{label}</label>
      <select value={value || ""} onChange={(e) => onChange(e.target.value)} className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm">
        <option value="">전체</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function StatCard({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg font-bold text-slate-800">{value}</p>
    </div>
  );
}

function BreakdownTable({ title, headers, rows }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-3 py-2 text-sm font-bold text-slate-700">{title}</div>
      {rows.length === 0 ? (
        <p className="px-3 py-4 text-center text-sm text-slate-400">데이터가 없습니다.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>{headers.map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, i) => (
                <tr key={i}>{row.map((cell, j) => <td key={j} className={`px-3 py-2 ${j === 0 ? "font-medium text-slate-700" : "text-slate-600"}`}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}