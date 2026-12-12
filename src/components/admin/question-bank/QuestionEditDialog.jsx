import React, { useEffect, useState } from "react";
import { Loader2, AlertCircle, ShieldCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { getQuestionDetail, reviseQuestion } from "@/services/questionMaterialService";
import { toast } from "sonner";

const GAME_LABEL = {
  typing: "일반 타이핑",
  verb_typing: "동사 타이핑",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 순서",
  tikitaka: "티키타카",
  listening: "듣기",
  listening_dictation: "듣기 받아쓰기",
  wrong_sentence: "맞는 문장·틀린 문장 찾기",
};
const LANGUAGE_LABEL = { korean: "한국어", english: "영어" };
const DIFFICULTY_LABEL = { beginner: "초급자", intermediate: "중급자", advanced: "고급자" };

const EMPTY = {
  question: "", answer: "", wrong1: "", wrong2: "", wrong3: "",
  meaning: "", pronunciation: "", example: "", exampleTranslation: "", hint: "", isActive: true,
};

export default function QuestionEditDialog({ open, onOpenChange, questionRevisionKey, batch, onSaved }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [step, setStep] = useState("form");
  const [saving, setSaving] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!open || !questionRevisionKey) return;
    setStep("form");
    setError(null);
    setReason("");
    setForm(EMPTY);
    setDetail(null);
    setLoading(true);
    (async () => {
      try {
        const result = await getQuestionDetail({ questionRevisionKey });
        if (!result?.ok || !result.question) throw new Error(result?.error || "load_failed");
        const q = result.question;
        setDetail(q);
        setForm({
          question: q.question || "",
          answer: q.answer || "",
          wrong1: q.wrong1 || "",
          wrong2: q.wrong2 || "",
          wrong3: q.wrong3 || "",
          meaning: q.meaning || "",
          pronunciation: q.pronunciation || "",
          example: q.example || "",
          exampleTranslation: q.exampleTranslation || "",
          hint: q.hint || "",
          isActive: q.status === "published",
        });
      } catch (e) {
        toast.error(`문제를 불러오지 못했습니다: ${e?.message || "오류"}`);
        onOpenChange(false);
      } finally {
        setLoading(false);
      }
    })();
  }, [open, questionRevisionKey, onOpenChange]);

  const gameType = detail?.gameType || "";
  const showWrongs = gameType === "fill_blank" || gameType === "tikitaka" || gameType === "listening";
  const showExample = gameType === "fill_blank" || gameType === "tikitaka";

  const set = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target ? e.target.value : e }));

  const handleConfirm = () => {
    setError(null);
    if (!form.question.trim() || !form.answer.trim()) {
      setError("question과 answer는 필수입니다.");
      return;
    }
    if (!reason.trim()) {
      setError("수정 이유를 입력해 주세요.");
      return;
    }
    setStep("confirm");
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const result = await reviseQuestion({
        questionRevisionKey,
        question: form.question,
        answer: form.answer,
        wrong1: form.wrong1,
        wrong2: form.wrong2,
        wrong3: form.wrong3,
        meaning: form.meaning,
        pronunciation: form.pronunciation,
        example: form.example,
        exampleTranslation: form.exampleTranslation,
        hint: form.hint,
        isActive: form.isActive,
        reason: reason.trim(),
      });
      if (!result?.ok) {
        const errs = Array.isArray(result?.errors) && result.errors.length > 0 ? result.errors.join(", ") : result?.error || "save_failed";
        throw new Error(errs);
      }
      toast.success(`새 revision v${result.newRevision}을 생성했습니다. (상태: ${result.newStatus === "published" ? "게시" : "초안"})`);
      onSaved?.();
      onOpenChange(false);
    } catch (e) {
      setError(e?.message || "저장에 실패했습니다.");
      setStep("form");
    } finally {
      setSaving(false);
    }
  };

  const ReadOnlyField = ({ label, value }) => (
    <div>
      <Label className="text-xs text-slate-500">{label}</Label>
      <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 break-keep">{value || "-"}</div>
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !saving) onOpenChange(v); }}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-blue-600" /> 문제 수정</DialogTitle>
          <DialogDescription>
            저장 시 새 revision이 생성되고 기존 문제는 retired 보존됩니다. 과거 학습 기록은 변경되지 않습니다.
          </DialogDescription>
        </DialogHeader>

        {loading || !detail ? (
          <div className="flex min-h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-blue-600" /></div>
        ) : step === "form" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <ReadOnlyField label="question_code" value={detail.questionCode} />
              <ReadOnlyField label="현재 버전" value={`v${detail.revision}`} />
              <ReadOnlyField label="게임" value={GAME_LABEL[gameType] || gameType} />
              <ReadOnlyField label="언어 · 난이도" value={`${LANGUAGE_LABEL[detail.language] || detail.language} · ${DIFFICULTY_LABEL[detail.difficulty] || detail.difficulty}`} />
              <ReadOnlyField label="source_batch_code" value={detail.sourceBatchCode} />
              <ReadOnlyField label="원본 파일" value={batch?.original_file_name || "-"} />
            </div>

            <div>
              <Label>question</Label>
              <Input value={form.question} onChange={set("question")} className="mt-2" />
            </div>
            <div>
              <Label>answer</Label>
              <Input value={form.answer} onChange={set("answer")} className="mt-2" />
            </div>

            {showWrongs && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div><Label>오답 1</Label><Input value={form.wrong1} onChange={set("wrong1")} className="mt-2" /></div>
                <div><Label>오답 2</Label><Input value={form.wrong2} onChange={set("wrong2")} className="mt-2" /></div>
                <div><Label>오답 3</Label><Input value={form.wrong3} onChange={set("wrong3")} className="mt-2" /></div>
              </div>
            )}

            <div>
              <Label>meaning (영어 뜻)</Label>
              <Input value={form.meaning} onChange={set("meaning")} className="mt-2" />
            </div>
            <div>
              <Label>pronunciation</Label>
              <Input value={form.pronunciation} onChange={set("pronunciation")} className="mt-2" />
            </div>
            {showExample && (
              <>
                <div><Label>example</Label><Input value={form.example} onChange={set("example")} className="mt-2" /></div>
                <div><Label>example_translation</Label><Input value={form.exampleTranslation} onChange={set("exampleTranslation")} className="mt-2" /></div>
              </>
            )}
            <div>
              <Label>hint</Label>
              <Input value={form.hint} onChange={set("hint")} className="mt-2" />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3">
              <div>
                <Label>활성(is_active)</Label>
                <p className="mt-1 text-xs text-slate-500">체크 해제 시 새 revision이 초안(draft)으로 저장됩니다.</p>
              </div>
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm((p) => ({ ...p, isActive: v }))} />
            </div>

            <div>
              <Label>수정 이유 (필수)</Label>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="예: 외국인 초급 학습자에게 자연스러운 표현으로 교정"
                className="mt-2 min-h-[80px]"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                <AlertCircle className="h-4 w-4" /> {error}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
              <Button onClick={handleConfirm} disabled={saving} className="rounded-xl bg-blue-600 hover:bg-blue-700">수정 확인</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-700">수정 전</h3>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex gap-2"><dt className="w-20 text-slate-500">question</dt><dd className="flex-1 break-keep text-slate-700">{detail.question || "-"}</dd></div>
                <div className="flex gap-2"><dt className="w-20 text-slate-500">answer</dt><dd className="flex-1 break-keep text-slate-700">{detail.answer || "-"}</dd></div>
                <div className="flex gap-2"><dt className="w-20 text-slate-500">meaning</dt><dd className="flex-1 break-keep text-slate-700">{detail.meaning || "-"}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <h3 className="text-sm font-bold text-blue-700">수정 후</h3>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex gap-2"><dt className="w-20 text-blue-600">question</dt><dd className="flex-1 break-keep font-medium text-slate-800">{form.question || "-"}</dd></div>
                <div className="flex gap-2"><dt className="w-20 text-blue-600">answer</dt><dd className="flex-1 break-keep font-medium text-slate-800">{form.answer || "-"}</dd></div>
                <div className="flex gap-2"><dt className="w-20 text-blue-600">meaning</dt><dd className="flex-1 break-keep font-medium text-slate-800">{form.meaning || "-"}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <Label className="text-xs text-slate-500">수정 이유</Label>
              <p className="mt-1 text-sm text-slate-700 break-keep">{reason || "-"}</p>
            </div>
            {error && (
              <div className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                <AlertCircle className="h-4 w-4" /> {error}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setStep("form")} disabled={saving}>이전</Button>
              <Button onClick={handleSave} disabled={saving} className="rounded-xl bg-blue-600 hover:bg-blue-700">
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                새 revision 저장
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}