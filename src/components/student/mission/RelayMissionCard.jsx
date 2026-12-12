import React from "react";
import { Link } from "react-router-dom";
import { Star, Trophy, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nContext";

function SubMetric({ label, current, target, unit }) {
  const pct = target > 0 ? Math.min(100, Math.round((Number(current) / target) * 100)) : 0;
  const met = Number(current) >= target;
  return (
    <div className="rounded-lg border border-slate-100 bg-white p-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500">{label}</span>
        <span className={cn("font-medium", met ? "text-emerald-600" : "text-slate-600")}>
          {current}
          {unit} / {target}
          {unit}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={cn("h-full rounded-full", met ? "bg-emerald-400" : "bg-blue-400")}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

/**
 * 5게임 릴레이 미션 강조 카드(표시 전용, 게이트 미관여).
 * 엔진 relayMission(completedRelays/relayQuestions/relayAccuracy/relayDays + targets) 그대로 표시.
 */
export default function RelayMissionCard({ relay, readonly }) {
  const { t } = useI18n();
  if (!relay) return null;
  const met = !!relay.met;

  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        met ? "border-emerald-200 bg-emerald-50/40" : "border-purple-100 bg-purple-50/30"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          {met ? (
            <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
          ) : (
            <Trophy className="h-6 w-6 text-purple-400" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-800">{t("p4.studentCard.relayMission")}</h4>
            {met && <Badge className="shrink-0 bg-emerald-100 text-emerald-700">{t("p4.studentCard.missionComplete")}</Badge>}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            {t("p4.mission.relayDesc")}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <SubMetric label={t("p4.mission.relayCompletedRelays")} current={relay.completedRelays} target={relay.targetCompleted} unit={t("p4.studentCard.times")} />
            <SubMetric label={t("p4.mission.relayQuestions")} current={relay.relayQuestions} target={relay.targetQuestions} unit={t("p4.summary.count")} />
            <SubMetric label={t("p4.mission.relayAccuracy")} current={relay.relayAccuracy} target={relay.targetAccuracy} unit="%" />
            <SubMetric label={t("p4.mission.relayDays")} current={relay.relayDays} target={relay.targetDays} unit={t("p4.summary.days")} />
          </div>
          {!readonly && (
            <Link
              to="/practice"
              className="mt-3 inline-flex h-9 min-h-[44px] items-center gap-1 rounded-md border border-purple-200 px-3 text-xs font-medium text-purple-600 hover:bg-purple-50"
            >
              {t("p4.mission.startRelay")}
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}