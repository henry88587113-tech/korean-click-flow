import React, { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BookOpen, ArrowRight, X } from "lucide-react";
import { PRE_ASSESSMENT_NOTICE, PRE_ASSESSMENT_NOTICE_TITLE } from "@/lib/levelTestPreAssessment";

/**
 * 한글을 전혀 모르거나 읽을 수 없다고 답한 회원이 '레벨테스트 시작하기'를 눌렀을 때 보여 주는 안내 팝업.
 * - 한글 교재로 공부하기: 이미 등록된 '한국어 기초 알파벳 1권'으로 이동(신규 교재 생성 없음)
 * - 레벨테스트 계속하기: 등록된 공통 진단이 있으면 기존 시험 화면으로 이동, 없으면 미등록 안내
 * - 닫기: 팝업만 닫는다(응답은 그대로 저장된 상태)
 */
export default function LevelTestNotReadyDialog({
  open,
  onOpenChange,
  onStudyTextbook,
  onContinue,
  onClose,
  diagnosticRegistered = true,
}) {
  const [missing, setMissing] = useState(false);

  // 팝업을 다시 열 때 이전 '미등록 안내'가 남지 않도록 초기화한다.
  useEffect(() => {
    if (open) setMissing(false);
  }, [open]);

  function handleContinue() {
    if (!diagnosticRegistered) {
      setMissing(true);
      return;
    }
    setMissing(false);
    onContinue?.();
  }

  function handleClose() {
    if (onClose) onClose();
    else onOpenChange?.(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-800">
            {PRE_ASSESSMENT_NOTICE_TITLE}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-2 text-sm leading-relaxed text-slate-600">
              {PRE_ASSESSMENT_NOTICE.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </DialogDescription>
        </DialogHeader>

        {missing ? (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
            공통 진단 세트가 아직 등록되지 않았습니다. 관리자가 등록하면 응시할 수 있습니다.
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={onStudyTextbook}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
          >
            <BookOpen className="h-4 w-4" /> 한글 교재로 공부하기
          </button>
          <button
            type="button"
            onClick={handleContinue}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowRight className="h-4 w-4" /> 레벨테스트 계속하기
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" /> 닫기
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}