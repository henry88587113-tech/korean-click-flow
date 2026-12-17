import React, { useState, useRef, useEffect, useCallback } from "react";
import { Globe, Check, ChevronDown } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 말문클릭 공통 상단 언어 선택기.
// 데스크톱: 상단 오른쪽 드롭다운. 모바일: 버튼(44px) + 스크롤 가능 목록.
// 현재 선택 언어는 고유 이름(nativeName)으로 표시, 체크 표시.
// 국기만으로 구분하지 않는다.
//
// 2026-12-17 수정(테스크 ①-3): 목록 중간 항목이 비어/투명하게 보이던 문제.
//  1) 배경색과 무관하게 항상 보이는 명시적 글자색(데스크톱 slate-800 / 모바일 흰색)을 준다.
//  2) 문자 체계별 글꼴 스택을 지정해 미얀마·데바나가리·태국·아랍·일본 문자가
//     기기 글꼴에 따라 흐리거나 빈칸이 되지 않게 한다.
//  3) 고유 이름 옆에 로마자 이름(englishName)을 함께 표시해,
//     해당 문자 글꼴이 아예 없는 기기에서도 항목 이름이 보이게 한다.
//
// 2026-12-17 2차 수정([#37726]): 검수 화면에서 힌디어가 공백, 태국어·아랍어가 네모(□)로
//  보인 원인은 그 글꼴이 전혀 없는 기기에서 구글 폰트 CDN 조차 못 받는 경우였다.
//  → index.css 의 자체 호스팅 'KCF Script'(해당 글자만 담은 23KB 서브셋)를 스택 맨 앞에 둔다.
//    인터넷·CDN 상태와 무관하게 힌디어·태국어·아랍어·미얀마어·일본어가 그려진다.
const SCRIPT_FONT = {
  ko: '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR","Nanum Gothic",sans-serif',
  my: '"KCF Script","Noto Sans Myanmar","Myanmar Text","Padauk","Myanmar3","Pyidaungsu",sans-serif',
  hi: '"KCF Script","Noto Sans Devanagari","Nirmala UI","Mangal","Kohinoor Devanagari",sans-serif',
  th: '"KCF Script","Noto Sans Thai","Leelawadee UI","Tahoma","Thonburi",sans-serif',
  ar: '"KCF Script","Noto Sans Arabic","Noto Naskh Arabic","Geeza Pro","Segoe UI","Tahoma",sans-serif',
  ja: '"KCF Script","Noto Sans JP","Hiragino Sans","Yu Gothic","Meiryo",sans-serif',
  vi: '"Segoe UI",system-ui,sans-serif',
};

const displayName = (l) => l?.nativeName || l?.englishName || (l?.code ? l.code.toUpperCase() : "Language");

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
    ? "flex w-full min-h-[44px] items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-medium text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    : "inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 py-1.5 text-sm font-medium text-slate-100 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400";

  const panelClass = isMobile
    ? "mt-2 max-h-[60vh] w-full overflow-y-auto rounded-xl border border-white/15 bg-[#0b1d3f] py-1 shadow-xl"
    : "absolute right-0 z-50 mt-2 max-h-[70vh] w-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl";

  // 글자색은 항상 배경과 대비되는 값으로 고정한다(투명/상속 금지).
  const itemClass = isMobile
    ? "flex w-full min-h-[44px] items-center justify-between gap-2 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/10 focus:bg-white/10 focus-visible:outline-none"
    : "flex w-full items-center justify-between gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus:bg-slate-50 focus-visible:outline-none";

  return (
    <div className={isMobile ? "w-full" : "relative"} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className={triggerClass}
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={displayName(current)}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Globe className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate" lang={current?.code} style={{ fontFamily: SCRIPT_FONT[current?.code] || undefined }}>
            {displayName(current)}
          </span>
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
            const native = displayName(l);
            const latin = l.englishName && l.englishName !== native ? l.englishName : "";
            return (
              <li key={l.code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  className={itemClass}
                  onClick={() => handleSelect(l.code)}
                  lang={l.code}
                >
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span
                      className="truncate"
                      style={{ fontFamily: SCRIPT_FONT[l.code] || undefined }}
                    >
                      {native}
                    </span>
                    {latin && (
                      <span
                        className={`shrink-0 text-[11px] font-normal ${
                          isMobile ? "text-slate-300" : "text-slate-500"
                        }`}
                        style={{ fontFamily: "system-ui,sans-serif" }}
                      >
                        {latin}
                      </span>
                    )}
                  </span>
                  {selected && (
                    <Check
                      className={`h-4 w-4 shrink-0 ${isMobile ? "text-blue-300" : "text-blue-600"}`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
