import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Loader2, FileCheck2 } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import ExamCsvField from "@/components/admin/exams/ExamCsvField";
import {
  EXAM_STATUS_OPTIONS,
  EXAM_TYPE_OPTIONS,
  LEVEL_TEST_CODE_OPTIONS,
  LEVEL_TEST_SET_OPTIONS,
} from "@/components/exams/examLabels";
import {
  DIFFICULTY_LEVEL_OPTIONS,
  difficultyDetailOptions,
  isDetailOfLevel,
} from "@/components/exams/examDifficulty";
import { saveExam } from "@/services/examService";

const EMPTY = {
  title: "",
  round_label: "",
  exam_type: "mock",
  description: "",
  question_count: "",
  total_score: "",
  duration_minutes: "",
  status: "draft",
  sort_order: 0,
  pdf_file_uri: "",
  webzine_url: "",
  allow_retake: true,
  reveal_answers: false,
  is_level_test: false,
  level_code: "",
  set_label: "",
  difficulty_level: "",
  difficulty_detail: "",
};

const selectClass =
  "h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";

// 관리자 시험 등록/수정 폼. 정답 CSV는 서버 검증을 통과해야 저장된다.
export default function ExamFormDialog({ open, onOpenChange, exam, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [csvText, setCsvText] = useState("");
  const [csvName, setCsvName] = useState("");
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors([]);
    setCsvText("");
    setCsvName("");
    setForm(
      exam
        ? {
            ...EMPTY,
            ...exam,
            question_count: exam.question_count ?? "",
            total_score: exam.total_score ?? "",
            duration_minutes: exam.duration_minutes ?? "",
          }
        : EMPTY
    );
  }, [open, exam]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  // 상위 난이도를 바꾸면 세부 난이도가 그 레벨에 속하지 않을 때만 비운다.
  const setDifficultyLevel = (level) =>
    setForm((prev) => ({
      ...prev,
      difficulty_level: level,
      difficulty_detail: isDetailOfLevel(level, prev.difficulty_detail) ? prev.difficulty_detail : "",
    }));

  const handlePdf = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      setField("pdf_file_uri", file_uri);
      toast({ title: "PDF가 업로드되었습니다." });
    } catch (e) {
      toast({ title: "PDF 업로드에 실패했습니다.", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    setErrors([]);
    try {
      const data = await saveExam({
        exam: {
          id: exam?.id,
          ...form,
          // 문항 수·총점은 비워 두면 서버가 CSV에서 자동 계산한다(빈 값을 0점으로 보내지 않는다).
          question_count: form.question_count === "" ? null : Number(form.question_count),
          total_score: form.total_score === "" ? null : Number(form.total_score),
          duration_minutes: Number(form.duration_minutes) || 0,
          sort_order: Number(form.sort_order) || 0,
          allow_retake: form.allow_retake !== false,
          reveal_answers: form.reveal_answers === true,
        },
        csv_text: csvText,
      });
      if (data?.ok === false) {
        setErrors(data.errors || []);
        return;
      }
      toast({
        title: exam ? "시험이 수정되었습니다." : "시험이 등록되었습니다.",
        description: data?.version_bumped ? "문항이 변경되어 새 버전으로 저장되었습니다." : undefined,
      });
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      const body = e?.response?.data ?? e?.data;
      if (body && Array.isArray(body.errors) && body.errors.length > 0) {
        setErrors(body.errors);
      } else {
        setErrors([
          { row: null, message: body?.error || e.message || "저장에 실패했습니다." },
        ]);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{exam ? "시험 수정" : "새 시험 등록"}</DialogTitle>
          <DialogDescription>
            시험 정보와 정답 CSV를 등록합니다. 문항·배점이 바뀌면 시험 버전이 올라가 기존 성적은 유지됩니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="exam-title">시험명 *</Label>
              <Input
                id="exam-title"
                value={form.title}
                onChange={(e) => setField("title", e.target.value)}
                placeholder="예: 말문클릭 한국어 모의고사"
                className="mt-1 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="exam-round">회차</Label>
              <Input
                id="exam-round"
                value={form.round_label}
                onChange={(e) => setField("round_label", e.target.value)}
                placeholder="예: 1회"
                className="mt-1 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="exam-type">시험 유형</Label>
              <select
                id="exam-type"
                value={form.exam_type}
                onChange={(e) => setField("exam_type", e.target.value)}
                className={selectClass + " mt-1"}
              >
                {EXAM_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="exam-status">공개 상태</Label>
              <select
                id="exam-status"
                value={form.status}
                onChange={(e) => setField("status", e.target.value)}
                className={selectClass + " mt-1"}
              >
                {EXAM_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="exam-count">문항 수</Label>
              <Input
                id="exam-count"
                type="number"
                min="0"
                value={form.question_count}
                onChange={(e) => setField("question_count", e.target.value)}
                className="mt-1 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="exam-total">총점</Label>
              <Input
                id="exam-total"
                type="number"
                min="0"
                value={form.total_score}
                onChange={(e) => setField("total_score", e.target.value)}
                className="mt-1 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="exam-duration">응시 시간(분)</Label>
              <Input
                id="exam-duration"
                type="number"
                min="0"
                value={form.duration_minutes}
                onChange={(e) => setField("duration_minutes", e.target.value)}
                className="mt-1 rounded-xl"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                실제 제한시간으로 적용됩니다. 0이면 시간 제한 없이 운영되며, 시간이 종료되면 저장된
                답안으로 자동 제출·채점됩니다.
              </p>
            </div>
            <div>
              <Label htmlFor="exam-sort">정렬 순서</Label>
              <Input
                id="exam-sort"
                type="number"
                value={form.sort_order}
                onChange={(e) => setField("sort_order", e.target.value)}
                className="mt-1 rounded-xl"
              />
            </div>
          </div>

          {/* 레벨테스트 세트: 같은 시험 엔진을 쓰되 화면·결과 분류만 분리한다. */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-700">나의 한국어 레벨테스트 세트</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  켜면 레벨테스트 화면에만 표시되고 일반 시험보기 목록에서는 제외됩니다. 웹진·정답 CSV·응시·채점은
                  한국어 시험과 동일하게 동작합니다.
                </p>
              </div>
              <Switch
                checked={form.is_level_test === true}
                onCheckedChange={(v) => setField("is_level_test", v)}
                aria-label="레벨테스트 세트"
              />
            </div>
            {form.is_level_test === true && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div>
                  <Label htmlFor="exam-level-code">단계 *</Label>
                  <select
                    id="exam-level-code"
                    value={form.level_code || ""}
                    onChange={(e) => setField("level_code", e.target.value)}
                    className={selectClass + " mt-1"}
                  >
                    <option value="">선택</option>
                    {LEVEL_TEST_CODE_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="exam-set-label">세트</Label>
                  <select
                    id="exam-set-label"
                    value={form.set_label || ""}
                    onChange={(e) => setField("set_label", e.target.value)}
                    disabled={form.level_code === "diagnostic"}
                    className={selectClass + " mt-1 disabled:bg-slate-100 disabled:text-slate-400"}
                  >
                    <option value="">{form.level_code === "diagnostic" ? "공통 진단은 단일 세트" : "선택"}</option>
                    {LEVEL_TEST_SET_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 일반 시험 난이도 — 레벨테스트 단계와 별개. 값만 바꿔도 버전·정답·성적은 그대로다. */}
          {form.is_level_test !== true && (
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-sm font-semibold text-slate-700">시험 난이도</p>
              <p className="mt-0.5 text-xs text-slate-500">
                목록 카드와 시험 소개에 표시되는 학습 난이도입니다. 난이도만 바꾸면 시험 버전·정답
                CSV·기존 응시 성적은 변경되지 않습니다.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="exam-difficulty-level">상위 난이도</Label>
                  <select
                    id="exam-difficulty-level"
                    value={form.difficulty_level || ""}
                    onChange={(e) => setDifficultyLevel(e.target.value)}
                    className={selectClass + " mt-1"}
                  >
                    {DIFFICULTY_LEVEL_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor="exam-difficulty-detail">세부 난이도</Label>
                  <select
                    id="exam-difficulty-detail"
                    value={form.difficulty_detail || ""}
                    onChange={(e) => setField("difficulty_detail", e.target.value)}
                    disabled={!form.difficulty_level}
                    className={selectClass + " mt-1 disabled:bg-slate-100 disabled:text-slate-400"}
                  >
                    <option value="">선택</option>
                    {difficultyDetailOptions(form.difficulty_level).map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-700">재응시 허용</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  끄면 이미 제출한 학습자는 새 응시를 시작할 수 없습니다.
                </p>
              </div>
              <Switch
                checked={form.allow_retake !== false}
                onCheckedChange={(v) => setField("allow_retake", v)}
                aria-label="재응시 허용"
              />
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-700">정답·해설 공개</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  켜면 제출 후 결과 화면에서 정답과 해설을 보여 줍니다.
                </p>
              </div>
              <Switch
                checked={form.reveal_answers === true}
                onCheckedChange={(v) => setField("reveal_answers", v)}
                aria-label="정답 및 해설 공개"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="exam-desc">시험 안내</Label>
            <Textarea
              id="exam-desc"
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              rows={2}
              className="mt-1 rounded-xl"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>문제지 PDF</Label>
              <div className="mt-1 flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                  <FileCheck2 className="h-4 w-4" />
                  PDF 선택
                  <input type="file" accept="application/pdf" className="hidden" onChange={handlePdf} />
                </label>
                {uploading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                {form.pdf_file_uri && <span className="text-xs text-emerald-600">등록됨</span>}
              </div>
            </div>
            <div>
              <Label htmlFor="exam-webzine">웹진 URL</Label>
              <Input
                id="exam-webzine"
                value={form.webzine_url}
                onChange={(e) => setField("webzine_url", e.target.value)}
                placeholder="https://..."
                className="mt-1 rounded-xl"
              />
            </div>
          </div>

          <div>
            <Label>정답 CSV {exam ? "(변경할 때만 업로드)" : "*"}</Label>
            <div className="mt-1">
              <ExamCsvField
                csvText={csvText}
                onCsvChange={setCsvText}
                fileName={csvName}
                onFileNameChange={setCsvName}
                errors={errors}
              />
            </div>
          </div>

          {errors.some((e) => !e.row) && (
            <ul className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {errors
                .filter((e) => !e.row)
                .map((e, i) => (
                  <li key={i}>{e.message}</li>
                ))}
            </ul>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">
            취소
          </Button>
          <Button onClick={handleSubmit} disabled={saving} className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
            {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
            {exam ? "수정 저장" : "시험 등록"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}