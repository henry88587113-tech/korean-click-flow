import React, { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Archive, Plus } from "lucide-react";
import { createFaqKnowledge, updateFaqKnowledge, archiveFaqKnowledge } from "@/services/faqService";
import {
  FAQ_CATEGORIES, FAQ_STATUS_OPTIONS, FAQ_STATUS_LABELS,
  FAQ_CATEGORY_LABELS, getLanguageLabel, SUPPORTED_LANGUAGES,
} from "@/lib/faqLanguages";
import { toast } from "sonner";

export default function FaqManagementTab({ faqs, loading, onRefresh }) {
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterLang, setFilterLang] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterMissingTrans, setFilterMissingTrans] = useState(false);
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);

  const groupLangs = useMemo(() => {
    const map = new Map();
    faqs.forEach((f) => {
      const g = map.get(f.faq_group_id) || new Set();
      g.add(f.language_code);
      map.set(f.faq_group_id, g);
    });
    return map;
  }, [faqs]);

  const visible = useMemo(() => {
    let list = faqs;
    if (filterCategory !== "all") list = list.filter((x) => x.category === filterCategory);
    if (filterLang !== "all") list = list.filter((x) => x.language_code === filterLang);
    if (filterStatus !== "all") list = list.filter((x) => x.status === filterStatus);
    if (filterMissingTrans) {
      list = list.filter((x) => {
        const langs = groupLangs.get(x.faq_group_id);
        return langs && langs.size < SUPPORTED_LANGUAGES.length;
      });
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((x) =>
        (x.question || "").toLowerCase().includes(q) ||
        (x.answer || "").toLowerCase().includes(q) ||
        (x.keywords || "").toLowerCase().includes(q) ||
        (x.faq_group_id || "").toLowerCase().includes(q)
      );
    }
    list = [...list].sort((a, b) => (b.priority || 100) - (a.priority || 100));
    return list;
  }, [faqs, filterCategory, filterLang, filterStatus, filterMissingTrans, search, groupLangs]);

  if (loading && faqs.length === 0) {
    return <p className="py-12 text-center text-slate-400"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="질문·답변·키워드·그룹ID 검색" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9 max-w-xs flex-1" />
        <select className="h-9 rounded-md border px-2 text-sm" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
          <option value="all">전체 카테고리</option>
          {FAQ_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
        <select className="h-9 rounded-md border px-2 text-sm" value={filterLang} onChange={(e) => setFilterLang(e.target.value)}>
          <option value="all">전체 언어</option>
          {SUPPORTED_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        <select className="h-9 rounded-md border px-2 text-sm" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="all">전체 상태</option>
          {FAQ_STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <Button
          variant={filterMissingTrans ? "default" : "outline"}
          size="sm"
          onClick={() => setFilterMissingTrans((v) => !v)}
          className="h-9"
        >번역 누락</Button>
        <Button size="sm" onClick={() => setCreating(true)} className="h-9"><Plus className="mr-1 h-4 w-4" />신규</Button>
      </div>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-slate-400">FAQ가 없습니다.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-3 py-2">FAQ 그룹</th>
                <th className="px-3 py-2">카테고리</th>
                <th className="px-3 py-2">질문</th>
                <th className="px-3 py-2">언어</th>
                <th className="px-3 py-2">키워드</th>
                <th className="px-3 py-2">상태</th>
                <th className="px-3 py-2">우선순위</th>
                <th className="px-3 py-2">수정일</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((f) => (
                <tr key={f.id} className="cursor-pointer border-t border-slate-100 hover:bg-blue-50/30" onClick={() => setSelected(f)}>
                  <td className="px-3 py-2 text-xs text-slate-500">{f.faq_group_id}</td>
                  <td className="px-3 py-2 text-xs">{FAQ_CATEGORY_LABELS[f.category]}</td>
                  <td className="max-w-xs truncate px-3 py-2 font-medium text-slate-700">{f.question}</td>
                  <td className="px-3 py-2 text-xs">{getLanguageLabel(f.language_code)}</td>
                  <td className="max-w-xs truncate px-3 py-2 text-xs text-slate-500">{f.keywords || "-"}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${f.status === "active" ? "bg-emerald-100 text-emerald-600" : f.status === "draft" ? "bg-amber-100 text-amber-600" : f.status === "archived" ? "bg-slate-100 text-slate-400" : "bg-slate-100 text-slate-500"}`}>
                      {FAQ_STATUS_LABELS[f.status]}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs">{f.priority ?? 100}</td>
                  <td className="px-3 py-2 text-xs text-slate-400">{f.updated_at ? new Date(f.updated_at).toLocaleDateString("ko-KR") : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && <FaqDetailDialog faq={selected} onClose={() => setSelected(null)} onSaved={onRefresh} />}
      {creating && <FaqCreateDialog onClose={() => setCreating(false)} onSaved={() => { setCreating(false); onRefresh?.(); }} />}
    </div>
  );
}

function FaqDetailDialog({ faq, onClose, onSaved }) {
  const [form, setForm] = useState({
    question: faq.question || "",
    answer: faq.answer || "",
    keywords: faq.keywords || "",
    synonyms: faq.synonyms || "",
    action_label: faq.action_label || "",
    action_path: faq.action_path || "",
    status: faq.status || "draft",
    priority: faq.priority ?? 100,
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      const r = await updateFaqKnowledge(faq.id, form);
      if (!r?.ok) throw new Error();
      toast.success("저장했습니다.");
      onSaved?.();
      onClose();
    } catch { toast.error("저장 실패"); }
    finally { setSaving(false); }
  };

  const archive = async () => {
    setSaving(true);
    try {
      const r = await archiveFaqKnowledge(faq.id);
      if (!r?.ok) throw new Error();
      toast.success("보관 처리했습니다.");
      onSaved?.();
      onClose();
    } catch { toast.error("보관 실패"); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">FAQ 상세 · {faq.faq_group_id}</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">✕</button>
        </div>
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{FAQ_CATEGORY_LABELS[faq.category]}</span>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">{getLanguageLabel(faq.language_code)}</span>
            <span className="text-xs text-slate-400">생성 경로: {faq.source_type}</span>
            {faq.source_inquiry_id && <span className="text-xs text-slate-400">원본 문의: {faq.source_inquiry_id.slice(0, 8)}...</span>}
          </div>
          <label className="block font-medium text-slate-700">질문
            <Textarea rows={2} className="mt-1" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} />
          </label>
          <label className="block font-medium text-slate-700">답변
            <Textarea rows={5} className="mt-1" value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-medium text-slate-700">키워드
              <Input className="mt-1" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">동의어
              <Input className="mt-1" value={form.synonyms} onChange={(e) => setForm({ ...form, synonyms: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">액션 버튼 표시명
              <Input className="mt-1" value={form.action_label} onChange={(e) => setForm({ ...form, action_label: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">액션 경로
              <Input className="mt-1" value={form.action_path} onChange={(e) => setForm({ ...form, action_path: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">상태
              <select className="mt-1 h-9 w-full rounded-md border px-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {FAQ_STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <label className="block font-medium text-slate-700">우선순위
              <Input type="number" className="mt-1" value={form.priority} onChange={(e) => setForm({ ...form, priority: Number(e.target.value) || 100 })} />
            </label>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <Button disabled={saving} onClick={save} className="flex-1">{saving ? "저장 중..." : "저장"}</Button>
            <Button variant="outline" onClick={archive} disabled={saving} className="border-slate-300 text-slate-600">
              <Archive className="mr-1 h-4 w-4" />보관 처리
            </Button>
            <Button variant="outline" onClick={onClose}>취소</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function FaqCreateDialog({ onClose, onSaved }) {
  const [form, setForm] = useState({
    faq_group_id: "", language_code: "ko", category: "general",
    question: "", answer: "", keywords: "", synonyms: "",
    action_label: "", action_path: "", status: "draft", priority: 100,
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!form.faq_group_id.trim() || !form.question.trim() || !form.answer.trim()) {
      toast.error("FAQ 그룹 ID, 질문, 답변은 필수입니다.");
      return;
    }
    setSaving(true);
    try {
      const r = await createFaqKnowledge(form);
      if (!r?.ok) {
        if (r?.error === "duplicate_faq_group_language") { toast.error("이미 존재하는 그룹+언어 조합입니다."); }
        else throw new Error();
        return;
      }
      toast.success("FAQ를 생성했습니다.");
      onSaved?.();
    } catch { toast.error("생성 실패"); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-800">FAQ 신규 생성</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">✕</button>
        </div>
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-medium text-slate-700">FAQ 그룹 ID <span className="text-red-500">*</span>
              <Input className="mt-1" placeholder="faq_login_001" value={form.faq_group_id} onChange={(e) => setForm({ ...form, faq_group_id: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">언어
              <select className="mt-1 h-9 w-full rounded-md border px-2" value={form.language_code} onChange={(e) => setForm({ ...form, language_code: e.target.value })}>
                {SUPPORTED_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
            <label className="block font-medium text-slate-700">카테고리
              <select className="mt-1 h-9 w-full rounded-md border px-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {FAQ_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label className="block font-medium text-slate-700">상태
              <select className="mt-1 h-9 w-full rounded-md border px-2" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {FAQ_STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>
          <label className="block font-medium text-slate-700">질문 <span className="text-red-500">*</span>
            <Textarea rows={2} className="mt-1" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} />
          </label>
          <label className="block font-medium text-slate-700">답변 <span className="text-red-500">*</span>
            <Textarea rows={5} className="mt-1" value={form.answer} onChange={(e) => setForm({ ...form, answer: e.target.value })} />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-medium text-slate-700">키워드
              <Input className="mt-1" value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">동의어
              <Input className="mt-1" value={form.synonyms} onChange={(e) => setForm({ ...form, synonyms: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">액션 버튼 표시명
              <Input className="mt-1" value={form.action_label} onChange={(e) => setForm({ ...form, action_label: e.target.value })} />
            </label>
            <label className="block font-medium text-slate-700">액션 경로
              <Input className="mt-1" value={form.action_path} onChange={(e) => setForm({ ...form, action_path: e.target.value })} />
            </label>
          </div>
          <div className="flex gap-2 pt-2">
            <Button disabled={saving} onClick={save} className="flex-1">{saving ? "생성 중..." : "FAQ 생성"}</Button>
            <Button variant="outline" onClick={onClose}>취소</Button>
          </div>
        </div>
      </div>
    </div>
  );
}