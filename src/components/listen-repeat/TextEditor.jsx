import React from "react";
import { Button } from "@/components/ui/button";

// F-1 추출 결과 편집. 학생이 OCR 결과를 자유롭게 수정할 수 있다.
export default function TextEditor({ value, onChange, onResplit, disabled }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-800">추출된 한국어</h2>
        <Button
          variant="outline"
          size="sm"
          className="min-h-[40px]"
          disabled={disabled}
          onClick={onResplit}
        >
          문장 다시 나누기
        </Button>
      </div>
      <textarea
        className="mt-3 min-h-[160px] w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="추출된 문장이 없으면 여기에 직접 입력할 수 있어요."
        aria-label="추출된 한국어 텍스트 편집"
      />
      <p className="mt-2 text-xs text-slate-400">
        OCR 결과는 틀릴 수 있어요. 직접 수정한 뒤 문장 다시 나누기를 눌러 주세요.
      </p>
    </div>
  );
}