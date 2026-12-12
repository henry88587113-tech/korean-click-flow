import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  Pencil,
  Search,
  RotateCcw,
  Eye,
  EyeOff,
  ClipboardList,
  History,
  FlaskConical,
} from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import ExamFormDialog from "@/components/admin/exams/ExamFormDialog";
import ExamAttemptsDialog from "@/components/admin/exams/ExamAttemptsDialog";
import ExamLevelBadge from "@/components/exams/ExamLevelBadge";
import { examHasDifficulty } from "@/components/exams/examDifficulty";
import {
  EXAM_STATUS_OPTIONS,
  examStatusMeta,
  examTypeLabel,
  levelTestLabel,
} from "@/components/exams/examLabels";
import { getAdminExamStats, listAllExamsForAdmin, setExamStatus } from "@/services/examService";

// 관리자 시험 관리 section (/admin → active="exams")
// - 시험 목록/검색, 등록·수정(정답 CSV 서버 검증), 공개/비활성화
// - 비공개(작성중·마감·비활성) 시험은 '테스트 응시'로 학습자와 동일한 응시 화면을 연습 실행한다.
//   테스트 응시 여부는 서버(startExamAttempt)가 관리자 권한을 재검증하며, 기록은 운영 지표에서 제외된다.
export default function ExamManagementSection() {
  const navigate = useNavigate();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [stats, setStats] = useState({});
  const [attemptsExam, setAttemptsExam] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setExams(await listAllExamsForAdmin());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
    // 운영 지표는 목록 표시를 막지 않도록 별도로 조회한다.
    try {
      setStats(await getAdminExamStats());
    } catch {
      setStats({});
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return exams;
    return exams.filter((e) =>
      [e.title, e.round_label, examTypeLabel(e.exam_type)].some((v) =>
        String(v || "").toLowerCase().includes(q)
      )
    );
  }, [exams, query]);

  const counts = useMemo(
    () => ({
      total: exams.length,
      published: exams.filter((e) => e.status === "published").length,
    }),
    [exams]
  );

  const changeStatus = async (exam, status) => {
    setBusyId(exam.id);
    try {
      await setExamStatus(exam.id, status);
      setExams((prev) => prev.map((e) => (e.id === exam.id ? { ...e, status } : e)));
      toast({ title: status === "published" ? "시험을 공개했습니다." : "시험 상태를 변경했습니다." });
    } catch (e) {
      toast({ title: "상태 변경에 실패했습니다.", description: e.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (exam) => {
    setEditing(exam);
    setDialogOpen(true);
  };

  return (
    <div className="space-y-4">
      <Card className="border-slate-200">
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-slate-800">
            <span className="flex items-center gap-2">
              <ClipboardList className="h-5 w-5 text-blue-600" />
              시험 관리
            </span>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">
                전체 {counts.total}
              </Badge>
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-600">
                공개 {counts.published}
              </Badge>
              <Button onClick={openCreate} className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
                <Plus className="mr-1.5 h-4 w-4" />
                새 시험 등록
              </Button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="시험명·회차·유형 검색"
                className="rounded-xl pl-9"
              />
            </div>
            <Button variant="outline" onClick={load} className="rounded-xl border-slate-200 text-slate-600">
              <RotateCcw className="mr-1.5 h-4 w-4" />
              새로고침
            </Button>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : failed ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">
              <p className="text-sm font-semibold text-red-700">시험 목록을 불러오지 못했습니다.</p>
              <Button variant="outline" onClick={load} className="mt-3 rounded-xl border-red-200 text-red-700">
                다시 시도
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center">
              <p className="text-sm text-slate-500">
                {exams.length === 0 ? "등록된 시험이 없습니다. 새 시험을 등록해 주세요." : "검색 결과가 없습니다."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {filtered.map((exam) => {
                const meta = examStatusMeta(exam.status);
                return (
                  <div key={exam.id} className="flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-600">
                          {examTypeLabel(exam.exam_type)}
                        </Badge>
                        <Badge variant="outline" className={meta.className}>
                          {meta.label}
                        </Badge>
                        {exam.is_level_test ? (
                          <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-600">
                            레벨테스트 · {levelTestLabel(exam.level_code, exam.set_label)}
                          </Badge>
                        ) : examHasDifficulty(exam) ? (
                          <ExamLevelBadge exam={exam} variant="detail" />
                        ) : (
                          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-400">
                            난이도 미지정
                          </Badge>
                        )}
                        {exam.round_label ? (
                          <span className="text-xs text-slate-500">{exam.round_label}</span>
                        ) : null}
                        <span className="text-xs text-slate-400">v{exam.current_version || 1}</span>
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold text-slate-800">{exam.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {exam.question_count || 0}문항 · {exam.total_score || 0}점
                        {exam.duration_minutes ? ` · ${exam.duration_minutes}분` : ""}
                        {exam.pdf_file_uri ? " · PDF 등록" : exam.webzine_url ? " · 웹진 등록" : " · 문제지 미등록"}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        응시 {stats[exam.id]?.attempts || 0}건 · 평균 {stats[exam.id]?.avg_score || 0}점 ·{" "}
                        {exam.allow_retake === false ? "재응시 불가" : "재응시 가능"} ·{" "}
                        {exam.reveal_answers ? "정답 공개" : "정답 비공개"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {exam.status !== "published" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => navigate(`/korean-exams/${exam.id}?test=1`)}
                          className="rounded-xl border-amber-200 text-amber-700"
                        >
                          <FlaskConical className="mr-1 h-3.5 w-3.5" />
                          테스트 응시
                        </Button>
                      ) : null}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setAttemptsExam(exam)}
                        className="rounded-xl border-slate-200 text-slate-600"
                      >
                        <History className="mr-1 h-3.5 w-3.5" />
                        이력
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEdit(exam)}
                        className="rounded-xl border-slate-200 text-slate-600"
                      >
                        <Pencil className="mr-1 h-3.5 w-3.5" />
                        수정
                      </Button>
                      {exam.status === "published" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === exam.id}
                          onClick={() => changeStatus(exam, "inactive")}
                          className="rounded-xl border-slate-200 text-slate-600"
                        >
                          <EyeOff className="mr-1 h-3.5 w-3.5" />
                          비활성화
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === exam.id}
                          onClick={() => changeStatus(exam, "published")}
                          className="rounded-xl border-emerald-200 text-emerald-700"
                        >
                          <Eye className="mr-1 h-3.5 w-3.5" />
                          공개
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="mt-4 text-xs text-slate-500">
            정답 CSV 검증: 문항 ID 중복 없음 · 정답 1~4 · 배점 0보다 큼 · 문제 번호 순서 · 문항 수/총점 일치.
            오류가 있으면 등록이 차단됩니다. 점수는 서버가 응시 시점 버전으로만 계산하므로, 문항·정답을
            수정해도 이미 제출된 성적은 유지됩니다. 상태값:{" "}
            {EXAM_STATUS_OPTIONS.map((o) => o.label).join(" / ")}.
          </p>
        </CardContent>
      </Card>

      <ExamFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        exam={editing}
        onSaved={load}
      />

      <ExamAttemptsDialog
        open={!!attemptsExam}
        onOpenChange={(open) => !open && setAttemptsExam(null)}
        exam={attemptsExam}
      />
    </div>
  );
}