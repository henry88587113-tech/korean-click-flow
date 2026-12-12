import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ArrowRight, Gift, Loader2, ShieldCheck } from "lucide-react";
import { getExamTrialStatus } from "@/services/examTrialService";
import { trialPath } from "@/lib/examTrial";

// 시험 소개 페이지의 무료 체험 진입점(비회원 기본 동선).
// 공유 링크로 들어온 방문자가 회원가입 없이 바로 그 시험의 실제 문제지로 응시하도록
// 소개 페이지에서 가장 큰 버튼으로 노출한다. 관리자 공개 허용 시험만 시작할 수 있다.
export default function ExamTrialCta({ examId, exam = null, className = "" }) {
  const [state, setState] = useState({ loading: true, available: false, intro: "", count: 0 });

  useEffect(() => {
    let alive = true;
    setState((prev) => ({ ...prev, loading: true }));
    getExamTrialStatus(examId)
      .then((data) => {
        if (!alive) return;
        setState({
          loading: false,
          available: data?.ok === true && data?.available === true,
          intro: data?.trial?.intro_text || "",
          count: Number(data?.trial?.question_count) || 0,
        });
      })
      .catch(() => {
        if (alive) setState({ loading: false, available: false, intro: "", count: 0 });
      });
    return () => {
      alive = false;
    };
  }, [examId]);

  const count = Number(exam?.question_count) || state.count || 0;
  const meta = [
    count > 0 ? `${count}문항` : "",
    exam?.total_score ? `${exam.total_score}점` : "",
    exam?.duration_minutes ? `${exam.duration_minutes}분` : "시간 무제한",
  ].filter(Boolean);

  return (
    <div className={`rounded-2xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5 ${className}`}>
      <p className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-800">
        <Gift className="h-4 w-4" />
        회원가입 없이 무료 시험
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {meta.map((item) => (
          <span
            key={item}
            className="rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-blue-700"
          >
            {item}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-blue-900/70">
        {state.intro ||
          "실제 시험 문제지와 답안지로 1회 응시하고, 제출하면 자동 채점된 점수와 정답률을 바로 확인할 수 있습니다."}
      </p>

      <div className="mt-3">
        {state.loading ? (
          <Button
            disabled
            className="h-14 w-full rounded-xl bg-blue-600 text-base font-bold text-white"
          >
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            체험 준비 확인 중
          </Button>
        ) : state.available ? (
          <Button
            asChild
            className="h-14 w-full rounded-xl bg-blue-600 text-base font-bold text-white shadow-sm hover:bg-blue-700"
          >
            <Link to={trialPath(examId)}>
              무료 시험 시작하기
              <ArrowRight className="ml-1.5 h-5 w-5" />
            </Link>
          </Button>
        ) : (
          <Button
            disabled
            variant="outline"
            className="h-14 w-full rounded-xl border-blue-200 bg-white text-base font-bold text-slate-500"
          >
            무료 체험 준비 중
          </Button>
        )}
      </div>

      {state.available ? (
        <p className="mt-2 text-center text-[11px] text-blue-900/60">
          회원가입 없이 바로 시작 · 1회 응시 · 제출 즉시 자동 채점
        </p>
      ) : state.loading ? null : (
        <p className="mt-2 inline-flex items-start gap-1 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          이 시험은 아직 무료 체험이 열리지 않았습니다. 회원가입 후 정식으로 응시할 수 있습니다.
        </p>
      )}
    </div>
  );
}