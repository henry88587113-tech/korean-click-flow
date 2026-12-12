import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Link } from "react-router-dom";
import {
  Star,
  IdCard,
  Target,
  ArrowRight,
  HelpCircle,
  Lock,
  Clock,
  CheckCircle2,
} from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

const STATUS_STYLES = {
  not_eligible: "bg-slate-100 text-slate-500 border-slate-200",
  gate_locked: "bg-slate-100 text-slate-500 border-slate-200",
  learning_in_progress: "bg-blue-50 text-blue-600 border-blue-200",
  eligible: "bg-emerald-50 text-emerald-600 border-emerald-200",
  application_submitted: "bg-amber-50 text-amber-600 border-amber-200",
  under_review: "bg-amber-50 text-amber-600 border-amber-200",
  issued: "bg-emerald-50 text-emerald-600 border-emerald-200",
  expired: "bg-red-50 text-red-600 border-red-200",
  revoked: "bg-slate-100 text-slate-500 border-slate-200",
};

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * 다음 추천 미션 계산.
 * 미완료 미션 중 우선순위(프로필 → 레벨평가 → 최근학습일 → 학습시간 → 게임 → 문제 →
 * 정확도/게임종류 → 실제학습일 → 가입기간 → 회원자격)에 따라 학생이 지금 실행 가능한 항목 선택.
 * 완료된 미션은 추천하지 않는다. 회원자격(gate)은 무조건 첫 번째로 고정하지 않는다.
 */
function computeNextMission(eligibility, ctx, t) {
  const reqs = (eligibility && eligibility.requirements) || [];
  const find = (k) => reqs.find((r) => r.key === k);
  const unmet = (k) => {
    const r = find(k);
    return !!r && !r.met;
  };
  const rem = (k) => {
    const r = find(k);
    if (!r) return 0;
    return Math.max(0, num(r.target) - num(r.current));
  };

  if (!ctx.englishName) return { label: t("p4.studentCard.next.englishName"), buttonLabel: t("p4.studentCard.next.profileBtn"), route: "/my-learning" };
  if (!ctx.countryCode) return { label: t("p4.studentCard.next.country"), buttonLabel: t("p4.studentCard.next.profileBtn"), route: "/my-learning" };
  if (unmet("profile")) return { label: t("p4.studentCard.next.profile"), buttonLabel: t("p4.studentCard.next.profileBtn"), route: "/my-learning" };
  if (unmet("level")) return { label: t("p4.studentCard.next.level"), buttonLabel: t("p4.studentCard.next.levelBtn"), route: "/level-test" };
  if (unmet("days30")) return { label: `${t("p4.studentCard.mission.days30Name")} ${rem("days30")}${t("p4.summary.days")} ${t("p4.mission.remaining", { count: "", unit: "" })}`, buttonLabel: t("p4.studentCard.next.learnBtn"), route: "/games" };
  if (unmet("seconds")) return { label: `${t("p4.studentCard.mission.secondsName")} ${rem("seconds")}${t("p2.common.unitMinutes")} ${t("p4.mission.remaining", { count: "", unit: "" })}`, buttonLabel: t("p4.studentCard.next.learnBtn"), route: "/games" };
  if (unmet("games")) return { label: `${t("p4.studentCard.mission.gamesName")} ${rem("games")}${t("p4.studentCard.times")} ${t("p4.mission.remaining", { count: "", unit: "" })}`, buttonLabel: t("p4.studentCard.next.gameBtn"), route: "/games" };
  if (unmet("questions")) return { label: `${t("p4.studentCard.mission.questionsName")} ${rem("questions")}${t("p4.summary.count")} ${t("p4.mission.remaining", { count: "", unit: "" })}`, buttonLabel: t("p4.studentCard.next.gameBtn"), route: "/games" };
  if (unmet("accuracy")) return { label: `${t("p4.studentCard.mission.accuracyName")} ${num(find("accuracy").target)}% ${t("p4.autoLevel.reach") || "→"}`, buttonLabel: t("p4.studentCard.next.learnBtn"), route: "/games" };
  if (unmet("recentAccuracy")) return { label: `${t("p4.studentCard.mission.recentAccuracyName")} ${num(find("recentAccuracy").target)}% ${t("p4.autoLevel.reach") || "→"}`, buttonLabel: t("p4.studentCard.next.learnBtn"), route: "/games" };
  if (unmet("gameTypes")) return { label: `${t("p4.studentCard.mission.gameTypesName")} ${rem("gameTypes")}${t("p4.mission.gamesCount")} ${t("p4.mission.remaining", { count: "", unit: "" })}`, buttonLabel: t("p4.studentCard.next.gameBtn"), route: "/games" };
  if (unmet("days180")) return { label: `${t("p4.studentCard.mission.days180Name")} ${rem("days180")}${t("p4.summary.days")}`, buttonLabel: t("p4.studentCard.next.learnBtn"), route: "/games" };
  if (unmet("signup")) return { label: `${t("p4.studentCard.mission.signupName")} ${rem("signup")}${t("p4.summary.days")}`, buttonLabel: null, route: null, kind: "time" };
  if (unmet("gate")) return { label: t("p4.studentCard.next.adminNeeded"), buttonLabel: null, route: null, kind: "membership" };
  return null;
}

/**
 * 현재 단계 계산. 완료 상태·신청 상태·남은 미션 종류 기반.
 */
function computeStage(status, eligibility, t) {
  switch (status) {
    case "issued":
      return t("p4.studentCard.stage.issued");
    case "under_review":
      return t("p4.studentCard.stage.underReview");
    case "application_submitted":
      return t("p4.studentCard.stage.submitted");
    case "eligible":
      return t("p4.studentCard.stage.eligible");
    case "expired":
      return t("p4.studentCard.stage.expired");
    case "revoked":
      return t("p4.studentCard.stage.revoked");
    case "not_eligible":
    case "gate_locked":
      return t("p4.studentCard.stage.checking");
    case "learning_in_progress": {
      const reqs = (eligibility && eligibility.requirements) || [];
      const find = (k) => reqs.find((r) => r.key === k);
      if (find("profile") && !find("profile").met) return t("p4.studentCard.stage.profilePrep");
      if (find("level") && !find("level").met) return t("p4.studentCard.stage.levelPrep");
      return t("p4.studentCard.stage.learningInProgress");
    }
    default:
      return t("p4.studentCard.stage.checking");
  }
}

/**
 * 예상 완료 기간 계산.
 * 시간 기반 조건(가입기간·학습일·학습시간·게임·문제)의 남은 최소 일수를 계산하고,
 * 모든 시간 기반 조건 중 가장 긴 남은 기간을 최소값으로 사용한다(시간 게이트 존중).
 * 신뢰할 수 없으면 안전 메시지로 표시.
 */
function computeEstimate(eligibility, allMet, t) {
  if (allMet) return { text: t("p4.studentCard.estimate.done"), tone: "done" };
  const reqs = (eligibility && eligibility.requirements) || [];
  const find = (k) => reqs.find((r) => r.key === k);
  const rem = (k) => {
    const r = find(k);
    if (!r || r.met) return 0;
    return Math.max(0, num(r.target) - num(r.current));
  };
  const caps = (eligibility && eligibility.dailyCaps) || { seconds: 5400, games: 10, questions: 100 };

  const signupMin = rem("signup");
  const days180Min = rem("days180");
  const days30Min = rem("days30");
  const secondsMinHours = rem("seconds");
  const secondsMinDays = secondsMinHours > 0 ? Math.ceil(secondsMinHours / (caps.seconds / 3600)) : 0;
  const gamesMinDays = Math.ceil(rem("games") / caps.games) || 0;
  const questionsMinDays = Math.ceil(rem("questions") / caps.questions) || 0;

  const learningMin = Math.max(days180Min, days30Min, secondsMinDays, gamesMinDays, questionsMinDays);
  const totalMin = Math.max(signupMin, learningMin);

  if (totalMin <= 0) return { text: t("p4.studentCard.estimate.noTime"), tone: "neutral" };
  if (signupMin >= learningMin && signupMin > 0) return { text: t("p4.studentCard.estimate.minDays", { count: signupMin }), tone: "info" };
  return { text: t("p4.studentCard.estimate.varies"), tone: "neutral" };
}

/**
 * 학생증 미션 게임형 진행 카드.
 * 엔진의 metCount/totalRequirements만 사용 — 별 개수·퍼센트 하드코딩 금지.
 * 자격 계산·신청·심사·발급 로직은 변경하지 않는다(표시 전용).
 */
export default function StudentCardProgressCard({
  eligibility,
  status,
  englishName,
  countryCode,
  canConfirm,
  onConfirm,
  onOpenDetail,
}) {
  const { t } = useI18n();
  const STATUS_LABELS = {
    not_eligible: t("p4.studentCard.status.notEligible"),
    gate_locked: t("p4.studentCard.status.gateLocked"),
    learning_in_progress: t("p4.studentCard.status.learningInProgress"),
    eligible: t("p4.studentCard.status.eligible"),
    application_submitted: t("p4.studentCard.status.applicationSubmitted"),
    under_review: t("p4.studentCard.status.underReview"),
    issued: t("p4.studentCard.status.issued"),
    expired: t("p4.studentCard.status.expired"),
    revoked: t("p4.studentCard.status.revoked"),
  };

  if (!eligibility || !eligibility.requirements) {
    return (
      <Card className="border-blue-100">
        <CardContent className="flex items-center gap-2 py-8 text-slate-400">
          <span className="text-sm">{t("p4.studentCard.loadingEligibility")}</span>
        </CardContent>
      </Card>
    );
  }

  const metCount = eligibility.metCount || 0;
  const total = eligibility.totalRequirements || 0;
  const pct = total ? Math.round((metCount / total) * 100) : 0;
  const allMet = total > 0 && metCount >= total;
  const stage = computeStage(status, eligibility, t);
  const next = computeNextMission(eligibility, { englishName, countryCode }, t);
  const estimate = computeEstimate(eligibility, allMet, t);
  const gateUnmet = !eligibility.gatePassed && status !== "not_eligible";
  const showApplyReady = allMet && status === "eligible";

  return (
    <Card className="border-blue-100">
      <CardContent className="space-y-4 p-5">
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <IdCard className="h-6 w-6 shrink-0 text-blue-600" />
            <h2 className="text-base font-bold text-slate-800">
              {showApplyReady ? t("p4.studentCard.applyReady") : `🪪 ${t("p4.studentCard.untilIssue")}`}
            </h2>
          </div>
          <Badge variant="outline" className={`shrink-0 ${STATUS_STYLES[status] || STATUS_STYLES.gate_locked}`}>
            {STATUS_LABELS[status] || status}
          </Badge>
        </div>

        {/* 별 진행률 — 완료 수만큼 활성, 총 개수는 엔진 totalRequirements */}
        <div className="flex flex-wrap gap-1" aria-label={`${t("p4.studentCard.missionProgress")} ${metCount} / ${total}`}>
          {Array.from({ length: total }).map((_, i) => (
            <Star
              key={i}
              className={
                i < metCount
                  ? "h-4 w-4 shrink-0 fill-amber-400 text-amber-400 sm:h-5 sm:w-5"
                  : "h-4 w-4 shrink-0 fill-slate-200 text-slate-200 sm:h-5 sm:w-5"
              }
            />
          ))}
        </div>

        {/* 진행률 바 */}
        <div>
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-slate-700">{t("p4.studentCard.progressLabel", { met: metCount, total })}</span>
            <span className="text-slate-500">{pct}%</span>
          </div>
          <Progress value={pct} className="mt-2 h-3 w-full" />
        </div>

        {/* 정보 3열(데스크톱) / 1열(모바일) */}
        {showApplyReady ? (
          <div className="rounded-xl bg-emerald-50 p-4 text-center">
            <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> {t("p4.studentCard.allComplete")}
            </p>
            <p className="mt-1 text-xs text-emerald-600">{t("p4.studentCard.confirmInfo")}</p>
            <Button onClick={onConfirm} disabled={!canConfirm} className="mt-3 h-11 min-h-[44px] w-full sm:w-auto">
              {t("p4.studentCard.confirmInfoTitle")}
            </Button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-xs font-medium text-slate-500">{t("p4.studentCard.currentStage")}</p>
              <p className="mt-1 text-sm font-semibold text-slate-800">{stage}</p>
            </div>
            <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
              <p className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Target className="h-3.5 w-3.5" /> {t("p4.studentCard.nextMission")}
              </p>
              {next ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-slate-800">{next.label}</p>
                  {next.route ? (
                    <Link
                      to={next.route}
                      className="mt-2 inline-flex h-11 min-h-[44px] w-full items-center justify-center gap-1 rounded-md bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 sm:w-auto"
                    >
                      {next.buttonLabel} <ArrowRight className="h-3 w-3" />
                    </Link>
                  ) : next.kind === "membership" ? (
                    <p className="mt-1 text-xs text-slate-500">{t("p4.studentCard.next.adminNeeded")}</p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">{t("p4.studentCard.next.autoFulfilled")}</p>
                  )}
                </>
              ) : (
                <p className="mt-1 text-sm font-semibold text-emerald-600">{t("p4.studentCard.next.allComplete")}</p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="flex items-center gap-1 text-xs font-medium text-slate-500">
                <Clock className="h-3.5 w-3.5" /> {t("p4.studentCard.expectedCompletion")}
              </p>
              <p
                className={`mt-1 text-sm font-semibold ${
                  estimate.tone === "done"
                    ? "text-emerald-600"
                    : estimate.tone === "info"
                    ? "text-blue-700"
                    : "text-slate-700"
                }`}
              >
                {estimate.text}
              </p>
            </div>
          </div>
        )}

        {/* 회원 자격 미충족 안내(게이트) — 학습 미션은 먼저 진행 가능 */}
        {gateUnmet && !showApplyReady && (
          <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span>{t("p4.studentCard.gateNote")}</span>
          </div>
        )}

        {/* 상세 기준 보기 Dialog 진입 버튼(기존 유지) */}
        <Button variant="outline" size="sm" onClick={onOpenDetail} className="h-9 min-h-[44px]">
          <HelpCircle className="me-1 h-4 w-4" />
          {t("p4.studentCard.viewCriteria")}
        </Button>
      </CardContent>
    </Card>
  );
}