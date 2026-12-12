import React, { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Upload, Download, AlertTriangle, CheckCircle2, FileSpreadsheet, X } from "lucide-react";
import { inspectFaqCsvFile, createFaqCsvTemplate, createFaqCsvSampleData, exportFaqToCsv, classifyFaqPreviewRows } from "@/lib/faqCsvUtils";
import { importFaqCsv, listFaqKnowledge } from "@/services/faqService";
import { FAQ_CSV_HEADERS } from "@/lib/faqLanguages";
import FaqSearchTestPanel from "./FaqSearchTestPanel";
import { toast } from "sonner";

function downloadTextFile(fileName, content) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function FaqCsvUploadTab({ onImported }) {
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [isInspecting, setIsInspecting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const res = await listFaqKnowledge();
      const faqs = res?.items || res || [];
      const csv = exportFaqToCsv(faqs);
      downloadTextFile("malmoonclick_faq_export.csv", csv);
      toast.success(`${faqs.length}건을 내보냈습니다.`);
    } catch {
      toast.error("내보내기 실패");
    } finally { setIsExporting(false); }
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.name.toLowerCase().endsWith(".csv"));
    if (files.length === 0) { toast.error("CSV 파일을 선택해 주세요."); return; }
    setIsInspecting(true);
    try {
      const inspected = await Promise.all(files.map((f) => inspectFaqCsvFile(f)));
      let existingFaqs = [];
      try {
        const res = await listFaqKnowledge();
        existingFaqs = res?.items || res || [];
      } catch {}
      const classified = inspected.map((item) => {
        if (!item.ok) return item;
        const { newRows, updateRows, unchangedRows } = classifyFaqPreviewRows(item.rows, existingFaqs);
        return { ...item, classification: { newRows, updateRows, unchangedRows } };
      });
      setItems(classified);
    } finally { setIsInspecting(false); }
  };

  const removeItem = (index) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
    if (inputRef.current) inputRef.current.value = "";
  };

  const uploadItem = async (item) => {
    if (!item.ok || item.errors.length > 0) return;
    setIsUploading(true);
    try {
      const result = await importFaqCsv(item.rows.map(({ __rowNumber, ...row }) => row));
      if (!result?.ok) throw new Error(result?.error || "upload_failed");
      toast.success(`${item.fileName}: ${result.imported}건을 가져왔습니다.`);
      setItems((prev) => prev.filter((c) => c.fileName !== item.fileName));
      onImported?.();
    } catch (e) {
      const msg = e?.message === "validation_failed" ? "검증 오류로 중단되었습니다." : e?.message || "업로드 실패";
      toast.error(`${item.fileName}: ${msg}`);
    } finally { setIsUploading(false); }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-800">FAQ CSV 업로드</h3>
          <p className="mt-1 text-sm text-slate-500">다국어 FAQ 지식을 일괄 등록합니다. 오류가 있으면 전체 적용이 차단됩니다.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => downloadTextFile("malmoonclick_faq_template.csv", createFaqCsvTemplate())}>
            <Download className="mr-2 h-4 w-4" />템플릿 다운로드
          </Button>
          <Button variant="outline" className="rounded-xl" onClick={() => downloadTextFile("malmoonclick_faq_sample.csv", createFaqCsvSampleData())}>
            <FileSpreadsheet className="mr-2 h-4 w-4" />샘플 데이터
          </Button>
          <Button variant="outline" className="rounded-xl" onClick={handleExport} disabled={isExporting}>
            {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}CSV 내보내기
          </Button>
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
        <p className="font-bold text-slate-700">고정 컬럼 ({FAQ_CSV_HEADERS.length}개):</p>
        <p className="mt-1">{FAQ_CSV_HEADERS.join(", ")}</p>
      </div>

      <label
        className="mt-5 flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 px-4 py-6 text-center hover:border-blue-400 hover:bg-blue-50"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
      >
        {isInspecting ? <Loader2 className="h-8 w-8 animate-spin text-blue-600" /> : <Upload className="h-8 w-8 text-blue-600" />}
        <span className="mt-3 text-sm font-bold text-slate-700">CSV를 끌어놓거나 클릭해서 선택하세요</span>
        <span className="mt-1 text-xs text-slate-500">UTF-8 인코딩 CSV만 지원합니다.</span>
        <input ref={inputRef} type="file" accept=".csv,text/csv" multiple className="sr-only" onChange={(e) => handleFiles(e.target.files)} />
      </label>

      {items.length > 0 && (
        <div className="mt-6 space-y-4">
          {items.map((item, index) => (
            <div key={`${item.fileName}-${index}`} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-600" />
                  <p className="text-sm font-bold text-slate-800">{item.fileName}</p>
                </div>
                <button onClick={() => removeItem(index)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
              </div>
              <p className="mt-2 text-xs text-slate-500">총 {item.stats.totalRows}행 · 유효 {item.stats.validRows}행 · 오류 {item.stats.errorCount}개</p>
              {item.classification && (
                <div className="mt-1.5 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-emerald-700">신규 {item.classification.newRows.length}</span>
                  <span className="rounded-md bg-blue-50 px-2 py-0.5 text-blue-700">업데이트 {item.classification.updateRows.length}</span>
                  <span className="rounded-md bg-slate-50 px-2 py-0.5 text-slate-500">변경없음 {item.classification.unchangedRows.length}</span>
                  {item.stats.groupCount > 0 && <span className="rounded-md bg-purple-50 px-2 py-0.5 text-purple-700">그룹 {item.stats.groupCount}</span>}
                  {item.stats.languageCount > 0 && <span className="rounded-md bg-cyan-50 px-2 py-0.5 text-cyan-700">언어 {item.stats.languageCount}</span>}
                  {item.stats.categoryCount > 0 && <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-indigo-700">카테고리 {item.stats.categoryCount}</span>}
                  {item.stats.translationMissing?.length > 0 && <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-700">번역 누락 {item.stats.translationMissing.length}그룹</span>}
                </div>
              )}

              {item.ok ? (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />형식 검사를 통과했습니다.
                </div>
              ) : (
                <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="flex items-center gap-2 text-sm font-bold text-red-700"><AlertTriangle className="h-4 w-4" /> 오류 {item.errors.length}개</p>
                  <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-red-600">
                    {item.errors.slice(0, 50).map((err, i) => (
                      <li key={i}>{err.row ? `${err.row}행` : ""}{err.field ? ` [${err.field}]` : ""} {err.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {item.warnings.length > 0 && (
                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-2 text-xs text-amber-700">
                  경고 {item.warnings.length}개 · {item.warnings.slice(0, 3).join(", ")}
                </div>
              )}

              {item.rows.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500">
                      <tr><th className="px-2 py-1.5">행</th><th className="px-2 py-1.5">그룹</th><th className="px-2 py-1.5">언어</th><th className="px-2 py-1.5">질문</th></tr>
                    </thead>
                    <tbody>
                      {item.rows.slice(0, 5).map((r) => (
                        <tr key={r.__rowNumber} className="border-t border-slate-100">
                          <td className="px-2 py-1.5 text-slate-400">{r.__rowNumber}</td>
                          <td className="px-2 py-1.5 text-slate-500">{r.faq_group_id}</td>
                          <td className="px-2 py-1.5">{r.language_code}</td>
                          <td className="max-w-xs truncate px-2 py-1.5 font-medium text-slate-700">{r.question}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {item.rows.length > 0 && item.ok && (
                <FaqSearchTestPanel rows={item.rows} />
              )}

              <div className="mt-3 flex gap-2">
                <Button disabled={!item.ok || isUploading} onClick={() => uploadItem(item)} className="rounded-xl bg-blue-600 hover:bg-blue-700">
                  {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  적용
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}