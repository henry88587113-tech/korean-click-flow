import React, { useState } from "react";
import { Upload, FileText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { previewAnswerCsv } from "@/lib/examAnswerCsv";

// 정답 CSV 업로드 + 저장 전 미리보기 (관리자 시험 등록 폼 전용)
// 규칙 검증은 저장 시 서버(manageExam)가 수행하고, 오류는 errors prop으로 표시한다.
export default function ExamCsvField({ csvText, onCsvChange, fileName, onFileNameChange, errors }) {
  const [preview, setPreview] = useState(null);

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onFileNameChange(file.name);
    onCsvChange(text);
    setPreview(previewAnswerCsv(text));
  };

  const clear = () => {
    onFileNameChange("");
    onCsvChange("");
    setPreview(null);
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
          <Upload className="h-4 w-4" />
          정답 CSV 업로드
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
        </label>
        {fileName ? (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
            <FileText className="h-3.5 w-3.5" />
            {fileName}
            <button type="button" onClick={clear} aria-label="CSV 제거">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ) : (
          <span className="text-xs text-slate-500">
            열 순서: 문항번호, 문항ID, 정답(1~4), 배점 [, 해설] [, 평가영역]
          </span>
        )}
      </div>

      {preview && preview.rows.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-600">
            미리보기 {preview.rows.length}문항 · 배점 합계 {preview.totalPoints}점
          </p>
          <div className="mt-2 max-h-40 overflow-auto rounded-lg bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-500">
                <tr>
                  <th className="px-2 py-1.5">번호</th>
                  <th className="px-2 py-1.5">문항ID</th>
                  <th className="px-2 py-1.5">정답</th>
                  <th className="px-2 py-1.5">배점</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 20).map((r, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="px-2 py-1">{r.question_number}</td>
                    <td className="px-2 py-1">{r.question_id}</td>
                    <td className="px-2 py-1">{r.correct_choice}</td>
                    <td className="px-2 py-1">{r.points}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {errors?.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3">
          <p className="text-xs font-bold text-red-700">등록 오류 {errors.length}건 — 저장이 차단되었습니다.</p>
          <ul className="mt-1.5 max-h-40 space-y-1 overflow-auto text-xs text-red-700">
            {errors.map((e, i) => (
              <li key={i}>
                {e.row ? `[${e.row}행] ` : ""}
                {e.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {csvText && !errors?.length && (
        <Button type="button" variant="ghost" size="sm" onClick={clear} className="text-xs text-slate-500">
          CSV 다시 선택
        </Button>
      )}
    </div>
  );
}