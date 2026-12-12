import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildDailyBuckets,
  formatDurationShort,
} from "@/lib/learningActivityStats";
import { useI18n } from "@/i18n/I18nContext";

function cellClass(seconds, max) {
  if (!seconds) return "bg-slate-100";
  const r = max > 0 ? seconds / max : 0;
  if (r >= 0.75) return "bg-blue-700";
  if (r >= 0.5) return "bg-blue-500";
  if (r >= 0.25) return "bg-blue-300";
  return "bg-blue-200";
}

/** 최근 30일 학습량 히트맵. 빈 날은 0(회색). */
export default function ThirtyDayHeatmap({ sessions, timezone }) {
  const { t } = useI18n();
  const buckets = useMemo(
    () => buildDailyBuckets(sessions, 30, timezone),
    [sessions, timezone]
  );
  const max = Math.max(1, ...buckets.map((b) => b.totalSeconds));
  const total = buckets.reduce((sum, b) => sum + b.totalSeconds, 0);

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{t("p4.activity.thirtyDayTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">{t("p4.activity.noThirtyDay")}</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-10">
              {buckets.map((b) => (
                <div
                  key={b.dateKey}
                  title={`${b.dateKey}\n${t("p4.activity.learnTime")}: ${formatDurationShort(b.totalSeconds)}\n${t("p4.activity.sessionCount")}: ${b.sessionCount}${t("p4.studentCard.times")}`}
                  className={`aspect-square rounded-md ${cellClass(b.totalSeconds, max)}`}
                />
              ))}
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
              <span>{t("p4.activity.less")}</span>
              <div className="flex items-center gap-1">
                <span className="h-3 w-3 rounded bg-slate-100" />
                <span className="h-3 w-3 rounded bg-blue-200" />
                <span className="h-3 w-3 rounded bg-blue-300" />
                <span className="h-3 w-3 rounded bg-blue-500" />
                <span className="h-3 w-3 rounded bg-blue-700" />
              </div>
              <span>{t("p4.activity.more")}</span>
            </div>
            <p className="mt-2 text-end text-xs text-slate-400">
              {t("p4.activity.total")} {formatDurationShort(total)} · {t("p4.activity.learnedDays")} {buckets.filter((b) => b.totalSeconds > 0).length}{t("p4.summary.days")}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}