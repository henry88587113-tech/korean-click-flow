import React, { useMemo, useRef, useState } from "react";
import { Archive, CheckCircle2, FileWarning, Loader2, Upload, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import {
  inspectSentenceOrderZip,
  importInspectedSentenceOrderFile,
} from "@/services/sentenceOrderZipService";

const LEVEL_LABELS = { beginner: "초급", intermediate: "중급", advanced: "고급" };

export default function SentenceOrderZipUploadPanel({ onImported }) {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [inspecting, setInspecting] = useState(false);
  const [result, setResult] = useState(null);
  const [importing, setImporting] = useState(false);
  const [perFile, setPerFile] = useState([]);

  const orderedFiles = useMemo(() => {
    if (!result?.files) return [];
    const rank = { beginner: 0, intermediate: 1, advanced: 2 };
    return [...result.files].sort((a, b) => (rank[a.level] - rank[b.level]) || (a.setNo - b.setNo));
  }, [result]);

  const chooseFile = (selected) => {
    if (!selected?.name?.toLowerCase().endsWith(".zip")) {
      toast.error("ZIP 파일을 선택해 주세요.");
      return;
    }
    setFile(selected);
    setResult(null);
    setPerFile([]);
  };

  const runDryRun = async () => {
    if (!file) return;
    setInspecting(true);
    setResult(null);
    setPerFile([]);
    try {
      const inspected = await inspectSentenceOrderZip(file);
      if (!inspected?.ok) throw new Error(inspected?.message || inspected?.error || "검사 실패");
      setResult(inspected);
      if (inspected.canImport) toast.success("12개 파일과 2,400문항 검사를 통과했습니다.");
      else toast.error(`검사 오류 ${inspected.errors?.length || 0}개가 발견되었습니다.`);
    } catch (error) {
      toast.error(`ZIP 검사 실패: ${error?.message || "오류"}`);
    } finally {
      setInspecting(false);
    }
  };

  const runImport = async () => {
    if (!result?.canImport || orderedFiles.length !== 12) return;
    const confirmed = window.confirm(
      "한국어 문장나열 2,400문항을 난이도·세트별 초안으로 등록합니다. 계속할까요?"
    );
    if (!confirmed) return;

    setImporting(true);
    const status = [];
    try {
      for (const item of orderedFiles) {
        try {
          const imported = await importInspectedSentenceOrderFile(item);
          if (!imported?.ok) throw new Error(imported?.error || "import_failed");
          status.push({ name: item.fileName, level: item.level, setNo: item.setNo, ok: true, count: imported.summary?.totalRows || item.rowCount });
          setPerFile([...status]);
        } catch (error) {
          status.push({ name: item.fileName, level: item.level, setNo: item.setNo, ok: false, message: error?.message || "오류" });
          setPerFile([...status]);
          throw error;
        }
      }
      toast.success("12개 파일, 2,400문항을 초안으로 등록했습니다.");
      await onImported?.();
    } catch (error) {
      toast.error(`일괄 업로드가 중단되었습니다. 실패 파일부터 확인해 주세요: ${error?.message || "오류"}`);
      await onImported?.();
    } finally {
      setImporting(false);
    }
  };

  return (
    <Card className="border-emerald-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-slate-800">
          <Archive className="h-5 w-5 text-emerald-600" />
          한국어 문장나열 ZIP 일괄 업로드
        </CardTitle>
        <p className="text-sm text-slate-500">Korean.zip 안의 초급·중급·고급 12개 XLSX를 검사한 뒤 기존 안전 Import로 초안 등록합니다.</p>
      </CardHeader>
      <CardContent className="space-y-5">
        <label className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50/40 p-5 text-center hover:border-emerald-400">
          <Upload className="h-8 w-8 text-emerald-600" />
          <span className="mt-2 text-sm font-bold text-slate-700">{file ? file.name : "Korean.zip을 선택하세요"}</span>
          <span className="mt-1 text-xs text-slate-500">예상: 12파일 · 초급 800 · 중급 800 · 고급 800</span>
          <input ref={inputRef} type="file" accept=".zip,application/zip" className="sr-only" onChange={(e) => chooseFile(e.target.files?.[0])} />
        </label>

        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={!file || inspecting || importing} onClick={runDryRun}>
            {inspecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Archive className="mr-2 h-4 w-4" />}
            1단계 ZIP Dry Run
          </Button>
          <Button type="button" disabled={!result?.canImport || importing || inspecting} onClick={runImport} className="bg-emerald-600 hover:bg-emerald-700">
            {importing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
            2단계 2,400문항 초안 Import
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              {["beginner", "intermediate", "advanced"].map((level) => (
                <div key={level} className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-xs text-slate-500">{LEVEL_LABELS[level]}</p>
                  <p className="mt-1 font-bold text-slate-800">{result.levelBreakdown?.[level]?.files || 0}파일 / {result.levelBreakdown?.[level]?.items || 0}문항</p>
                </div>
              ))}
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-xs text-slate-500">총합</p>
                <p className="mt-1 font-bold text-slate-800">{result.total?.files || 0}파일 / {result.total?.items || 0}문항</p>
              </div>
            </div>

            <div className={`flex items-start gap-2 rounded-xl border p-3 ${result.canImport ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-red-200 bg-red-50 text-red-700"}`}>
              {result.canImport ? <CheckCircle2 className="mt-0.5 h-5 w-5" /> : <XCircle className="mt-0.5 h-5 w-5" />}
              <p className="text-sm font-bold">{result.canImport ? "검사 통과: 난이도·세트 배치가 정확합니다." : `검사 실패: 오류 ${result.errors?.length || 0}개`}</p>
            </div>

            {result.errors?.length > 0 && (
              <div className="max-h-64 overflow-auto rounded-xl border border-red-200 bg-red-50 p-3">
                {result.errors.slice(0, 100).map((error, index) => (
                  <p key={`${error.file}-${error.row}-${index}`} className="text-xs text-red-700">{error.file} · 행 {error.row || "-"}: {error.message}</p>
                ))}
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600"><tr><th className="p-2">난이도</th><th className="p-2">세트</th><th className="p-2">파일</th><th className="p-2">문항</th><th className="p-2">오류</th></tr></thead>
                <tbody>{orderedFiles.map((item) => <tr key={item.name} className="border-t"><td className="p-2">{LEVEL_LABELS[item.level]}</td><td className="p-2">set{item.setNo}</td><td className="p-2">{item.fileName}</td><td className="p-2">{item.rowCount}</td><td className="p-2">{item.errorCount}</td></tr>)}</tbody>
              </table>
            </div>
          </div>
        )}

        {perFile.length > 0 && (
          <div className="rounded-xl border border-slate-200 p-3">
            <p className="mb-2 text-sm font-bold text-slate-700">Import 진행 결과</p>
            {perFile.map((item) => (
              <div key={`${item.level}-${item.setNo}`} className="flex items-center gap-2 text-xs">
                {item.ok ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <FileWarning className="h-4 w-4 text-red-600" />}
                <span>{LEVEL_LABELS[item.level]} set{item.setNo} · {item.name} · {item.ok ? `${item.count}문항 성공` : `실패: ${item.message}`}</span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
