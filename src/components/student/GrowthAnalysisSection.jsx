import React, { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Target,
  Sparkles,
  AlertTriangle,
} from "lucide-react";
import {
  computeGrowthAnalysis,
  DEFAULT_TIMEZONE,
} from "@/lib/studentLearningSummary";
import { formatDuration } from "@/lib/learningStatsUtils";
import { useI18n } from "@/i18n/I18nContext";

function ChangeCard({ label, value, icon: Icon, tone }) {
  const toneClass =
    tone === "up"
      ? "text-emerald-600 bg-emerald-50"
      : tone === "down"
      ? "text-red-600 bg-red-50"
      : "text-slate-500 bg-slate-100";
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-4">
      <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${toneClass}`}>
        <Icon className="h-4 w-4" />
      </span>
      <p className="mt-2.5 text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-base font-bold text-slate-800">{value}</p>
    </div>
  );
}

function toneAndIcon(change, t) {
  if (change == null) return { tone: "neutral", icon: Minus, value: t("p4.growth.dataInsufficient") };
  if (change > 0) return { tone: "up", icon: TrendingUp, value: `+${change}%` };
  if (change < 0) return { tone: "down", icon: TrendingDown, value: `${change}%` };
  return { tone: "neutral", icon: Minus, value: t("p4.growth.maintained") };
}

/**
 * 성장 분석 (본인 LearningSession 기반).
 * Props: { sessions }
 * 최근 7일 vs 이전 7일 기준. 세션 3회 미만 시 "데이터 부족".
 * TOPIK은 공식 판정이 아니라 참고용이며, 근거 부족 시 표시하지 않는다(별도 안내).
 */
export default function GrowthAnalysisSection({ sessions }) {
  const { t } = useI18n();
  const g = useMemo(
    () => computeGrowthAnalysis(sessions, DEFAULT_TIMEZONE),
    [sessions]
  );

  if (g.insufficient) {
    return (
      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle className="text-slate-800">{t("p4.growth.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
            <p className="text-sm text-slate-400">
              {t("p4.growth.insufficient", { count: g.sessionCount })}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const score = toneAndIcon(g.scoreChange, t);
  const acc = g.accChange == null ? { tone: "neutral", icon: Minus, value: t("p4.growth.dataInsufficient") } : { tone: g.accChange >= 0 ? "up" : "down", icon: g.accChange >= 0 ? TrendingUp : TrendingDown, value: `${g.accChange >= 0 ? "+" : ""}${g.accChange}%p` };
  const time = toneAndIcon(g.timeChange, t);

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{t("p4.growth.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-xs text-slate-400">{t("p4.growth.basis")}</p>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <ChangeCard label={t("p4.growth.scoreChange")} {...score} />
          <ChangeCard label={t("p4.growth.accuracyChange")} {...acc} />
          <div className="col-span-2 sm:col-span-1">
            <ChangeCard label={t("p4.growth.timeChange")} {...time} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <GameGrowthCard
            title={t("p4.growth.mostImproved")}
            icon={TrendingUp}
            data={g.mostImproved}
            render={(d) => `${d.label} (${t("p4.growth.accuracy")} ${Math.round(d.prevAcc)}% → ${Math.round(d.recentAcc)}%)`}
            empty={t("p4.growth.notEnoughRecent")}
          />
          <GameGrowthCard
            title={t("p4.growth.needsPractice")}
            icon={Target}
            data={g.needsPractice}
            render={(d) => `${d.label} · ${t("p4.growth.accuracy")} ${Math.round(d.acc)}%`}
            empty={t("p4.growth.notEnough")}
          />
        </div>

        <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-blue-700">
            <Sparkles className="h-4 w-4" />{t("p4.growth.recommended")}
          </h3>
          {g.recommended ? (
            <p className="mt-2 text-sm text-blue-700">
              {t("p4.growth.recommendedDesc", { label: g.recommended.label, acc: Math.round(g.recommended.acc) })}
            </p>
          ) : (
            <p className="mt-2 text-sm text-blue-600">
              {t("p4.growth.recommendedEmpty")}
            </p>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-sm font-medium text-amber-700">
            {t("p4.growth.topikWarning")}
          </p>
        </div>

        <p className="text-end text-xs text-slate-400">
          {t("p4.growth.recentWeek")} {formatDuration(g.recentTime)} · {t("p4.growth.prevWeek")} {formatDuration(g.prevTime)}
        </p>
      </CardContent>
    </Card>
  );
}

function GameGrowthCard({ title, icon: Icon, data, render, empty }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-4">
      <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
        <Icon className="h-4 w-4 text-blue-500" />
        {title}
      </h3>
      {data ? (
        <p className="mt-2 text-sm font-medium text-slate-700">{render(data)}</p>
      ) : (
        <p className="mt-2 text-sm text-slate-400">{empty}</p>
      )}
    </div>
  );
}