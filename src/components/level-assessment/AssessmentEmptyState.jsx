import React from "react";
import { Type } from "lucide-react";

/**
 * 문제 데이터가 없을 때 표시하는 안전한 빈 상태.
 * 입력창이나 제출 버튼을 활성화하지 않음.
 */
export default function AssessmentEmptyState({ message = undefined }) {
  const defaultMessage = "레벨테스트 문제가 아직 등록되지 않았습니다.";
  const displayMessage = message || defaultMessage;

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-6 py-16 text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
        <Type className="h-7 w-7 text-slate-400" />
      </div>
      <p className="max-w-sm text-sm font-medium text-slate-600">
        {displayMessage}
      </p>
      <p className="mt-2 text-xs text-slate-400">
        문제은행 준비 후 이용할 수 있습니다.
      </p>
    </div>
  );
}