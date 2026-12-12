import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart3 } from "lucide-react";
import { formatDurationShort, DEFAULT_TIMEZONE } from "@/lib/learningActivityStats";
import { computeGameBreakdown } from "@/lib/studentReportStats";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 학생 게임별 학습 분석 섹션 (games 탭).
 * 게임명 / 플레이 횟수 / 학습시간 / 평균 정확도 표.
 * 관리자 computeGameTypeAnalytics 단판 기준과 동일 source-of-truth(computeGameBreakdown).
 * 기존 GameOverviewSection(점수·최근정확도·횟수)을 대체하지 않고 별도 추가.
 */
export default function GameLearningBreakdownSection({ sessions }) {
  const { t } = useI18n();
  const items = useMemo(
    () => computeGameBreakdown(sessions, DEFAULT_TIMEZONE),
    [sessions]
  );

  if (items.length === 0) {
    return (
      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-800">
            <BarChart3 className="h-5 w-5 text-blue-600" />
            게임별 학습 분석
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-32 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">{t("p4.gameOverview.noRecord")}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <BarChart3 className="h-5 w-5 text-blue-600" />
          게임별 학습 분석
        </CardTitle>
      </CardHeader>
      <CardContent>
        {/* 모바일 카드 + 데스크톱 표 */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="px-3 py-2.5 text-left font-medium">게임명</th>
                <th className="px-3 py-2.5 text-right font-medium">플레이 횟수</th>
                <th className="px-3 py-2.5 text-right font-medium">학습시간</th>
                <th className="px-3 py-2.5 text-right font-medium">평균 정확도</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it) => (
                <tr key={it.game} className="hover:bg-blue-50/40">
                  <td className="px-3 py-2.5 font-medium text-slate-800">{it.label}</td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{it.playCount}회</td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{formatDurationShort(it.totalSeconds)}</td>
                  <td className="px-3 py-2.5 text-right font-bold text-slate-700">{it.avgAccuracy}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}