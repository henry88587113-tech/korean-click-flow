import React, { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  buildDailyBuckets,
  formatDurationShort,
  WEEKDAY_LABELS,
  getWeekdayFromDateKey,
} from "@/lib/learningActivityStats";
import { useI18n } from "@/i18n/I18nContext";

function ChartTooltip({ active, payload, t }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-700">{d.dateKey} ({WEEKDAY_LABELS[d.weekday]})</p>
      <p className="mt-0.5 text-slate-600">{t("p4.activity.learnTime")}: {formatDurationShort(d.totalSeconds)}</p>
      <p className="text-slate-500">{t("p4.activity.sessionCount")}: {d.sessionCount}{t("p4.studentCard.times")}</p>
    </div>
  );
}

export default function SevenDayTimeChart({ sessions, timezone }) {
  const { t } = useI18n();
  const data = useMemo(
    () =>
      buildDailyBuckets(sessions, 7, timezone).map((b) => ({
        ...b,
        label: WEEKDAY_LABELS[getWeekdayFromDateKey(b.dateKey)],
        minutes: Math.round(b.totalSeconds / 60),
      })),
    [sessions, timezone]
  );
  const total = data.reduce((sum, b) => sum + b.totalSeconds, 0);

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{t("p4.activity.sevenDayTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">{t("p4.activity.noSevenDay")}</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "#64748b" }}
                tickLine={false}
                axisLine={{ stroke: "#e2e8f0" }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}${t("p4.activity.minutes")}`}
                width={40}
              />
              <Tooltip content={(props) => <ChartTooltip {...props} t={t} />} cursor={{ fill: "#f1f5f9" }} />
              <Bar dataKey="minutes" radius={[6, 6, 0, 0]} fill="#3b82f6" maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        )}
        <p className="mt-2 text-end text-xs text-slate-400">{t("p4.activity.total")} {formatDurationShort(total)}</p>
      </CardContent>
    </Card>
  );
}