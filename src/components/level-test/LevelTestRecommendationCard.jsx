import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  ClipboardList,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { base44 } from "@/api/base44Client";
import { getLevelTestRecommendation } from "@/services/examService";

// 나의 한국어 레벨테스트 — 자동 레벨 판정 결과 표시.
// 판정은 서버(getLevelTestRecommendation → shared/levelTestDecision.ts)가 계산하고,
// 이 컴포넌트는 그 결과만 보여 준다(점수 기준·판정 규칙은 여기서 계산하지 않는다).
const STATUS_META = {
  no_diagnostic: { label: "공통 진단 전", className: "border-slate-200 bg-slate-100 text-slate-600" },
  need_exam: { label: "응시 필요", className: "border-blue-200 bg-blue-50 text-blue-600" },
  need_more: { label: "추가 확인 필요", className: "border-amber-200 bg-amber-50 text-amber-700" },
  confirmed: { label: "레벨 확정", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
};

const PATH_META = {
  promote: { label: "상위 확인", className: "bg-blue-50 text-blue-700" },
  hold: { label: "유지", className: "bg-emerald-50 text-emerald-700" },
  demote: { label: "하위 확인", className: "bg-amber-50 text-amber-700" },
  not_taken: { label: "미응시", className: "bg-slate-100 text-slate-500" },
};

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

export default function LevelTestRecommendationCard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [guest, setGuest] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(false);
    (async () => {
      const loggedIn = await base44.auth.isAuthenticated().catch(() => false);
      if (!alive) return;
      if (!loggedIn) {
        setGuest(true);
        setLoading(false);
        return;
      }
      setGuest(false);
      try {
        const res = await getLevelTestRecommendation();
        if (!alive) return;
        if (res?.ok === false) setError(true);
        else setData(res);
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [retry]);

  if (guest) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm font-semibold text-slate-700">로그인하면 자동 레벨 판정을 확인할 수 있습니다.</p>
        <p className="mt-1 text-xs text-slate-500">
          공통 진단 결과를 기준으로 다음 시험과 추천 교재를 안내합니다.
        </p>
        <Link
          to="/login"
          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
        >
          로그인 <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mt-4 flex justify-center rounded-2xl border border-slate-200 bg-white py-8">
        <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
      </div>
    );
  }

  if (error || !data?.decision) {
    return (
      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm font-semibold text-slate-700">자동 레벨 판정을 불러오지 못했습니다.</p>
        <button
          onClick={() => setRetry((n) => n + 1)}
          className="mt-3 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          다시 시도
        </button>
      </div>
    );
  }

  const decision = data.decision;
  const textbooks = data.recommendedTextbooks || [];
  const meta = STATUS_META[decision.status] || STATUS_META.need_more;
  const diag = decision.diagnostic || {};
  const policy = decision.policy || {};
  const history = [...(decision.history || [])].reverse().slice(0, 5);

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-500" />
          <h2 className="text-sm font-bold text-slate-800">자동 레벨 판정</h2>
          <Badge variant="outline" className={meta.className}>
            {meta.label}
          </Badge>
        </div>
        <span className="text-[11px] text-slate-400">기준 {decision.policyVersion}</span>
      </div>

      {/* 최초 진단 → 최근 진단 */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-[11px] font-semibold text-slate-500">최초 진단</p>
          <p className="mt-0.5 text-sm font-bold text-slate-800">
            {diag.first ? `${Math.round(diag.first.scorePercent)}점` : "미응시"}
          </p>
          <p className="text-[11px] text-slate-400">{diag.first ? fmtDate(diag.first.finishedAt) : "-"}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-[11px] font-semibold text-slate-500">최근 진단</p>
          <p className="mt-0.5 text-sm font-bold text-slate-800">
            {diag.latest ? `${Math.round(diag.latest.scorePercent)}점` : "미응시"}
            {diag.change !== null && diag.change !== undefined ? (
              <span className={diag.change >= 0 ? "ml-1 text-xs text-emerald-600" : "ml-1 text-xs text-red-500"}>
                ({diag.change > 0 ? "+" : ""}
                {diag.change})
              </span>
            ) : null}
          </p>
          <p className="text-[11px] text-slate-400">{diag.latest ? fmtDate(diag.latest.finishedAt) : "-"}</p>
        </div>
        <div className="rounded-xl bg-indigo-50 p-3">
          <p className="text-[11px] font-semibold text-indigo-600">최종 추천 레벨</p>
          <p className="mt-0.5 text-sm font-bold text-indigo-800">
            {decision.confirmed
              ? decision.confirmedLevelLabel
              : decision.recommendedLevelLabel
                ? `${decision.recommendedLevelLabel} (미확정)`
                : "미정"}
          </p>
          <p className="text-[11px] text-indigo-500">
            {diag.startLevelLabel ? `첫 본시험 시작 레벨 ${diag.startLevelLabel}` : "공통 진단 결과 없음"}
          </p>
        </div>
      </div>

      <p className="mt-3 break-keep text-xs leading-relaxed text-slate-600">{decision.note}</p>

      {/* 다음 추천 시험 */}
      {decision.nextExam ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-blue-800">
              추천 시험 · {decision.nextExam.levelLabel} {decision.nextExam.setLabel}세트
            </p>
            <p className="mt-0.5 text-[11px] text-blue-600">
              {decision.nextExam.reason}
              {decision.nextExam.questionCount ? ` · ${decision.nextExam.questionCount}문항` : ""}
              {decision.nextExam.durationMinutes ? ` · ${decision.nextExam.durationMinutes}분` : ""}
              {decision.confirmed ? " · 확정 후 권장" : ""}
            </p>
          </div>
          <Link
            to={`/korean-exams/${decision.nextExam.examId}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
          >
            응시하기 <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : null}

      {/* 판정 경로 */}
      {decision.path?.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {decision.path.map((step, index) => {
            const pm = PATH_META[step.status] || PATH_META.not_taken;
            return (
              <span
                key={`${step.levelCode}-${step.setLabel || "none"}-${index}`}
                className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${pm.className}`}
              >
                {step.levelLabel}
                {step.setLabel ? ` ${step.setLabel}` : ""} {step.scorePercent === null ? "" : `${Math.round(step.scorePercent)}점`}
                <span className="ml-1 font-normal opacity-80">{pm.label}</span>
              </span>
            );
          })}
        </div>
      ) : null}

      {/* 응시 이력 */}
      {history.length ? (
        <div className="mt-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
            <ClipboardList className="h-3.5 w-3.5" /> 레벨테스트 응시 이력 (최근 {history.length}건 · 테스트 응시 제외)
          </p>
          <div className="mt-1.5 space-y-1">
            {history.map((row) => (
              <div key={row.id || `${row.label}-${row.finishedAt}`} className="flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate text-slate-700">{row.label}</span>
                <span className="shrink-0 font-semibold text-slate-600">{Math.round(row.scorePercent)}점</span>
                <span className="shrink-0 text-slate-400">{fmtDate(row.finishedAt)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* 추천 교재 — 기존 교재 중 수준이 맞는 것만 */}
      <div className="mt-4">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <BookOpen className="h-3.5 w-3.5" /> 추천 교재
          {decision.recommendedLevelLabel ? ` (${decision.recommendedLevelLabel} 수준)` : ""}
        </p>
        {textbooks.length ? (
          <div className="mt-1.5 space-y-1">
            {textbooks.map((book) =>
              book.slug ? (
                <Link
                  key={book.id}
                  to={`/textbooks/${book.slug}/read`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                >
                  <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{book.title}</span>
                  <span className="shrink-0 text-[11px] text-slate-400">{book.levelLabel || book.level}</span>
                  <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-blue-400" />
                </Link>
              ) : (
                <p key={book.id} className="px-2 py-1.5 text-xs text-slate-600">
                  {book.title}
                </p>
              )
            )}
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-slate-400">
            {decision.recommendedLevelLabel
              ? "이 수준으로 등록된 교재가 없습니다."
              : "레벨이 판정되면 수준에 맞는 교재를 보여 줍니다."}
          </p>
        )}
      </div>

      <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
        <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
        <span className="break-keep">
          판정 기준: 세트 {policy.promoteAt}점 이상 → 상위 레벨 확인 · {policy.holdAt}~
          {(policy.promoteAt || 0) - 1}점 → 현재 레벨 유지 · {policy.holdAt - 1}점 이하 → 하위 레벨 확인 · 경계 ±
          {policy.boundaryMargin}점은 B세트 추가 확인. 공통 진단만으로는 최종 레벨을 확정하지 않으며, 확인 시험이
          미등록이면 '추가 확인 필요'로 표시합니다.
        </span>
      </p>
    </div>
  );
}