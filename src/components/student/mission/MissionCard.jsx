import React from "react";
import { Link } from "react-router-dom";
import { Star, Lock, Loader2, CheckCircle2, Circle, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nContext";

function fmtCurrent(item, t) {
  if (item.current === null || item.current === undefined) return t("p4.mission.notEnoughData");
  if (typeof item.target === "boolean") return item.met ? t("p4.mission.completed") : t("p4.mission.incomplete");
  const cur = Number(item.current);
  if (!Number.isFinite(cur)) return t("p4.mission.notEnoughData");
  return `${cur}${item.unit || ""}`;
}
function fmtTarget(item) {
  if (typeof item.target === "boolean") return "";
  return `${item.target}${item.unit || ""}`;
}
function remainingAmount(item, t) {
  if (item.met || typeof item.target === "boolean") return null;
  const cur = Number(item.current);
  const tgt = Number(item.target);
  if (!Number.isFinite(cur) || !Number.isFinite(tgt) || tgt <= 0) return null;
  if (item.current === null || item.current === undefined) return null;
  const rem = Math.max(0, tgt - cur);
  return t("p4.mission.remaining", { count: rem, unit: item.unit || "" });
}
function progressPct(item) {
  if (typeof item.target === "boolean") return item.met ? 100 : 0;
  const cur = Number(item.current);
  const tgt = Number(item.target);
  if (!Number.isFinite(cur) || !Number.isFinite(tgt) || tgt <= 0) return 0;
  return Math.min(100, Math.round((cur / tgt) * 100));
}

/**
 * 단일 미션 카드.
 * requirement.met(엔진값)를 완료 조건으로 그대로 사용.
 * current/target/진행률/남은량/바로가기/완료 배지 표시.
 */
export default function MissionCard({ mission, readonly }) {
  const { t } = useI18n();
  const { name, desc, requirement, deepLink, locked, subItems } = mission;
  const met = !!requirement?.met;
  const isLocked = locked === true || (!requirement && !met);
  const rem = requirement ? remainingAmount(requirement, t) : null;
  const pct = requirement ? progressPct(requirement) : 0;

  return (
    <div
      className={cn(
        "rounded-xl border p-4 transition-colors",
        met
          ? "border-emerald-200 bg-emerald-50/40"
          : isLocked
          ? "border-slate-200 bg-slate-50"
          : "border-blue-100 bg-white"
      )}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          {met ? (
            <Star className="h-6 w-6 fill-amber-400 text-amber-400" />
          ) : isLocked ? (
            <Lock className="h-6 w-6 text-slate-300" />
          ) : (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100">
              <Loader2 className="h-3.5 w-3.5 text-blue-500" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <h4 className="truncate text-sm font-semibold text-slate-800">{name}</h4>
            {met && <Badge className="shrink-0 bg-emerald-100 text-emerald-700">{t("p4.studentCard.missionComplete")}</Badge>}
          </div>
          {desc && <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>}

          {requirement && (
            <div className="mt-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  {t("p4.mission.current")} <span className="font-semibold text-slate-700">{fmtCurrent(requirement, t)}</span>
                  {" / "}{t("p4.mission.target")} {fmtTarget(requirement)}
                </span>
                {rem && <span className="font-medium text-blue-600">{rem}</span>}
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={cn("h-full rounded-full", met ? "bg-emerald-400" : "bg-blue-400")}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}

          {subItems && subItems.length > 0 && (
            <ul className="mt-2.5 space-y-1">
              {subItems.map((si, i) => (
                <li key={i} className="flex items-center gap-1.5 text-xs text-slate-500">
                  {si.done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  )}
                  {si.label}
                </li>
              ))}
            </ul>
          )}

          {deepLink && !readonly && (
            <Link
              to={deepLink.to}
              className="mt-3 inline-flex h-9 min-h-[44px] items-center gap-1 rounded-md border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              {deepLink.label}
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}