import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  QUESTION_CSV_DIFFICULTY_OPTIONS,
  QUESTION_CSV_GAME_OPTIONS,
  QUESTION_CSV_LANGUAGE_OPTIONS,
  createQuestionCsvTemplate,
  createSentenceTransformCsvTemplate,
  createWordMatchCsvTemplate,
  createWordPuzzleCsvTemplate,
  inspectQuestionCsvFile,
} from "@/lib/questionCsvUtils";
import { importQuestionMaterial } from "@/services/questionMaterialService";
import { toast } from "sonner";

function downloadTextFile(fileName, content, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function errorReportCsv(item) {
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const rows = [["file_name", "row", "message"]];
  item.errors.forEach((error) => rows.push([item.fileName, error.row, error.message]));
  return `\uFEFF${rows.map((row) => row.map(escape).join(",")).join("\n")}\n`;
}

function NativeSelect({ label, value, onChange, options }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}

export default function QuestionCsvUploadPanel({ onImported }) {
  const inputRef = useRef(null);
  const [metadata, setMetadata] = useState({
    gameType: "typing",
    language: "korean",
    difficulty: "beginner",
  });
  const [items, setItems] = useState([]);
  const [isInspecting, setIsInspecting] = useState(false);
  const [uploadingName, setUploadingName] = useState("");
  const [isUploadingAll, setIsUploadingAll] = useState(false);

  const updateMetadata = (key, value) => {
    setMetadata((previous) => ({ ...previous, [key]: value }));
    setItems([]);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((file) => file.name.toLowerCase().endsWith(".csv"));
    if (files.length === 0) {
      toast.error("CSV 파일을 선택해 주세요.");
      return;
    }
    setIsInspecting(true);
    try {
      const inspected = [];
      for (const file of files) {
        inspected.push(await inspectQuestionCsvFile(file, metadata));
      }
      setItems(inspected);
    } finally {
      setIsInspecting(false);
    }
  };

  const handleMaterialCodeChange = (index, value) => {
    setItems((previous) => previous.map((item, itemIndex) => (
      itemIndex === index ? { ...item, materialCode: value.toLowerCase().replace(/[^a-z0-9_]+/g, "_") } : item
    )));
  };

  const removeItem = (index) => {
    setItems((previous) => previous.filter((_, itemIndex) => itemIndex !== index));
  };

  const uploadItem = async (item) => {
    if (!item.ok || item.errors.length > 0) return;
    setUploadingName(item.fileName);
    try {
      // listening_dictation 혼합 업로드: 반드시 파일 프로필(첫 행 기준) 값을 전달.
      // global metadata.difficulty를 사용하면 beginner/intermediate/advanced 파일이
      // 모두 같은 difficulty로 잘못 들어간다.
      const isDictation = metadata.gameType === "listening_dictation";
      const uploadGameType = isDictation ? item.fileProfile.game_type : metadata.gameType;
      const uploadLanguage = isDictation ? item.fileProfile.language_type : metadata.language;
      const uploadDifficulty = isDictation ? item.fileProfile.level : metadata.difficulty;
      const result = await importQuestionMaterial({
        fileName: item.fileName,
        materialCode: item.materialCode,
        gameType: uploadGameType,
        language: uploadLanguage,
        difficulty: uploadDifficulty,
        rows: item.rows.map(({ __rowNumber, __columnCount, ...row }) => row),
        adminNote: "관리자 CSV 업로드 화면에서 초안 등록",
      });
      if (!result?.ok) throw new Error(result?.error || "upload_failed");
      toast.success(`${item.fileName}을 초안으로 등록했습니다.`);
      setItems((previous) => previous.filter((candidate) => candidate.fileName !== item.fileName));
      onImported?.();
    } catch (error) {
      const message = error?.response?.data?.error || error?.message || "업로드에 실패했습니다.";
      toast.error(`업로드 실패: ${message}`);
    } finally {
      setUploadingName("");
    }
  };


  const uploadAllValidItems = async () => {
    const validItems = items.filter((item) => item.ok && item.errors.length === 0 && item.materialCode);
    if (validItems.length === 0) return;
    setIsUploadingAll(true);
    try {
      for (const item of validItems) {
        await uploadItem(item);
      }
    } finally {
      setIsUploadingAll(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-800">CSV 교재 업로드</h3>
          <p className="mt-1 text-sm text-slate-500">업로드 후 바로 출제하지 않고 반드시 초안으로 저장합니다.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="rounded-xl"
          onClick={() =>
            metadata.gameType === "sentence_transform"
              ? downloadTextFile("malmoonclick_sentence_transform_template.csv", createSentenceTransformCsvTemplate())
              : metadata.gameType === "word_match"
              ? downloadTextFile("malmoonclick_word_match_template.csv", createWordMatchCsvTemplate())
              : metadata.gameType === "word_puzzle"
              ? downloadTextFile("malmoonclick_word_puzzle_template.csv", createWordPuzzleCsvTemplate())
              : downloadTextFile("malmoonclick_typing_template.csv", createQuestionCsvTemplate())
          }
        >
          <Download className="mr-2 h-4 w-4" />
          양식 다운로드
        </Button>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-3">
        <NativeSelect
          label="게임"
          value={metadata.gameType}
          onChange={(value) => updateMetadata("gameType", value)}
          options={QUESTION_CSV_GAME_OPTIONS}
        />
        <NativeSelect
          label="언어"
          value={metadata.language}
          onChange={(value) => updateMetadata("language", value)}
          options={QUESTION_CSV_LANGUAGE_OPTIONS}
        />
        <NativeSelect
          label="난이도"
          value={metadata.difficulty}
          onChange={(value) => updateMetadata("difficulty", value)}
          options={QUESTION_CSV_DIFFICULTY_OPTIONS}
        />
      </div>

      <label
        className="mt-5 flex min-h-36 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/50 px-4 py-6 text-center transition hover:border-blue-400 hover:bg-blue-50"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          handleFiles(event.dataTransfer.files);
        }}
      >
        {isInspecting ? (
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        ) : (
          <Upload className="h-8 w-8 text-blue-600" />
        )}
        <span className="mt-3 text-sm font-bold text-slate-700">CSV를 끌어놓거나 클릭해서 선택하세요</span>
        <span className="mt-1 text-xs text-slate-500">여러 파일을 한 번에 검사할 수 있습니다.</span>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          multiple
          className="sr-only"
          onChange={(event) => handleFiles(event.target.files)}
        />
      </label>

      {items.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-col gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-medium text-blue-700">검사를 통과한 파일만 차례대로 초안 등록합니다. 승인 전에는 게임에 나오지 않습니다.</p>
            <Button
              type="button"
              disabled={isUploadingAll || Boolean(uploadingName) || !items.some((item) => item.ok && item.materialCode)}
              className="shrink-0 rounded-xl bg-blue-600 hover:bg-blue-700"
              onClick={uploadAllValidItems}
            >
              {isUploadingAll ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
              통과 파일 모두 초안 업로드
            </Button>
          </div>
          {items.map((item, index) => (
            <div key={`${item.fileName}-${index}`} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="h-5 w-5 shrink-0 text-emerald-600" />
                    <p className="truncate text-sm font-bold text-slate-800">{item.fileName}</p>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {metadata.gameType === "word_puzzle"
                      ? `퍼즐 ${item.stats.puzzleCount || 0}개(퍼즐당 10행) · 총 ${item.stats.totalRows}행`
                      : `총 ${item.stats.totalRows}문제 · 뜻 ${item.stats.meaningCount}개 · 발음 ${item.stats.pronunciationCount}개`}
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

              <div className="mt-4">
                <Label htmlFor={`material-code-${index}`}>교재 코드</Label>
                <Input
                  id={`material-code-${index}`}
                  value={item.materialCode}
                  onChange={(event) => handleMaterialCodeChange(index, event.target.value)}
                  className="mt-2 h-11 rounded-xl"
                />
                <p className="mt-1 text-xs text-slate-400">수정본을 올릴 때 같은 교재 코드를 사용하면 새 버전으로 보관됩니다.</p>
              </div>

              {item.ok ? (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  형식 검사를 통과했습니다. 아직 게임에는 적용되지 않습니다.
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3">
                  <p className="flex items-center gap-2 text-sm font-bold text-red-700">
                    <AlertTriangle className="h-4 w-4" /> 오류 {item.errors.length}개
                  </p>
                  <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto text-xs text-red-600">
                    {item.errors.slice(0, 30).map((error, errorIndex) => (
                      <li key={`${error.row}-${errorIndex}`}>{error.row ? `${error.row}행: ` : ""}{error.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {item.warnings.length > 0 && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
                  경고 {item.warnings.length}개 · 뜻이나 발음이 비어 있어도 업로드는 가능하며 화면에는 존재하는 값만 표시됩니다.
                </div>
              )}

              <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2">행</th>
                      <th className="px-3 py-2">문제</th>
                      <th className="px-3 py-2">뜻</th>
                      <th className="px-3 py-2">발음</th>
                    </tr>
                  </thead>
                  <tbody>
                    {item.rows.slice(0, 5).map((row) => (
                      <tr key={row.__rowNumber} className="border-t border-slate-100">
                        <td className="px-3 py-2 text-slate-400">{row.__rowNumber}</td>
                        <td className="px-3 py-2 font-medium text-slate-700">{row.question || row.base || row.puzzle_id || row.category || "-"}</td>
                        <td className="px-3 py-2 text-slate-600">{row.clue || row.meaning || row.current || "-"}</td>
                        <td className="px-3 py-2 text-slate-600">{row.answer || row.pronunciation || row.pronunciation_symbol || row.future || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                {!item.ok && (
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-xl border-red-200 text-red-600"
                    onClick={() => downloadTextFile(`${item.fileName.replace(/\.csv$/i, "")}_errors.csv`, errorReportCsv(item))}
                  >
                    <Download className="mr-2 h-4 w-4" /> 오류표 다운로드
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={!item.ok || !item.materialCode || Boolean(uploadingName) || isUploadingAll}
                  className="rounded-xl bg-blue-600 hover:bg-blue-700"
                  onClick={() => uploadItem(item)}
                >
                  {uploadingName === item.fileName ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="mr-2 h-4 w-4" />
                  )}
                  초안으로 업로드
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}