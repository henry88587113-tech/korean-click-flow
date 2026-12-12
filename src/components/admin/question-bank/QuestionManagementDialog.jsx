import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Search, ChevronLeft, ChevronRight, Pencil, Ban, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { listQuestions, searchQuestions, retireQuestion } from "@/services/questionMaterialService";
import QuestionEditDialog from "@/components/admin/question-bank/QuestionEditDialog";
import { toast } from "sonner";

const GAME_LABEL = {
  typing: "일반 타이핑",
  verb_typing: "동사 타이핑",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 순서",
  tikitaka: "티키타카",
  listening: "듣기",
  listening_dictation: "듣기 받아쓰기",
  wrong_sentence: "맞는 문장·틀린 문장 찾기",
};
const LANGUAGE_LABEL = { korean: "한국어", english: "영어" };
const DIFFICULTY_LABEL = { beginner: "초급자", intermediate: "중급자", advanced: "고급자" };
const STATUS_LABEL = { draft: "초안", published: "게시", retired: "은퇴" };

const PAGE_SIZE = 20;

function NativeSelect({ value, onChange, options, placeholder }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export default function QuestionManagementDialog({ open, onOpenChange, batch }) {
  const batchCode = batch?.batch_code || "";
  const [query, setQuery] = useState("");
  const [fGame, setFGame] = useState("");
  const [fLang, setFLang] = useState("");
  const [fDiff, setFDiff] = useState("");
  const [fStatus, setFStatus] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [editingKey, setEditingKey] = useState(null);
  const [retireTarget, setRetireTarget] = useState(null);
  const [retiring, setRetiring] = useState(false);

  const load = useCallback(async (targetPage = 1) => {
    if (!batchCode) return;
    setLoading(true);
    try {
      const params = {
        batchCode,
        page: targetPage,
        pageSize: PAGE_SIZE,
        gameType: fGame || undefined,
        language: fLang || undefined,
        difficulty: fDiff || undefined,
        status: fStatus || undefined,
      };
      const result = query.trim()
        ? await searchQuestions({ ...params, query: query.trim() })
        : await listQuestions(params);
      if (!result?.ok) throw new Error(result?.error || "load_failed");
      setItems(Array.isArray(result.items) ? result.items : []);
      setTotal(Number(result.total) || 0);
      setPage(Number(result.page) || targetPage);
    } catch (error) {
      toast.error(`문제 목록을 불러오지 못했습니다: ${error?.message || "오류"}`);
      setItems([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [batchCode, query, fGame, fLang, fDiff, fStatus]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setFGame("");
      setFLang("");
      setFDiff("");
      setFStatus("");
      setEditingKey(null);
      setRetireTarget(null);
      load(1);
    }
  }, [open, batchCode]);

  const handleSearch = () => load(1);

  const handleEdit = (item) => setEditingKey(item.questionRevisionKey);

  const handleRetireConfirm = async () => {
    if (!retireTarget) return;
    setRetiring(true);
    try {
      const result = await retireQuestion({ questionRevisionKey: retireTarget.questionRevisionKey });
      if (!result?.ok) throw new Error(result?.error || "retire_failed");
      toast.success("문제를 비활성화(retired)했습니다.");
      setRetireTarget(null);
      await load(page);
    } catch (error) {
      toast.error(`비활성화에 실패했습니다: ${error?.message || "오류"}`);
    } finally {
      setRetiring(false);
    }
  };

  const handleSaved = () => {
    setEditingKey(null);
    load(page);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <Dialog open={open && !editingKey} onOpenChange={(v) => { if (!v) onOpenChange(v); }}>
        <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>문제 관리 — {batch?.original_file_name || batchCode}</DialogTitle>
            <DialogDescription>
              해당 배치의 전체 문제에서 검색·수정·비활성화할 수 있습니다. 수정 시 새 revision이 생성되고 기존 문제는 retired 보존됩니다.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-col gap-2 md:flex-row md:items-end">
                <div className="flex-1">
                  <Label htmlFor="qb-search">검색어 (question · answer · question_code · 파일명 · 뜻)</Label>
                  <Input
                    id="qb-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
                    placeholder="예: 하양"
                    className="mt-2"
                  />
                </div>
                <Button onClick={handleSearch} className="rounded-xl bg-blue-600 hover:bg-blue-700 md:ml-2">
                  <Search className="mr-2 h-4 w-4" /> 검색
                </Button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4">
                <div>
                  <Label className="text-xs">게임</Label>
                  <NativeSelect value={fGame} onChange={setFGame} placeholder="전체"
                    options={Object.entries(GAME_LABEL).map(([value, label]) => ({ value, label }))} />
                </div>
                <div>
                  <Label className="text-xs">언어</Label>
                  <NativeSelect value={fLang} onChange={setFLang} placeholder="전체"
                    options={Object.entries(LANGUAGE_LABEL).map(([value, label]) => ({ value, label }))} />
                </div>
                <div>
                  <Label className="text-xs">난이도</Label>
                  <NativeSelect value={fDiff} onChange={setFDiff} placeholder="전체"
                    options={Object.entries(DIFFICULTY_LABEL).map(([value, label]) => ({ value, label }))} />
                </div>
                <div>
                  <Label className="text-xs">상태</Label>
                  <NativeSelect value={fStatus} onChange={setFStatus} placeholder="전체"
                    options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
                </div>
              </div>
            </div>

            <div className="text-sm text-slate-500">총 {total}문제</div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-[900px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-3">문제</th>
                    <th className="px-3 py-3">정답</th>
                    <th className="px-3 py-3">뜻</th>
                    <th className="px-3 py-3">구분</th>
                    <th className="px-3 py-3">question_code</th>
                    <th className="px-3 py-3">rev</th>
                    <th className="px-3 py-3">상태</th>
                    <th className="px-3 py-3">관리</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} className="px-3 py-10 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin text-blue-600" /></td></tr>
                  ) : items.length === 0 ? (
                    <tr><td colSpan={8} className="px-3 py-10 text-center text-slate-500">검색 결과가 없습니다.</td></tr>
                  ) : items.map((item) => (
                    <tr key={item.questionRevisionKey} className="border-t border-slate-100 align-top">
                      <td className="max-w-xs px-3 py-3 break-keep font-medium text-slate-700">{item.question || "-"}</td>
                      <td className="max-w-[180px] px-3 py-3 break-keep text-slate-700">{item.answer || "-"}</td>
                      <td className="px-3 py-3 text-slate-600">{item.meaning || "-"}</td>
                      <td className="px-3 py-3 text-xs text-slate-600">
                        {GAME_LABEL[item.gameType] || item.gameType}<br />
                        {LANGUAGE_LABEL[item.language] || item.language} · {DIFFICULTY_LABEL[item.difficulty] || item.difficulty}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-500">{item.questionCode}</td>
                      <td className="px-3 py-3 text-slate-600">v{item.revision}</td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          item.status === "published" ? "bg-emerald-50 text-emerald-700"
                          : item.status === "retired" ? "bg-slate-100 text-slate-500"
                          : "bg-amber-50 text-amber-700"
                        }`}>{STATUS_LABEL[item.status] || item.status}</span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex gap-1">
                          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => handleEdit(item)}>
                            <Pencil className="mr-1 h-3.5 w-3.5" /> 수정
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-lg border-slate-300 text-slate-600"
                            disabled={item.status === "retired"}
                            onClick={() => setRetireTarget(item)}
                          >
                            <Ban className="mr-1 h-3.5 w-3.5" /> 비활성화
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between">
              <Button variant="outline" size="sm" className="rounded-lg" disabled={page <= 1} onClick={() => load(page - 1)}>
                <ChevronLeft className="mr-1 h-4 w-4" /> 이전
              </Button>
              <span className="text-sm text-slate-600">{page} / {totalPages} 페이지</span>
              <Button variant="outline" size="sm" className="rounded-lg" disabled={page >= totalPages} onClick={() => load(page + 1)}>
                다음 <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <QuestionEditDialog
        open={Boolean(editingKey)}
        onOpenChange={(v) => { if (!v) setEditingKey(null); }}
        questionRevisionKey={editingKey}
        batch={batch}
        onSaved={handleSaved}
      />

      <Dialog open={Boolean(retireTarget)} onOpenChange={(v) => { if (!v) setRetireTarget(null); }}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><X className="h-5 w-5 text-red-500" /> 문제 비활성화 확인</DialogTitle>
            <DialogDescription>이 문제를 retired 상태로 전환합니다. 삭제하지 않으며 기존 학습 기록은 유지됩니다.</DialogDescription>
          </DialogHeader>
          {retireTarget && (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-medium text-slate-700">{retireTarget.question}</p>
                <p className="mt-1 text-xs text-slate-500">{retireTarget.questionCode} · v{retireTarget.revision}</p>
              </div>
              <p className="text-sm text-slate-600">비활성화하면 새 게임에서 더 이상 출제되지 않습니다.</p>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setRetireTarget(null)}>취소</Button>
                <Button disabled={retiring} className="rounded-xl bg-red-600 hover:bg-red-700" onClick={handleRetireConfirm}>
                  {retiring ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Ban className="mr-2 h-4 w-4" />}
                  비활성화 확정
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}