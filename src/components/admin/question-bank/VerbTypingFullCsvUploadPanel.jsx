import React, { useMemo, useState } from "react";
import {
  FlaskConical,
  Upload,
  FileText,
  PlayCircle,
  AlertTriangle,
  CheckCircle2,
  Layers,
  Boxes,
  Database,
  Copy,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  dryRunVerbTypingUpload,
  parseVerbTypingCsv,
  validateVerbTypingRow,
  VERB_TYPING_CSV_HEADERS,
} from "@/lib/verbTypingFullCsvUtils";

const SUPPORTED_FILE_KEYS = [
  "verb_typing_korean_beginner_base",
  "verb_typing_korean_intermediate_advanced_present",
  "verb_typing_korean_intermediate_advanced_past",
  "verb_typing_korean_intermediate_advanced_future",
  "verb_typing_english_beginner_base",
  "verb_typing_english_intermediate_advanced_present",
  "verb_typing_english_intermediate_advanced_past",
  "verb_typing_english_intermediate_advanced_future",
];

function detectFileKey(fileName) {
  const n = fileName.toLowerCase();
  return SUPPORTED_FILE_KEYS.find((k) => n.includes(k.replace("verb_typing_", "")));
}

function StatCard({ icon: Icon, label, value, tone }) {
  const text =
    tone === "emerald"
      ? "text-emerald-700"
      : tone === "red"
      ? "text-red-700"
      : tone === "amber"
      ? "text-amber-700"
      : "text-slate-800";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <Icon className={`h-5 w-5 ${text}`} />
      <p className="mt-2 text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${text}`}>{value}</p>
    </div>
  );
}

function FileCard({ file, index, onSelectDifficulty, onRemove }) {
  const isIntAdv = file.level_group === "intermediate_advanced";
  const sel = file.difficultySelections || { intermediate: true, advanced: true };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-slate-800">{file.fileName}</p>
          <p className="mt-0.5 text-xs text-slate-500">{file.rowCount}행</p>
        </div>
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="shrink-0 text-xs text-slate-400 hover:text-red-500"
        >
          제거
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge>{file.language || "미확인"}</Badge>
        <Badge>{file.level_group || "미확인"}</Badge>
        <Badge>{file.tense || "미확인"}</Badge>
        {file.validCount >= 0 && (
          <Badge tone="emerald">유효 {file.validCount}</Badge>
        )}
        {file.errorCount > 0 && <Badge tone="red">오류 {file.errorCount}</Badge>}
      </div>
      {file.missingHeaders && file.missingHeaders.length > 0 && (
        <p className="mt-2 text-xs font-medium text-red-600">
          필수 헤더 누락: {file.missingHeaders.join(", ")}
        </p>
      )}
      {isIntAdv && (
        <div className="mt-3 rounded-lg bg-amber-50 p-3">
          <p className="text-xs font-bold text-amber-700">난이도 선택 (하나 이상 필수)</p>
          <div className="mt-2 flex gap-3">
            <label className="flex items-center gap-1.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={!!sel.intermediate}
                onChange={(e) =>
                  onSelectDifficulty(index, "intermediate", e.target.checked)
                }
                className="h-4 w-4"
              />
              intermediate
            </label>
            <label className="flex items-center gap-1.5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={!!sel.advanced}
                onChange={(e) =>
                  onSelectDifficulty(index, "advanced", e.target.checked)
                }
                className="h-4 w-4"
              />
              advanced
            </label>
          </div>
          <p className="mt-1.5 text-[11px] text-amber-600">
            같은 파일을 intermediate·advanced 양쪽에 등록할 수 있습니다.
          </p>
        </div>
      )}
    </div>
  );
}

function Badge({ children, tone }) {
  const cls =
    tone === "emerald"
      ? "bg-emerald-50 text-emerald-700"
      : tone === "red"
      ? "bg-red-50 text-red-600"
      : "bg-slate-100 text-slate-600";
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {children}
    </span>
  );
}

export default function VerbTypingFullCsvUploadPanel({ existingBatches = [] }) {
  const [files, setFiles] = useState([]);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const handleFileSelect = async (e) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    const next = [];
    for (const f of selected) {
      const text = await f.text();
      // 가벼운 메타데이터 추출
      let level_group = "";
      let language = "";
      let tense = "";
      let rowCount = 0;
      let missingHeaders = [];
      try {
        const parsed = parseVerbTypingCsv(text);
        rowCount = parsed.rows.length;
        const REQUIRED = [
          "game_type", "language", "tense",
          "prompt", "prompt_translation", "answer", "verb_base", "set_no",
        ];
        missingHeaders = REQUIRED.filter((h) => !parsed.headers.includes(h));
        const hasLg = parsed.headers.includes("level_group");
        const hasDiff = parsed.headers.includes("difficulty");
        if (!hasLg && !hasDiff) missingHeaders.push("level_group 또는 difficulty");
        if (parsed.rows.length > 0 && missingHeaders.length === 0) {
          const first = parsed.rows[0];
          language = (first.language || "").trim().toLowerCase();
          level_group = hasLg
            ? (first.level_group || "").trim().toLowerCase()
            : (first.difficulty || "").trim().toLowerCase();
          tense = (first.tense || "").trim().toLowerCase();
        }
        // valid/error 빠르게 계산
        let validCount = 0;
        let errorCount = 0;
        if (missingHeaders.length === 0) {
          for (const r of parsed.rows) {
            if (validateVerbTypingRow(r).valid) validCount++;
            else errorCount++;
          }
        }
        next.push({
          file: f,
          fileName: f.name,
          csvText: text,
          language,
          level_group,
          tense,
          rowCount,
          validCount,
          errorCount,
          missingHeaders,
          difficultySelections:
            level_group === "intermediate_advanced"
              ? { intermediate: true, advanced: true }
              : null,
        });
      } catch {
        next.push({
          file: f,
          fileName: f.name,
          csvText: text,
          language: "",
          level_group: "",
          tense: "",
          rowCount,
          validCount: -1,
          errorCount: 0,
          missingHeaders: ["파싱 오류"],
          difficultySelections: null,
        });
      }
    }
    setFiles((prev) => [...prev, ...next]);
    setResult(null);
    e.target.value = "";
  };

  const handleSelectDifficulty = (index, key, checked) => {
    setFiles((prev) =>
      prev.map((f, i) =>
        i === index
          ? {
              ...f,
              difficultySelections: {
                ...(f.difficultySelections || {}),
                [key]: checked,
              },
            }
          : f
      )
    );
  };

  const handleRemove = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setResult(null);
  };

  const handleDryRun = () => {
    if (files.length === 0) return;
    setRunning(true);
    setResult(null);
    setTimeout(() => {
      const inputs = files.map((f) => ({
        fileName: f.fileName,
        csvText: f.csvText,
        difficultySelections: f.difficultySelections,
      }));
      const res = dryRunVerbTypingUpload(inputs, existingBatches);
      setResult(res);
      setRunning(false);
    }, 0);
  };

  const summary = useMemo(() => {
    if (!result) return null;
    return [
      { label: "총 파일", value: result.totalFiles, icon: FileText, tone: "" },
      { label: "총 행", value: result.totalRows, icon: Layers, tone: "" },
      { label: "오류 행", value: result.errorRows, icon: AlertTriangle, tone: "red" },
      { label: "중복", value: result.duplicates, icon: Copy, tone: "amber" },
      { label: "기존 충돌", value: result.existingConflicts, icon: ShieldAlert, tone: "amber" },
      { label: "예상 QuestionBank", value: result.expectedQuestionBank, icon: Database, tone: "emerald" },
      { label: "예상 QuestionSet", value: result.expectedQuestionSet, icon: Boxes, tone: "emerald" },
      { label: "예상 Batch", value: result.expectedBatch, icon: Layers, tone: "emerald" },
    ];
  }, [result]);

  return (
    <Card className="border-amber-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <FlaskConical className="h-5 w-5 text-amber-600" />
          동사 타이핑 CSV 업로드 (베타·Dry Run)
        </CardTitle>
        <p className="text-sm text-slate-500">
          한국어·영어 동사 타이핑 CSV(8종) 전용 업로더. 일반 업로더와 분리됨.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/40 p-4">
          <p className="text-xs font-bold text-amber-700">지원 CSV 헤더</p>
          <p className="mt-1 break-keep text-[11px] text-slate-500">
            {VERB_TYPING_CSV_HEADERS.join(" · ")}
          </p>
          <p className="mt-2 text-xs font-bold text-amber-700">지원 파일 (8종)</p>
          <ul className="mt-1 grid gap-1 text-[11px] text-slate-500 sm:grid-cols-2">
            {SUPPORTED_FILE_KEYS.map((k) => (
              <li key={k} className="break-keep">• {k}</li>
            ))}
          </ul>
        </div>

        <div>
          <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-600 hover:border-amber-300 hover:bg-amber-50/40">
            <Upload className="h-5 w-5" />
            동사 타이핑 CSV 파일 선택 (여러 개)
            <input
              type="file"
              multiple
              accept=".csv,text/csv"
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>
        </div>

        {files.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {files.map((f, i) => (
              <FileCard
                key={`${f.fileName}-${i}`}
                file={f}
                index={i}
                onSelectDifficulty={handleSelectDifficulty}
                onRemove={handleRemove}
              />
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button
            onClick={handleDryRun}
            disabled={running || files.length === 0}
            className="rounded-xl bg-amber-600 hover:bg-amber-700"
          >
            {running ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <PlayCircle className="mr-2 h-4 w-4" />
            )}
            Dry Run 실행
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirmOpen(true)}
            disabled={!result || result.errorRows > 0 || result.expectedBatch === 0}
            className="rounded-xl"
          >
            실제 Import (확인)
          </Button>
        </div>

        {summary && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {summary.map((s) => (
              <StatCard
                key={s.label}
                icon={s.icon}
                label={s.label}
                value={s.value}
                tone={s.tone}
              />
            ))}
          </div>
        )}

        {result && result.analyses.some((a) => a.errorRows.length > 0) && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-red-700">
              <AlertTriangle className="h-4 w-4" /> 오류 행 상세
            </p>
            <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs text-red-600">
              {result.analyses.flatMap((a) =>
                a.errorRows.map((er, idx) => (
                  <li key={`${a.fileName}-${er.row}-${idx}`}>
                    [{a.fileName} · 행 {er.row}] {er.errors.join(" / ")}
                  </li>
                ))
              )}
            </ul>
          </div>
        )}

        {result && result.expectedBatch > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="flex items-center gap-2 text-sm font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> 생성 예정 배치
            </p>
            <ul className="mt-2 space-y-1 text-xs text-slate-600">
              {result.analyses
                .flatMap((a) => a.entries)
                .map((e, idx) => (
                  <li key={idx}>
                    {e.fileName} → <span className="font-mono">{e.material_code}</span>{" "}
                    ({e.difficulty} · {e.tense} · {e.questionBankCount}QB · {e.questionSetCount}QS)
                  </li>
                ))}
            </ul>
          </div>
        )}

        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>실제 Import 확인</DialogTitle>
              <DialogDescription>
                Dry Run 결과를 검토한 뒤 Import를 실행합니다. (이번 단계에서는 Dry Run까지만 구현됨)
              </DialogDescription>
            </DialogHeader>
            {result && (
              <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                예상 Batch {result.expectedBatch} · QuestionSet {result.expectedQuestionSet} ·
                QuestionBank {result.expectedQuestionBank} · 오류 {result.errorRows} · 중복 {result.duplicates}
              </div>
            )}
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <p className="text-xs text-amber-700">
                본 단계는 Dry Run까지만 구현되었습니다. 실제 Import는 다음 단계에서 활성화됩니다.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmOpen(false)}>
                취소
              </Button>
              <Button disabled className="bg-amber-600">
                Import 실행 (비활성 · Dry Run 단계)
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}