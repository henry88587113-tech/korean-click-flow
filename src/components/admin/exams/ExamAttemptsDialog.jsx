import React, { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getAdminExamAttempts } from "@/services/examService";

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("ko-KR", { dateStyle: "short", timeStyle: "short" });
}

const STATUS_META = {
  in_progress: { label: "응시중", className: "border-amber-200 bg-amber-50 text-amber-600" },
  submitted: { label: "제출완료", className: "border-blue-200 bg-blue-50 text-blue-600" },
  graded: { label: "채점완료", className: "border-emerald-200 bg-emerald-50 text-emerald-600" },
  abandoned: { label: "중단", className: "border-slate-200 bg-slate-100 text-slate-500" },
};

// 관리자 — 시험별 응시 이력 및 평균 점수.
export default function ExamAttemptsDialog({ open, onOpenChange, exam }) {
  const [attempts, setAttempts] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !exam?.id) return undefined;
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getAdminExamAttempts(exam.id);
        if (!alive) return;
        setAttempts(data?.attempts || []);
        setSummary(data?.summary || null);
      } catch (e) {
        if (alive) setError(e?.response?.data?.error || "응시 이력을 불러오지 못했습니다.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, exam?.id]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>응시 이력</DialogTitle>
          <DialogDescription>{exam?.title}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-500">총 응시</p>
                <p className="mt-0.5 text-lg font-bold text-slate-800">{summary?.total || 0}건</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-500">채점 완료</p>
                <p className="mt-0.5 text-lg font-bold text-slate-800">{summary?.graded || 0}건</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 text-center">
                <p className="text-xs text-slate-500">평균 점수</p>
                <p className="mt-0.5 text-lg font-bold text-blue-600">{summary?.avg_score || 0}점</p>
              </div>
            </div>

            {attempts.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                아직 응시 기록이 없습니다.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {attempts.map((attempt) => {
                  const meta = STATUS_META[attempt.status] || STATUS_META.submitted;
                  return (
                    <div key={attempt.id} className="flex flex-wrap items-center gap-2 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">
                          {attempt.owner_name || attempt.owner_email || "(이름 없음)"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          응시 {formatDateTime(attempt.started_at)} · v{attempt.exam_version}
                        </p>
                      </div>
                      <Badge variant="outline" className={meta.className}>
                        {meta.label}
                      </Badge>
                      <p className="w-24 text-right text-xs font-semibold text-slate-700">
                        {attempt.total_score}/{attempt.max_score}점
                        <span className="ml-1 text-slate-400">({attempt.score_percent}%)</span>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}