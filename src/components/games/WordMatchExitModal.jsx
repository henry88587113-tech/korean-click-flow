import React from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/**
 * 단어 매칭(word_match) 게임 이탈 확인 모달.
 * 뒤로가기/게임 끝내기 시점에 게임 기록이 저장되지 않음을 안내하고 확인을 받는다.
 */
export default function WordMatchExitModal({
  open,
  title,
  description,
  cancelLabel,
  confirmLabel,
  onConfirm,
  onCancel,
}) {
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onCancel?.(); }}>
      <DialogContent className="max-w-sm rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-slate-800">{title}</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-slate-600">
            {description}
          </DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" className="h-11 rounded-xl sm:min-w-[110px]" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button className="h-11 rounded-xl bg-blue-600 text-white hover:bg-blue-700 sm:min-w-[110px]" onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}