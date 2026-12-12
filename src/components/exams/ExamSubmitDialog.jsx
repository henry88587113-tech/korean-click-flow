import React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";

// 제출 전 확인 팝업. 미응답 문항이 있으면 경고를 함께 보여 준다.
export default function ExamSubmitDialog({
  open,
  onOpenChange,
  total,
  answeredCount,
  submitting,
  onConfirm,
}) {
  const unanswered = Math.max(0, total - answeredCount);

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>시험을 제출할까요?</DialogTitle>
          <DialogDescription>
            제출하면 서버에서 자동 채점되며, 이후 답안을 수정할 수 없습니다.
          </DialogDescription>
        </DialogHeader>

        <ul className="space-y-1.5 rounded-xl bg-slate-50 p-4 text-sm text-slate-700">
          <li>전체 문항: {total}문항</li>
          <li>응답한 문항: {answeredCount}문항</li>
          <li className={unanswered > 0 ? "font-semibold text-amber-600" : "text-slate-500"}>
            미응답 문항: {unanswered}문항 {unanswered > 0 ? "(0점 처리)" : ""}
          </li>
        </ul>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting} className="rounded-xl">
            계속 풀기
          </Button>
          <Button
            onClick={onConfirm}
            disabled={submitting}
            className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
          >
            {submitting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
            최종 제출
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}