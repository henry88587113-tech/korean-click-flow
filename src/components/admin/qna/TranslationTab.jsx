import React, { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { SUPPORTED_LANGUAGES, FAQ_CATEGORY_LABELS, getLanguageLabel } from "@/lib/faqLanguages";

export default function TranslationTab({ faqs, loading }) {
  const [filterIncomplete, setFilterIncomplete] = useState(false);
  const [filterLang, setFilterLang] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");

  // faq_group_id별 언어 현황 집계
  const groups = useMemo(() => {
    const map = new Map();
    faqs.forEach((f) => {
      if (!map.has(f.faq_group_id)) {
        map.set(f.faq_group_id, { faq_group_id: f.faq_group_id, category: f.category, langs: new Map() });
      }
      const g = map.get(f.faq_group_id);
      g.langs.set(f.language_code, f.status || "draft");
    });
    return Array.from(map.values());
  }, [faqs]);

  const visible = useMemo(() => {
    let list = groups;
    if (filterCategory !== "all") list = list.filter((g) => g.category === filterCategory);
    if (filterLang !== "all") list = list.filter((g) => g.langs.has(filterLang));
    if (filterIncomplete) {
      list = list.filter((g) => g.langs.size < SUPPORTED_LANGUAGES.length);
    }
    return list;
  }, [groups, filterIncomplete, filterLang, filterCategory]);

  if (loading && faqs.length === 0) {
    return <p className="py-12 text-center text-slate-400"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select className="h-9 rounded-md border px-2 text-sm" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
          <option value="all">전체 카테고리</option>
          {Object.entries(FAQ_CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="h-9 rounded-md border px-2 text-sm" value={filterLang} onChange={(e) => setFilterLang(e.target.value)}>
          <option value="all">전체 언어</option>
          {SUPPORTED_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
        </select>
        <button
          onClick={() => setFilterIncomplete((v) => !v)}
          className={`h-9 rounded-md border px-3 text-sm font-medium ${filterIncomplete ? "bg-blue-600 text-white border-blue-600" : "border-slate-200 text-slate-600"}`}
        >번역 미완료만</button>
      </div>

      {visible.length === 0 ? (
        <p className="py-12 text-center text-slate-400">FAQ 번역 데이터가 없습니다.</p>
      ) : (
        <div className="space-y-2">
          {visible.map((g) => {
            const completed = SUPPORTED_LANGUAGES.filter((l) => g.langs.get(l.code) === "active").length;
            const hasAny = SUPPORTED_LANGUAGES.filter((l) => g.langs.has(l.code)).length;
            return (
              <div key={g.faq_group_id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-800">{g.faq_group_id}</p>
                    <p className="text-xs text-slate-500">{FAQ_CATEGORY_LABELS[g.category]}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-400">활성 {completed} / 전체 {SUPPORTED_LANGUAGES.length} · 등록 {hasAny}</p>
                    <div className="mt-1 h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-400" style={{ width: `${(completed / SUPPORTED_LANGUAGES.length) * 100}%` }} />
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {SUPPORTED_LANGUAGES.map((l) => {
                    const st = g.langs.get(l.code);
                    const cls = st === "active" ? "bg-emerald-100 text-emerald-600" : st === "draft" ? "bg-amber-100 text-amber-600" : st === "inactive" ? "bg-slate-100 text-slate-500" : st === "archived" ? "bg-slate-100 text-slate-400" : "bg-slate-100 text-slate-300";
                    return <span key={l.code} className={`rounded px-1.5 py-0.5 text-xs ${cls}`}>{l.label}</span>;
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}