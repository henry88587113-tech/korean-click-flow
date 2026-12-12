import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { inspectVerbTypingCsvFile } from "@/lib/verbTypingCsvPreview";

/**
 * 동사 타이핑(verb_typing) CSV 읽기 전용 미리보기.
 * - 업로드·저장 버튼 없음. 오직 파일을 선택해 구조를 검사만 한다.
 * - Entity/Backend/Firebase 쓰기, 데이터 업로드, Publish를 수행하지 않는다.
 * - 기존 일반 typing 게임과 다른 게임에 영향을 주지 않는다.
 */
export default function VerbTypingCsvPreview() {
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [isInspecting, setIsInspecting] = useState(false);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((file) =>
      file.name.toLowerCase().endsWith(".csv")
    );
    if (files.length === 0) return;
    setIsInspecting(true);
    try {
      const inspected = [];
      for (const file of files) {
        inspected.push(await inspectVerbTypingCsvFile(file));
      }
      setItems(inspected);
    } finally {
      setIsInspecting(false);
    }
  };

  const removeItem = (index) => {
    setItems((previous) => previous.filter((_, i) => i !== index));
  };

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
          동사 타이핑 CSV 미리보기 (읽기 전용)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-sm text-slate-500">
          동사 타이핑(verb_typing) 샘플 CSV의 구조만 검사합니다. 이 영역은 업로드·저장하지 않으며 게임에 영향을 주지 않습니다.
        </p>

        <label
          className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/50 px-4 py-6 text-center transition hover:border-emerald-400 hover:bg-emerald-50"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            handleFiles(event.dataTransfer.files);
          }}
        >
          {isInspecting ? (
            <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
          ) : (
            <Upload className="h-8 w-8 text-emerald-600" />
          )}
          <span className="mt-3 text-sm font-bold text-slate-700">동사 타이핑 샘플 CSV를 끌어놓거나 클릭해서 선택하세요</span>
          <span className="mt-1 text-xs text-slate-500">여러 파일을 한 번에 검사할 수 있습니다. 저장은 수행되지 않습니다.</span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv"
            multiple
            className="sr-only"
            onChange={(event) => handleFiles(event.target.files)}
          />
        </label>

        {items.map((item, index) => (
          <div key={`${item.fileName}-${index}`} className="rounded-2xl border border-slate-200 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" />
                  <p className="truncate text-sm font-bold text-slate-800">{item.fileName}</p>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  총 {item.stats.totalRows}행 · 정상 {item.stats.validRows}행 · 오류 {item.stats.errorRows}행
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeItem(index)}
                aria-label={`${item.fileName} 제거`}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3">
              <Stat label="총 행 수" value={item.stats.totalRows} />
              <Stat label="정상 행 수" value={item.stats.validRows} tone="emerald" />
              <Stat label="오류 행 수" value={item.stats.errorRows} tone={item.stats.errorRows > 0 ? "red" : "slate"} />
            </div>

            {item.hasIntermediateAdvancedWarning && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  level_group이 intermediate_advanced인 행이 있습니다. 미리보기에서는 허용하지만, 실제 업로드 전에는 intermediate 또는 advanced 중 하나를 선택해야 합니다.
                </span>
              </div>
            )}

            {item.ok ? (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                구조 검사를 통과했습니다. 저장은 수행되지 않았습니다.
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="flex items-center gap-2 text-sm font-bold text-red-700">
                  <AlertTriangle className="h-4 w-4" /> 오류 {item.errors.length}개
                </p>
                <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-xs text-red-600">
                  {item.errors.slice(0, 30).map((error, errorIndex) => (
                    <li key={`${error.row}-${errorIndex}`}>
                      {error.row ? `${error.row}행: ` : ""}{error.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {item.rows.length > 0 && (
              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">행</th>
                      <th className="px-3 py-2">언어</th>
                      <th className="px-3 py-2">난이도</th>
                      <th className="px-3 py-2">시제</th>
                      <th className="px-3 py-2">문제</th>
                      <th className="px-3 py-2">정답</th>
                      <th className="px-3 py-2">동사 기본형</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.rows.slice(0, 10).map((row) => (
                      <tr key={row.rowNumber} className={`border-t border-slate-100 ${row.ok ? "" : "bg-red-50/50"}`}>
                        <td className="px-3 py-2 text-slate-400">{row.rowNumber}</td>
                        <td className="px-3 py-2 text-slate-600">{row.language || "-"}</td>
                        <td className="px-3 py-2 text-slate-600">{row.level || "-"}</td>
                        <td className="px-3 py-2 text-slate-600">{row.tense || "-"}</td>
                        <td className="px-3 py-2 font-medium text-slate-700">{row.prompt || "-"}</td>
                        <td className="px-3 py-2 text-slate-700">{row.answer || "-"}</td>
                        <td className="px-3 py-2 text-slate-600">{row.verbBase || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value, tone }) {
  const text =
    tone === "emerald" ? "text-emerald-700" : tone === "red" ? "text-red-700" : "text-slate-800";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center">
      <p className={`text-xl font-bold ${text}`}>{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{label}</p>
    </div>
  );
}