import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 🎓 #/recruit-2027 히어로 상단 언어 빠른 선택바
 *
 * 모집 페이지는 미얀마·동남아·남아시아 학습자가 스마트폰으로 바로 여는 경우가 많다.
 * 상단 헤더 드롭다운은 모바일에서 메뉴 안에 숨어 있어 찾기 어려우므로,
 * 히어로 맨 위에 한국어 · English · မြန်မာ 칩을 항상 노출하고
 * 나머지 7개 언어는 "+ 7 languages" 메뉴로 펼친다.
 * 선택하면 기존 I18nContext.setLanguage(code) 를 그대로 호출해
 * 페이지 전체 문구와 안내 영상 탭(미얀마어 = VnxPrl653PY)이 함께 바뀐다.
 */

/** 바로 노출하는 3개 언어 (미얀마어가 3번째 — 설명 없이도 눈에 띄게) */
export const RECRUIT_QUICK_LANG_CODES = ["ko", "en", "my"];

/** 문자 체계별 글꼴 스택 — 기기 기본 글꼴이 없어도 원어 표기가 깨지지 않게 한다 */
const SCRIPT_FONT = {
  ko: '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Nanum Gothic",sans-serif',
  my: '"Noto Sans Myanmar","KCF Script","Myanmar Text","Padauk","Myanmar3","Pyidaungsu",sans-serif',
  hi: '"Noto Sans Devanagari","KCF Script","Nirmala UI","Mangal","Kohinoor Devanagari",sans-serif',
  th: '"Noto Sans Thai","KCF Script","Leelawadee UI","Tahoma","Thonburi",sans-serif',
  ar: '"Noto Sans Arabic","KCF Script","Noto Naskh Arabic","Geeza Pro","Segoe UI","Tahoma",sans-serif',
  ja: '"Noto Sans JP","KCF Script","Hiragino Sans","Yu Gothic","Meiryo",sans-serif',
  vi: '"Segoe UI",system-ui,sans-serif',
};

const FALLBACK_NATIVE = { ko: "한국어", en: "English", my: "မြန်မာ" };
const FALLBACK_LATIN = { ko: "Korean", en: "English", my: "Burmese" };

export default function RecruitLangBar() {
  const { lang, setLanguage, supportedLanguages } = useI18n();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const moreRef = useRef(null);

  const languages = Array.isArray(supportedLanguages) && supportedLanguages.length
    ? supportedLanguages
    : RECRUIT_QUICK_LANG_CODES.map((code) => ({ code, nativeName: FALLBACK_NATIVE[code], englishName: FALLBACK_LATIN[code], enabled: true }));

  const quick = RECRUIT_QUICK_LANG_CODES.map(
    (code) =>
      languages.find((l) => l.code === code) || {
        code,
        nativeName: FALLBACK_NATIVE[code],
        englishName: FALLBACK_LATIN[code],
      }
  );
  const restCount = Math.max(0, languages.length - quick.length);
  const restActive = !RECRUIT_QUICK_LANG_CODES.includes(lang);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        moreRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = useCallback(
    (code) => {
      setLanguage(code);
      setOpen(false);
    },
    [setLanguage]
  );

  const pillBase =
    "inline-flex min-h-[36px] items-center justify-center whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 md:text-sm";
  const pillIdle = "bg-white text-slate-800 hover:bg-amber-100";
  const pillOn = "bg-slate-900 text-white shadow-[0_2px_0_rgba(15,23,42,0.35)]";

  return (
    <div
      ref={wrapRef}
      data-testid="recruit-lang-bar"
      role="group"
      aria-label="Language"
      className="relative z-30 mx-auto mb-3 inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl bg-white/95 p-1.5 shadow-lg ring-2 ring-white/90 backdrop-blur"
    >
      <Languages className="ml-1 hidden h-4 w-4 shrink-0 text-slate-500 sm:block" aria-hidden="true" />
      {quick.map((l) => {
        const on = l.code === lang;
        return (
          <button
            key={l.code}
            type="button"
            data-testid={`recruit-lang-btn-${l.code}`}
            data-active={on ? "1" : "0"}
            aria-pressed={on}
            lang={l.code}
            style={{ fontFamily: SCRIPT_FONT[l.code] || undefined }}
            onClick={() => pick(l.code)}
            className={`${pillBase} ${on ? pillOn : pillIdle}`}
          >
            {l.nativeName}
          </button>
        );
      })}
      <button
        ref={moreRef}
        type="button"
        data-testid="recruit-lang-btn-more"
        data-active={restActive ? "1" : "0"}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`${pillBase} ${restActive ? pillOn : pillIdle} gap-1`}
      >
        {restCount > 0 ? `+ ${restCount} languages` : "Languages"}
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Language"
          data-testid="recruit-lang-menu"
          className="absolute right-0 top-full z-50 mt-2 max-h-[70vh] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1 text-left shadow-2xl"
        >
          {languages.map((l) => {
            const selected = l.code === lang;
            const native = l.nativeName || FALLBACK_NATIVE[l.code] || l.code.toUpperCase();
            const latin = l.englishName && l.englishName !== native ? l.englishName : "";
            return (
              <li key={l.code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  data-testid={`recruit-lang-opt-${l.code}`}
                  data-selected={selected ? "1" : "0"}
                  lang={l.code}
                  onClick={() => pick(l.code)}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-2 px-4 py-2 text-sm font-bold focus-visible:outline-none ${
                    selected ? "bg-amber-50 text-slate-900" : "text-slate-800 hover:bg-slate-50 focus:bg-slate-50"
                  }`}
                >
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span className="truncate" style={{ fontFamily: SCRIPT_FONT[l.code] || undefined }}>
                      {native}
                    </span>
                    {latin && (
                      <span
                        className="shrink-0 text-[11px] font-semibold text-slate-500"
                        style={{ fontFamily: "system-ui,sans-serif" }}
                      >
                        {latin}
                      </span>
                    )}
                  </span>
                  {selected && <Check className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
