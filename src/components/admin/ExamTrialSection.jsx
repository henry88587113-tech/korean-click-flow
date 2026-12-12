import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";
import { listAllExamsForAdmin } from "@/services/examService";
import { getExamTrialSetAdmin, getExamTrialStats } from "@/services/examTrialService";
import ExamTrialEditor from "@/components/admin/trial/ExamTrialEditor";
import ExamTrialStatsTable from "@/components/admin/trial/ExamTrialStatsTable";

// 관리자: 비회원 무료 체험 관리(시험별 5문항·공개 승인)와 전환 통계.
// 정식 시험 정답 CSV와는 분리된 체험 전용 문항만 다룬다(레벨테스트 제외).
export default function ExamTrialSection() {
  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState("");
  const [trial, setTrial] = useState(null);
  const [loadingExams, setLoadingExams] = useState(true);
  const [loadingTrial, setLoadingTrial] = useState(false);
  const [stats, setStats] = useState({ rows: [], totals: null });
  const [loadingStats, setLoadingStats] = useState(true);
  const [error, setError] = useState("");

  const regularExams = useMemo(
    () => (exams || []).filter((exam) => exam.is_level_test !== true),
    [exams]
  );
  const selectedExam = regularExams.find((exam) => exam.id === selectedExamId) || null;

  const loadStats = async () => {
    setLoadingStats(true);
    const res = await getExamTrialStats();
    setStats(res?.ok ? { rows: res.rows || [], totals: res.totals || null } : { rows: [], totals: null });
    setLoadingStats(false);
  };

  const loadTrial = async (examId) => {
    if (!examId) {
      setTrial(null);
      return;
    }
    setLoadingTrial(true);
    setError("");
    const res = await getExamTrialSetAdmin(examId);
    if (res?.ok) setTrial(res.trial);
    else {
      setTrial(null);
      setError(res?.error || "체험 설정을 불러오지 못했습니다.");
    }
    setLoadingTrial(false);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoadingExams(true);
      try {
        const list = await listAllExamsForAdmin();
        if (!alive) return;
        setExams(list);
        const first = (list || []).find((exam) => exam.is_level_test !== true);
        if (first) setSelectedExamId(first.id);
      } catch {
        if (alive) setError("시험 목록을 불러오지 못했습니다.");
      } finally {
        if (alive) setLoadingExams(false);
      }
    })();
    loadStats();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadTrial(selectedExamId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExamId]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          공유 링크로 들어온 비회원이 이 시험의 실제 문제지(웹진/PDF)로 전체 문항을 1회 응시할 수
          있도록 시험별 공개 여부를 관리합니다.
        </p>
        <Button
          variant="outline"
          onClick={loadStats}
          disabled={loadingStats}
          className="rounded-xl border-slate-200"
        >
          {loadingStats ? (
            <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-1.5 h-4 w-4" />
          )}
          통계 새로고침
        </Button>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">비회원 체험 시작·완료·가입 전환</h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            관리자 체험은 제외되고, 같은 방문자가 같은 날 다시 열어도 1건으로만 집계됩니다.
          </p>
        </div>
        {loadingStats ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
          </div>
        ) : (
          <ExamTrialStatsTable rows={stats.rows} totals={stats.totals} loading={loadingStats} />
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">무료 체험 공개 설정</h3>
          <select
            value={selectedExamId}
            onChange={(e) => setSelectedExamId(e.target.value)}
            className="max-w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-700"
          >
            {loadingExams ? <option value="">불러오는 중…</option> : null}
            {regularExams.map((exam) => (
              <option key={exam.id} value={exam.id}>
                {exam.title}
                {exam.round_label ? ` (${exam.round_label})` : ""} ·{" "}
                {exam.status === "published" ? "공개" : "비공개"}
              </option>
            ))}
          </select>
        </div>

        <div className="px-4 py-4">
          {!selectedExam ? (
            <p className="py-6 text-center text-xs text-slate-500">등록된 일반 시험이 없습니다.</p>
          ) : loadingTrial ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
            </div>
          ) : (
            <ExamTrialEditor
              exam={selectedExam}
              trial={trial}
              onSaved={() => {
                loadTrial(selectedExamId);
                loadStats();
              }}
            />
          )}
        </div>
      </section>
    </div>
  );
}