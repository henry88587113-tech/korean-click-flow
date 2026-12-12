import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Sparkles } from "lucide-react";
import { manageSupportInquiries } from "@/services/adminOperationsService";
import { promoteInquiryToFaq } from "@/services/faqService";
import { INQUIRY_CATEGORY_LABELS, getLanguageLabel, FAQ_CATEGORY_LABELS } from "@/lib/faqLanguages";
import { toast } from "sonner";

export default function AiUnresolvedTab({ inquiries, loading, onRefresh }) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);

  const unresolved = useMemo(() => {
    return inquiries.filter((x) =>
      x.status === "pending" &&
      x.ai_resolved === false &&
      (x.ai_answer || x.turned_to_admin_at || (x.ai_confidence != null && x.ai_confidence < 0.5))
    );
  }, [inquiries]);

  const visible = useMemo(() => {
    if (!search.trim()) return unresolved;
    const q = search.toLowerCase();
    return unresolved.filter((x) =>
      (x.subject || "").toLowerCase().includes(q) ||
      (x.message || "").toLowerCase().includes(q)
    );
  }, [unresolved, search]);

  if (loading && inquiries.length === 0) {
    return <p className="py-12 text-center text-slate-400"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>;
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-purple-50 p-3 text-sm text-purple-700">
        <Sparkles className="mr-1 inline h-4 w-4" />
        AI가 정확한 답변을 찾지 못했거나 학생이 "해결되지 않았어요"를 선택한 문의입니다.
      </div>
      <Input placeholder="검색" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
      {visible.length === 0 ? (
        <p className="py-12 text-center text-slate-400">AI 미해결 문의가 없습니다.</p>
      ) : (
        <div className="space-y-2">
          {visible.map((row) => (
            <button key={row.id} onClick={() => setSelected(row)} className="block w-full rounded-xl border border-slate-200 p-3 text-left hover:border-purple-300">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-600">AI 미해결</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{INQUIRY_CATEGORY_LABELS[row.category]}</span>
                {row.language_code && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">{getLanguageLabel(row.language_code)}</span>}
                {row.ai_confidence != null && <span className="text-xs text-slate-500">신뢰도 {Math.round(row.ai_confidence * 100)}%</span>}
              </div>
              <p className="mt-1.5 font-bold text-slate-800">{row.subject}</p>
              <p className="mt-1 text-xs text-slate-400">{row.created_date ? new Date(row.created_date).toLocaleString("ko-KR") : "-"}</p>
            </button>
          ))}
        </div>
      )}
      {selected && <AiUnresolvedDialog row={selected} onClose={() => setSelected(null)} onSaved={onRefresh} />}
    </div>
  );
}

function AiUnresolvedDialog({ row, onClose, onSaved }) {
  const [answer, setAnswer] = useState("");
  const [faqGroupId, setFaqGroupId] = useState("");
  const [languageCode, setLanguageCode] = useState(row.language_code || "ko");
  const [category, setCategory] = useState(row.category || "other");
  const [saving, setSaving] = useState(false);
  const [promoting, setPromoting] = useState(false);

  const saveAnswer = async () => {
    if (answer.trim().length < 2) { toast.error("답변을 입력해 주세요."); return; }
    setSaving(true);
    try {
      const r = await manageSupportInquiries({ action: "answer", id: row.id, answer: answer.trim() });
      if (!r?.ok) throw new Error();
      toast.success("답변을 저장했습니다.");
      onSaved?.();
      onClose();
    } catch { toast.error("저장 실패"); }
    finally { setSaving(false); }
  };

  const promoteToFaq = async () => {
    if (!faqGroupId.trim() || !answer.trim()) { toast.error("FAQ 그룹 ID와 답변이 필요합니다."); return; }
    setPromoting(true);
    try {
      const r = await promoteInquiryToFaq({
        inquiry_id: row.id,
        faq_group_id: faqGroupId.trim(),
        language_code: languageCode,
        category,
        question: row.subject || row.message?.slice(0, 200) || "",
        answer: answer.trim(),
      });
      if (!r?.ok) throw new Error(r?.error || "failed");
      toast.success("FAQ 초안으로 승격되었습니다. 활성화 전 관리자 검토가 필요합니다.");
      onSaved?.();
      onClose();
    } catch (e) {
      const msg = e?.message === "duplicate_faq_group_language" ? "이미 존재하는 FAQ 그룹+언어 조합입니다." : "승격 실패";
      toast.error(msg);
    }
    finally { setPromoting(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">AI 미해결 상세</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">✕</button>
        </div>
        <div className="space-y-3 text-sm">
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
              <p className="font-medium text-purple-600">AI 답변 (신뢰도: {row.ai_confidence != null ? Math.round(row.ai_confidence * 100) + "%" : "-"})</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{row.ai_answer}</p>
            </div>
          )}

          <div className="border-t border-slate-200 pt-3">
            <label className="font-medium text-slate-700">관리자 답변</label>
            <Textarea rows={4} className="mt-1" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="답변을 작성하세요" />
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="font-bold text-amber-700">FAQ로 승격</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Input placeholder="faq_group_id (예: faq_login_001)" value={faqGroupId} onChange={(e) => setFaqGroupId(e.target.value)} />
              <select className="h-9 rounded-md border px-2 text-sm" value={languageCode} onChange={(e) => setLanguageCode(e.target.value)}>
                <option value="ko">한국어</option><option value="en">English</option><option value="my">မြန်မာ</option>
                <option value="ar">العربية</option><option value="hi">हिन्दी</option><option value="vi">Tiếng Việt</option>
                <option value="zh-CN">简体中文</option><option value="ja">日本語</option><option value="th">ไทย</option>
                <option value="id">Bahasa Indonesia</option><option value="fil">Filipino</option>
              </select>
            </div>
            <select className="mt-2 h-9 w-full rounded-md border px-2 text-sm" value={category} onChange={(e) => setCategory(e.target.value)}>
              {Object.entries(FAQ_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <p className="mt-2 text-xs text-amber-600">승격 시 draft 상태로 생성되며, FAQ 지식관리에서 활성화해야 적용됩니다.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button disabled={saving} onClick={saveAnswer} className="flex-1">{saving ? "저장 중..." : "답변으로 종료"}</Button>
            <Button variant="outline" disabled={promoting} onClick={promoteToFaq} className="flex-1 border-amber-300 text-amber-700 hover:bg-amber-50">
              {promoting ? "승격 중..." : "FAQ로 승격"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}