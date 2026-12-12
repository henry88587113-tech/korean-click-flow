import React, { useState, useRef, useEffect, useCallback } from "react";
import { Globe, Check, ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 말문클릭 공통 상단 언어 선택기.
// 데스크톱: 상단 오른쪽 드롭다운. 모바일: 버튼(44px) + 스크롤 가능 목록.
// 현재 선택 언어는 고유 이름(nativeName)으로 표시, 체크 표시.
// 국기만으로 구분하지 않는다.
export default function LanguageSelector({ variant = "desktop" }) {
  const { lang, setLanguage, supportedLanguages } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const buttonRef = useRef(null);

  const current = supportedLanguages.find((l) => l.code === lang) || supportedLanguages[0];

  // 바깥 클릭 / ESC 닫기 + 포커스 복귀
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleSelect = useCallback(
    (code) => {
      setLanguage(code);
      setOpen(false);
      buttonRef.current?.focus();
    },
    [setLanguage]
  );

  const isMobile = variant === "mobile";

  const triggerClass = isMobile
    ? "flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-slate-100 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    : "inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";

  const panelClass = isMobile
    ? "mt-2 max-h-[60vh] w-full overflow-y-auto rounded-xl border border-white/10 bg-[#0b1d3f] py-1 shadow-xl"
    : "absolute right-0 z-50 mt-2 max-h-[70vh] w-56 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl";

  const itemClass = isMobile
    ? "flex w-full min-h-[44px] items-center justify-between gap-2 px-4 py-2.5 text-sm text-slate-100 hover:bg-white/10 focus:bg-white/10 focus-visible:outline-none"
    : "flex w-full items-center justify-between gap-2 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus-visible:outline-none";

  return (
    <div className={isMobile ? "w-full" : "relative"} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={triggerClass}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={current ? current.nativeName : "Language"}
      >
        <span className="inline-flex items-center gap-2">
          <Globe className="h-4 w-4" aria-hidden="true" />
          <span className="truncate">{current ? current.nativeName : "Language"}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul className={panelClass} role="listbox" aria-label="Language">
          {supportedLanguages.map((l) => {
            const selected = l.code === lang;
            return (
              <li key={l.code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={itemClass}
                  onClick={() => handleSelect(l.code)}
                  lang={l.code}
                >
                  <span className="truncate">{l.nativeName}</span>
                  {selected && <Check className="h-4 w-4 shrink-0 text-blue-400" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}