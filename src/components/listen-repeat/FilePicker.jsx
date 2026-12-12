import React, { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Upload } from "lucide-react";

// F-1 파일 선택. 파일은 브라우저 메모리에서만 처리(서버 저장 금지).
export default function FilePicker({ onFiles, disabled }) {
  const inputRef = useRef(null);

  const handleChange = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = ""; // 같은 파일 재선택 가능하도록 초기화
    if (files.length) onFiles(files);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.pdf"
        multiple
        className="hidden"
        onChange={handleChange}
        aria-label="학습 자료 파일 선택"
      />
      <div className="flex flex-col items-center gap-3 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <Upload className="h-6 w-6" aria-hidden="true" />
        </div>
        <div>
          <p className="text-base font-semibold text-slate-800">학습 자료를 선택하세요</p>
          <p className="mt-1 text-sm text-slate-500">
            JPG·JPEG·PNG·PDF 최대 2개 파일 (PDF는 파일당 최대 2페이지)
          </p>
        </div>
        <Button
          size="lg"
          className="min-h-[44px] px-6"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          파일 선택
        </Button>
        <p className="text-xs leading-relaxed text-slate-400">
          선택한 파일은 서버에 저장되지 않고 현재 기기의 브라우저에서만 처리됩니다.
        </p>
      </div>
    </div>
  );
}