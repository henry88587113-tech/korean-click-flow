import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Lock } from "lucide-react";
import { buildQuestionPayload, findDuplicateUrls } from "@/lib/imageWordBatchUtils";

export default function ImageWordDryRunDialog({ open, onOpenChange, reviewedItems, settings }) {
  const items = reviewedItems || [];
  const expectedQB = items.length;
  const expectedQS = items.length > 0 ? 1 : 0;
  const expectedBatch = items.length > 0 ? 1 : 0;
  const dupUrls = findDuplicateUrls(items.map((i) => i.url));
  const firstPayload = items[0] ? buildQuestionPayload(items[0], settings) : null;

  return (
    <Dialog open={open} onOpenChange={(v) => onOpenChange(v)}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" /> 저장 전 Dry Run
          </DialogTitle>
          <DialogDescription>
            검수 완료 항목만 저장 대상입니다. 실제 저장은 이번 단계에서 실행되지 않습니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <Stat label="예상 QuestionBank" value={expectedQB} tone="text-blue-700" />
            <Stat label="예상 QuestionSet" value={expectedQS} tone="text-emerald-700" />
            <Stat label="예상 QuestionMaterialBatch" value={expectedBatch} tone="text-violet-700" />
          </div>

          {dupUrls.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-semibold text-red-700">URL 중복 감지 ({dupUrls.length}건)</p>
              <ul className="mt-1 space-y-0.5 text-xs text-red-600">
                {dupUrls.map((u) => (
                  <li key={u} className="break-all">{u}</li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-red-600">중복 URL과 content_hash 중복은 실제 저장 시 백엔드에서 차단됩니다.</p>
            </div>
          )}

          {firstPayload && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-600">첫 항목 payload 미리보기</p>
              <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-700">
{JSON.stringify(
  {
    game_type: "image_word_discovery",
    public_payload: firstPayload.publicPayload,
    secret_answer_payload: firstPayload.secretPayload,
  },
  null,
  2
)}
              </pre>
            </div>
          )}

          {items.length === 0 && (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500">
              검수 완료된 항목이 없습니다. 각 이미지 카드에서 “검수 완료”를 체크해 주세요.
            </p>
          )}

          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <p className="text-xs text-slate-600">실제 저장은 이번 단계에서 비활성화되어 있습니다. 저장 실행 버튼은 잠겨 있습니다.</p>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>닫기</Button>
            <Button disabled className="rounded-xl bg-slate-300 text-slate-500">
              <Lock className="mr-2 h-4 w-4" /> 저장 실행 (비활성화)
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${tone}`}>{value}</p>
    </div>
  );
}