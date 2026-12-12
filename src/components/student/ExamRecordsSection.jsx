import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/AuthContext";
import { ClipboardList, RotateCcw, ChevronRight } from "lucide-react";

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });
}

const STATUS_META = {
  in_progress: { label: "응시중", className: "border-amber-200 bg-amber-50 text-amber-600" },
  submitted: { label: "제출완료", className: "border-blue-200 bg-blue-50 text-blue-600" },
  graded: { label: "채점완료", className: "border-emerald-200 bg-emerald-50 text-emerald-600" },
  abandoned: { label: "중단", className: "border-slate-200 bg-slate-100 text-slate-500" },
};

// 마이페이지 '나의 시험 기록' — 본인 응시 기록만 조회한다(RLS + owner 조건).
export default function ExamRecordsSection() {
  const { user } = useAuth();
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setFailed(false);
      try {
        const page = await base44.entities.ExamAttempt.filter(
          { owner_user_id: user.id },
          { sort: "-created_date", limit: 50 }
        );
        if (alive) setAttempts(page.items || []);
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <ClipboardList className="h-5 w-5 text-blue-600" />
          나의 시험 기록
        </h2>
        <Button asChild variant="outline" size="sm" className="rounded-xl border-slate-200">
          <Link to="/korean-exams">시험 보러 가기</Link>
        </Button>
      </div>

      {loading ? (
        <div className="mt-4 space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : failed ? (
        <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          시험 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
        </p>
      ) : attempts.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
          <p className="text-sm text-slate-500">아직 응시한 시험이 없습니다.</p>
          <p className="mt-1 text-xs text-slate-400">
            시험을 제출하면 점수와 문항별 결과가 이곳에 기록됩니다.
          </p>
        </div>
      ) : (
        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {attempts.map((attempt) => {
            const meta = STATUS_META[attempt.status] || STATUS_META.submitted;
            const isDone = attempt.status === "graded" || attempt.status === "submitted";
            const accuracy =
              Number(attempt.question_count) > 0
                ? Math.round((Number(attempt.correct_count || 0) / Number(attempt.question_count)) * 1000) / 10
                : 0;
            return (
              <div key={attempt.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={meta.className}>
                      {meta.label}
                    </Badge>
                    {attempt.is_test_attempt ? (
                      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
                        테스트
                      </Badge>
                    ) : null}
                    <span className="text-[11px] text-slate-400">v{attempt.exam_version || 1}</span>
                  </div>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-800">
                    {attempt.exam_title || "시험"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    응시 {formatDateTime(attempt.started_at || attempt.created_date)}
                    {isDone
                      ? ` · ${attempt.total_score || 0}/${attempt.max_score || 0}점 · 정답률 ${accuracy}%`
                      : " · 진행 중"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {isDone ? (
                    <Button
                      asChild
                      variant="outline"
                      size="sm"
                      className="rounded-xl border-slate-200 text-slate-600"
                    >
                      <Link to={`/korean-exams/${attempt.exam_id}/result/${attempt.id}`}>
                        상세 결과
                        <ChevronRight className="ml-1 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild size="sm" className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
                      <Link to={`/korean-exams/${attempt.exam_id}`}>
                        <RotateCcw className="mr-1 h-3.5 w-3.5" />
                        이어서 응시
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}