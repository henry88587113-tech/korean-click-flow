import React, { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BookMarked, Upload, Download, AlertCircle, Check, Search, History } from "lucide-react";
import {
  getDictionary,
  exportDictionaryCsv,
  loadDictionaryFromCsv,
  isDictionaryDuplicate,
  addDictionaryEntry,
} from "@/lib/imageWordBatchUtils";
import { toast } from "sonner";

const todayYMD = () => {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
};

export default function ImageWordDictionaryPanel({ unknownWords = [], onDictionaryChanged }) {
  const [mode, setMode] = useState("unknown");
  const [search, setSearch] = useState("");
  const [version, setVersion] = useState(0);
  const [approvedWords, setApprovedWords] = useState([]);
  const [drafts, setDrafts] = useState({});
  const refresh = () => setVersion((v) => v + 1);

  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev };
      for (const w of unknownWords) {
        if (!next[w]) next[w] = { canonical: w, aliases: w };
      }
      return next;
    });
  }, [unknownWords]);

  const dictionary = useMemo(() => getDictionary(), [version]);
  const filteredDictionary = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return dictionary;
    return dictionary.filter(
      (e) => e.canonical_word.toLowerCase().includes(q) || (e.aliases || []).some((a) => a.toLowerCase().includes(q))
    );
  }, [dictionary, search]);

  const downloadBackup = () => {
    const csv = exportDictionaryCsv();
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `imageWordDictionary_backup_${todayYMD()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExport = () => {
    const csv = exportDictionaryCsv();
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "imageWordDictionary.csv";
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV를 내보냈습니다.");
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { count } = loadDictionaryFromCsv(text);
      refresh();
      onDictionaryChanged?.();
      toast.success(`CSV를 불러왔습니다 (${count}개).`);
    } catch (err) {
      toast.error(`불러오기 실패: ${err?.message || "오류"}`);
    } finally {
      e.target.value = "";
    }
  };

  const setDraft = (word, field, value) => {
    setDrafts((prev) => ({ ...prev, [word]: { ...prev[word], [field]: value } }));
  };

  const handleApprove = (word) => {
    const draft = drafts[word] || { canonical: word, aliases: word };
    const canonical = (draft.canonical || "").trim();
    const aliases = (draft.aliases || "").split("|").map((s) => s.trim()).filter(Boolean);
    if (!canonical) {
      toast.error("대표단어를 입력하세요.");
      return;
    }
    const dup = isDictionaryDuplicate(canonical, aliases);
    if (dup.duplicate) {
      toast.message("이미 Dictionary에 등록되어 있어 추가하지 않았습니다.", { description: dup.reason });
      return;
    }
    downloadBackup();
    addDictionaryEntry(canonical, aliases);
    setApprovedWords((prev) => (prev.includes(canonical) ? prev : [...prev, canonical]));
    refresh();
    onDictionaryChanged?.();
    toast.success(`승인 완료: ${canonical} (메모리 Dictionary 즉시 적용)`);
  };

  return (
    <Card className="border-indigo-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <BookMarked className="h-5 w-5 text-indigo-600" />
          Image Word Dictionary · 사전 학습(Dictionary Learning)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => setMode("unknown")} variant={mode === "unknown" ? "default" : "outline"} size="sm" className="rounded-lg">
            <AlertCircle className="mr-1.5 h-4 w-4" /> Unknown만 보기 ({unknownWords.length})
          </Button>
          <Button onClick={() => setMode("approved")} variant={mode === "approved" ? "default" : "outline"} size="sm" className="rounded-lg">
            <Check className="mr-1.5 h-4 w-4" /> 승인된 항목 ({approvedWords.length})
          </Button>
          <Button onClick={() => setMode("dictionary")} variant={mode === "dictionary" ? "default" : "outline"} size="sm" className="rounded-lg">
            <BookMarked className="mr-1.5 h-4 w-4" /> Dictionary ({dictionary.length})
          </Button>
          <div className="relative ml-auto">
            <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Dictionary 검색" className="h-8 w-48 rounded-lg pl-8" />
          </div>
          <Button onClick={handleExport} variant="outline" size="sm" className="rounded-lg">
            <Download className="mr-1.5 h-4 w-4" /> Export
          </Button>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100">
            <History className="h-4 w-4" /> CSV 다시 불러오기
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImport} />
          </label>
        </div>

        {mode === "unknown" && (
          <div className="space-y-2">
            {unknownWords.length === 0 ? (
              <p className="text-sm text-slate-400">Unknown Word가 없습니다.</p>
            ) : (
              unknownWords.map((w) => {
                const draft = drafts[w] || { canonical: w, aliases: w };
                return (
                  <div key={w} className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-sm font-semibold text-amber-800">Unknown: {w}</p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <label className="text-[11px] text-slate-500">대표단어</label>
                        <Input value={draft.canonical} onChange={(e) => setDraft(w, "canonical", e.target.value)} className="h-8" placeholder="예: 키보드" />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500">별칭 (| 로 구분)</label>
                        <Input value={draft.aliases} onChange={(e) => setDraft(w, "aliases", e.target.value)} className="h-8" placeholder="예: 자판|컴퓨터 자판" />
                      </div>
                    </div>
                    <div className="mt-2 flex justify-end">
                      <Button size="sm" onClick={() => handleApprove(w)} className="rounded-lg bg-indigo-600 hover:bg-indigo-700">
                        <Check className="mr-1.5 h-4 w-4" /> 승인
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {mode === "approved" && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="text-xs font-semibold text-emerald-700">이번 세션에 승인된 항목</p>
            {approvedWords.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">승인된 항목이 없습니다.</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-2">
                {approvedWords.map((c) => (
                  <span key={c} className="rounded-full border border-emerald-200 bg-white px-3 py-1 text-sm text-emerald-700">{c}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === "dictionary" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <div className="flex flex-wrap gap-2">
              {filteredDictionary.length === 0 ? (
                <span className="text-sm text-slate-400">검색 결과가 없습니다.</span>
              ) : (
                filteredDictionary.map((e) => (
                  <span key={e.canonical_word} className="rounded-full bg-indigo-50 px-3 py-1 text-sm text-indigo-700">
                    {e.canonical_word}
                    {(e.aliases || []).length > 0 && <span className="text-indigo-300"> · {(e.aliases || []).join(", ")}</span>}
                  </span>
                ))
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}