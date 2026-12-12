import React, { useState, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";
import { manageSupportInquiries } from "@/services/adminOperationsService";
import { INQUIRY_STATUS_LABELS, INQUIRY_CATEGORY_LABELS, getLanguageLabel } from "@/lib/faqLanguages";
import { toast } from "sonner";

export default function InquiryTab({ inquiries, loading, onRefresh }) {
  const [filter, setFilter] = useState("pending");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const visible = useMemo(() => {
    let list = inquiries;
    if (filter !== "all") list = list.filter((x) => x.status === filter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((x) =>
        (x.subject || "").toLowerCase().includes(q) ||
        (x.message || "").toLowerCase().includes(q) ||
        (x.contact_email || "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [inquiries, filter, search]);

  if (loading && inquiries.length === 0) {
    return <p className="py-12 text-center text-slate-400"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select className="h-9 rounded-md border border-slate-200 px-2 text-sm" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="pending">미답변</option>
          <option value="in_progress">처리 중</option>
          <option value="answered">답변 완료</option>
          <option value="closed">종료</option>
          <option value="all">전체</option>
        </select>
        <Input placeholder="제목·내용·이메일 검색" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 max-w-xs" />
      </div>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-slate-400">해당 문의가 없습니다.</p>
      ) : (
        <div className="space-y-2">
          {visible.map((row) => (
            <button
              key={row.id}
              onClick={() => setSelected(row)}
              className="block w-full rounded-xl border border-slate-200 p-3 text-left hover:border-blue-300 hover:bg-blue-50/30"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${row.status === "pending" ? "bg-orange-100 text-orange-600" : row.status === "in_progress" ? "bg-blue-100 text-blue-700" : row.status === "answered" ? "bg-emerald-100 text-emerald-600" : "bg-slate-100 text-slate-500"}`}>
                  {INQUIRY_STATUS_LABELS[row.status] || row.status}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">{INQUIRY_CATEGORY_LABELS[row.category] || row.category}</span>
                {row.language_code && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">{getLanguageLabel(row.language_code)}</span>}
                {row.ai_answer && <span className="rounded-full bg-purple-50 px-2 py-0.5 text-xs text-purple-600">AI 답변</span>}
                {row.admin_answer && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-600">관리자 답변</span>}
              </div>
              <p className="mt-1.5 font-bold text-slate-800">{row.subject}</p>
              <p className="mt-1 text-xs text-slate-400">{row.contact_email} · {row.created_date ? new Date(row.created_date).toLocaleString("ko-KR") : "-"}</p>
            </button>
          ))}
        </div>
      )}

      {selected && <InquiryDetailDialog row={selected} onClose={() => setSelected(null)} onSaved={onRefresh} />}
    </div>
  );
}

function aiConfidenceLabel(v) {
  if (v == null || v === 0) return "-";
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return "-";
  if (n >= 0.8) return "높음";
  if (n >= 0.5) return "중간";
  return "낮음";
}

function InquiryDetailDialog({ row, onClose, onSaved }) {
  const [adminAnswer, setAdminAnswer] = useState(row.admin_answer || "");
  const [adminAnswerTranslated, setAdminAnswerTranslated] = useState(row.admin_answer_translated || "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (adminAnswer.trim().length < 2) {
      toast.error("답변을 2자 이상 입력해 주세요.");
      return;
    }
    setSaving(true);
    try {
      const r = await manageSupportInquiries({
        action: "answer",
        id: row.id,
        answer: adminAnswer.trim(),
        answer_translated: adminAnswerTranslated.trim(),
      });
      if (!r?.ok) throw new Error();
      toast.success("답변을 저장했습니다.");
      onSaved?.();
      onClose();
    } catch {
      toast.error("답변 저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">문의 상세</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">✕</button>
        </div>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{INQUIRY_STATUS_LABELS[row.status]}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{INQUIRY_CATEGORY_LABELS[row.category]}</span>
            {row.language_code && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">{getLanguageLabel(row.language_code)}</span>}
          </div>
          <p className="font-bold text-slate-800">{row.subject}</p>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="font-medium text-slate-600">원문</p>
            <p className="mt-1 whitespace-pre-wrap text-slate-700">{row.message}</p>
          </div>
          {row.korean_translation && (
            <div className="rounded-xl bg-blue-50 p-3">
              <p className="font-medium text-blue-600">한국어 번역</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{row.korean_translation}</p>
            </div>
          )}
          {row.ai_answer && (
            <div className="rounded-xl bg-purple-50 p-3">
              <p className="font-medium text-purple-600">챗봇 답변 (신뢰도: {aiConfidenceLabel(row.ai_confidence)})</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{row.ai_answer}</p>
            </div>
          )}
          {row.current_path && <p className="text-xs text-slate-400">접수 페이지: {row.current_path}</p>}
          <p className="text-xs text-slate-400">{row.contact_email} · {row.created_date ? new Date(row.created_date).toLocaleString("ko-KR") : "-"}</p>

          <div className="border-t border-slate-200 pt-3">
            <label className="font-medium text-slate-700">관리자 답변 (한국어)</label>
            <Textarea rows={4} className="mt-1" value={adminAnswer} onChange={(e) => setAdminAnswer(e.target.value)} placeholder="답변을 작성하세요" />
          </div>
          <div>
            <label className="font-medium text-slate-700">원문 언어 번역 (선택)</label>
            <Textarea rows={3} className="mt-1" value={adminAnswerTranslated} onChange={(e) => setAdminAnswerTranslated(e.target.value)} placeholder="원문 언어로 번역된 답변" />
          </div>
          <div className="flex gap-2">
            <Button disabled={saving} onClick={save} className="flex-1">{saving ? "저장 중..." : "답변 저장"}</Button>
            <Button variant="outline" onClick={onClose}>취소</Button>
          </div>
        </div>
      </div>
    </div>
  );
}