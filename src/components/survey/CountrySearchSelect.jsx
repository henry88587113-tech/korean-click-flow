import React, { useMemo, useRef, useState, useEffect } from "react";
import { Search, ChevronDown, Check } from "lucide-react";
import { COUNTRY_OPTIONS } from "@/lib/surveyConfig";

/**
 * 전 세계 국가 검색형 드롭다운.
 * 한국어명/영문명 모두에서 검색. value = code, 표시 = 한국어명.
 */
export default function CountrySearchSelect({ value, onChange, placeholder = "국가를 검색해 선택하세요" }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef(null);

  const selected = useMemo(
    () => COUNTRY_OPTIONS.find((c) => c.code === value) || null,
    [value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRY_OPTIONS;
    return COUNTRY_OPTIONS.filter(
      (c) => c.label.toLowerCase().includes(q) || c.en.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    function onDoc(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-12 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 text-left transition hover:border-blue-300 focus:border-blue-500 focus:outline-none"
      >
        <span className={selected ? "text-sm font-medium text-slate-800" : "text-sm text-slate-400"}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown className="h-4 w-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute z-30 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="국가명 검색"
              className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
              autoFocus
            />
          </div>
          <div className="max-h-64 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-400">검색 결과가 없습니다.</p>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onChange(c.code, c.label);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-blue-50 ${
                    c.code === value ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-700"
                  }`}
                >
                  <span>{c.label}</span>
                  <span className="text-xs text-slate-400">{c.en}</span>
                  {c.code === value && <Check className="ml-2 h-4 w-4 text-blue-600" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}