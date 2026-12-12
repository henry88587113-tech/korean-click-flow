import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildGameTimeDistribution,
  formatDurationShort,
} from "@/lib/learningActivityStats";
import { useI18n } from "@/i18n/I18nContext";

const COLORS = [
  "bg-blue-500",
  "bg-emerald-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-purple-500",
  "bg-cyan-500",
  "bg-indigo-500",
  "bg-orange-500",
  "bg-teal-500",
  "bg-slate-400",
];

/** 게임별 학습 시간 비율 (가로 막대). 단판→해당 게임, 릴레이→"릴레이(복합)". */
export default function GameTimeDistribution({ sessions }) {
  const { t } = useI18n();
  const { items, total } = useMemo(
    () => buildGameTimeDistribution(sessions),
    [sessions]
  );
  const max = Math.max(1, ...items.map((i) => i.totalSeconds));

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{t("p4.activity.gameDistTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        {items.length === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">{t("p4.activity.noGameDist")}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((it, idx) => (
              <div key={it.key}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{it.label}</span>
                  <span className="text-slate-500">
                    {formatDurationShort(it.totalSeconds)} · {it.percent.toFixed(0)}%
                  </span>
                </div>
                <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${COLORS[idx % COLORS.length]}`}
                    style={{ width: `${(it.totalSeconds / max) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            <p className="pt-1 text-end text-xs text-slate-400">
              {t("p4.activity.totalLearningTime")} {formatDurationShort(total)}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}