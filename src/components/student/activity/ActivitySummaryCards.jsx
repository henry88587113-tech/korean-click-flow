import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Clock,
  CalendarDays,
  CalendarRange,
  Calendar,
  Timer,
  Flame,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";
import { formatDurationShort } from "@/lib/learningActivityStats";
import { useI18n } from "@/i18n/I18nContext";

/** 학생 학습 활동 요약 카드 (오늘/이번주/이번달/가장 활발 요일·시간/연속일/주간 증감). */
export default function ActivitySummaryCards({ summary }) {
  const { t } = useI18n();
  const s = summary || {};
  const wc = s.weeklyChangePercent;
  const ChangeIcon = wc == null ? Minus : wc >= 0 ? TrendingUp : TrendingDown;
  const changeTone =
    wc == null
      ? "bg-slate-100 text-slate-400"
      : wc >= 0
      ? "bg-emerald-50 text-emerald-600"
      : "bg-red-50 text-red-600";

  const items = [
    { label: t("p4.activity.todayTime"), value: formatDurationShort(s.todaySeconds), icon: Clock, accent: "text-blue-600 bg-blue-50" },
    { label: t("p4.activity.weekTime"), value: formatDurationShort(s.thisWeekSeconds), icon: CalendarDays, accent: "text-emerald-600 bg-emerald-50" },
    { label: t("p4.activity.monthTime"), value: formatDurationShort(s.thisMonthSeconds), icon: CalendarRange, accent: "text-purple-600 bg-purple-50" },
    { label: t("p4.activity.bestWeekday"), value: s.bestWeekdayLabel || t("p4.ranking.noRecord"), icon: Calendar, accent: "text-amber-600 bg-amber-50" },
    { label: t("p4.activity.bestHour"), value: s.bestHourLabel || t("p4.ranking.noRecord"), icon: Timer, accent: "text-rose-600 bg-rose-50" },
    { label: t("p4.activity.streak"), value: `${s.currentStreak || 0}${t("p4.summary.days")}`, icon: Flame, accent: "text-orange-600 bg-orange-50" },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
      {items.map((it) => {
        const Icon = it.icon;
        return (
          <Card key={it.label} className="border-blue-100">
            <CardContent className="p-4">
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${it.accent}`}>
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-2 text-xs font-medium text-slate-500">{it.label}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-800">{it.value}</p>
            </CardContent>
          </Card>
        );
      })}
      <Card className="border-blue-100">
        <CardContent className="p-4">
          <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${changeTone}`}>
            <ChangeIcon className="h-4 w-4" />
          </span>
          <p className="mt-2 text-xs font-medium text-slate-500">{t("p4.activity.vsLastWeek")}</p>
          <p className="mt-0.5 text-sm font-bold text-slate-800">
            {wc == null ? "—" : `${wc >= 0 ? "+" : ""}${wc}%`}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}