import React from "react";

// 🎧 원문 textarea 미리보기 — 저장 전 문장 수와 순서를 번호 목록으로 확인.
export default function StepRawTextPreview({ sentences }) {
  if (!Array.isArray(sentences) || sentences.length === 0) return null;
  return (
    <ol className="mt-2 flex flex-col gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
      {sentences.map((sentence, i) => (
        <li key={i} className="break-keep">
          {i + 1}. {sentence}
        </li>
      ))}
    </ol>
  );
}