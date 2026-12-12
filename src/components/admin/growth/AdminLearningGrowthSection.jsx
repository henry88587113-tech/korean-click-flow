import React, { useState } from "react";
import { Loader2, RefreshCw, TrendingUp, Info } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAdminGrowthAnalytics } from "@/hooks/useAdminGrowthAnalytics";
import {
  AUDIENCE_OPTIONS,
  GROWTH_CALC_METHOD_TEXT,
  GROWTH_CAUSALITY_NOTE,
} from "./growthUiUtils";
import GrowthOverviewCards from "./GrowthOverviewCards";
import GrowthOverallChart from "./GrowthOverallChart";
import GrowthOrdinalChart from "./GrowthOrdinalChart";
import GrowthPlayBinsChart from "./GrowthPlayBinsChart";
import GrowthStudentTable from "./GrowthStudentTable";
import GrowthStudentDetailDialog from "./GrowthStudentDetailDialog";

/**
 * 관리자 — 📈 학습 성장 분석 섹션 (V2: 신뢰도 강화).
 * 성장 측정 규칙은 서버(shared/learningGrowth V2)가 계산하고,
 * 여기서는 분석 대상 필터(실제 학습자/전체/테스트·내부)와 표시만 담당한다.
 */
export default function AdminLearningGrowthSection() {
  const [audience, setAudience] = useState("learner");
  const { data, loading, error, refetch } = useAdminGrowthAnalytics(audience);
  const [detailRow, setDetailRow] = useState(null);
  const [reclassifying, setReclassifying] = useState(null);

  // 계정 분류 지정/해제 (데이터 삭제 없이 분류만 변경)
  const handleReclassify = async (userId, action, userType) => {
    setReclassifying(userId);
    try {
      const payload =
        action === "clear"
          ? { action: "clear", target_user_id: userId }
          : { action: "set", target_user_id: userId, user_type: userType };
      await base44.functions.invoke("manageAnalyticsUserTag", payload);
      await refetch();
    } catch {
      // 분류 실패 시 표 목록은 유지됨(서버 응답 그대로)
    } finally {
      setReclassifying(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 소개 + 계산 방식 Tooltip */}
      <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-blue-800">
              <TrendingUp className="h-4 w-4" />
              학생이 처음보다 무엇이 얼마나 좋아졌는지 보여주는 성장 분석입니다
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-blue-700">
              같은 게임·같은 난이도 기준으로 초기(최초 3~5회)와 최근(최근 3~5회) 평균을 비교하며,
              두 비교구간에는 같은 세션이 중복 포함되지 않습니다. 3~5회는 '성장 추세 관찰 중',
              1~2회는 '데이터 부족'으로 표시합니다. 모든 수치는 실제 게임 완료 기록만으로 집계됩니다.
            </p>
          </div>
          <span
            className="shrink-0 cursor-help rounded-full border border-blue-200 bg-white p-1.5 text-blue-500"
            title={GROWTH_CALC_METHOD_TEXT}
            aria-label="성장 계산 방식 설명"
          >
            <Info className="h-4 w-4" />
          </span>
        </div>
      </div>

      {/* 분석 대상 필터 */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3">
        <span className="text-xs font-bold text-slate-600">분석 대상</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {AUDIENCE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setAudience(opt.value)}
              className={
                "rounded-full px-3.5 py-1.5 text-xs font-bold transition " +
                (audience === opt.value
                  ? "bg-blue-600 text-white shadow"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300")
              }
            >
              {opt.label}
            </button>
          ))}
        </div>
        {data?.audienceCounts && (
          <span className="ml-auto text-xs text-slate-400">
            실제 학습자 {data.audienceCounts.learner}명 · 테스트/내부 {data.audienceCounts.internal}명
            (완료 세션 보유 기준)
          </span>
        )}
      </div>

      {loading && (
        <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      )}

      {!loading && error && (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-slate-200 bg-white py-16">
          <p className="text-sm text-slate-500">학습 성장 분석 데이터를 불러오지 못했습니다.</p>
          <button
            onClick={refetch}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <RefreshCw className="h-4 w-4" /> 다시 시도
          </button>
        </div>
      )}

      {!loading && !error && data && (
        <>
          <GrowthOverviewCards
            overview={data.overview}
            audience={data.audience}
            audienceCounts={data.audienceCounts}
            totalMembers={data.totalMembers}
          />

          <div className="grid gap-4 xl:grid-cols-2">
            <GrowthOrdinalChart series={data.ordinalSeries || []} />
            <GrowthOverallChart series={data.weeklySeries} />
          </div>
          <GrowthPlayBinsChart bins={data.playBins} />

          {/* 인과관계 오해 방지 안내 */}
          <p className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-2.5 text-xs leading-relaxed text-slate-500">
            ※ {GROWTH_CAUSALITY_NOTE}
          </p>

          <GrowthStudentTable
            rows={data.rows}
            onSelect={setDetailRow}
            onReclassify={handleReclassify}
            reclassifying={reclassifying}
          />

          <GrowthStudentDetailDialog
            row={detailRow}
            open={!!detailRow}
            onOpenChange={(open) => {
              if (!open) setDetailRow(null);
            }}
          />
        </>
      )}
    </div>
  );
}