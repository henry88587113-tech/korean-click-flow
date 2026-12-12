import React, { useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { buildAccuracyTrend } from "@/lib/learningActivityStats";
import { useI18n } from "@/i18n/I18nContext";

function ChartTooltip({ active, payload, t }) {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-semibold text-slate-700">{d.date ? d.date.slice(0, 10) : ""}</p>
      <p className="mt-0.5 text-slate-600">{t("p4.activity.accuracy")}: {d.accuracy}%</p>
      {d.gameType ? <p className="text-slate-500">{t("p4.activity.gameType")}: {d.gameType}</p> : null}
      {d.sessionMode ? <p className="text-slate-500">{t("p4.activity.mode")}: {d.sessionMode === "relay" ? t("p4.activity.modeRelay") : t("p4.activity.modeSingle")}</p> : null}
    </div>
  );
}

/** 정확도 변화 (최근 10회 선그래프, 단판/릴레이 필터). */
export default function AccuracyTrendChart({ sessions }) {
  const { t } = useI18n();
  const MODE_TABS = [
    ["all", t("p4.activity.modeAll")],
    ["single", t("p4.activity.modeSingle")],
    ["relay", t("p4.activity.modeRelay")],
  ];
  const [mode, setMode] = useState("all");
  const filtered = useMemo(
    () =>
      mode === "all"
        ? sessions || []
        : (sessions || []).filter((s) => s.session_mode === mode),
    [sessions, mode]
  );
  const data = useMemo(() => buildAccuracyTrend(filtered, 10), [filtered]);

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-slate-800">{t("p4.activity.accuracyTitle")}</CardTitle>
          <div className="flex gap-1">
            {MODE_TABS.map(([v, l]) => (
              <Button
                key={v}
                size="sm"
                variant={mode === v ? "default" : "outline"}
                className="h-10 rounded-lg px-3 text-xs"
                onClick={() => setMode(v)}
              >
                {l}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">{t("p4.activity.noAccuracy")}</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: "#64748b" }}
                tickLine={false}
                axisLine={{ stroke: "#e2e8f0" }}
              />
              <YAxis
                domain={[0, 100]}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
                width={40}
              />
              <Tooltip content={(props) => <ChartTooltip {...props} t={t} />} />
              <Line
                type="monotone"
                dataKey="accuracy"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 3, fill: "#10b981" }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}