import React, { useEffect, useRef } from "react";
import { mountUnifiedHistory } from "@/lib/unifiedHistory";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 📊 통합 학습 관리 탭 — 4개 사이트(배틀링고·영고·말문클릭·PLAY ON 3D) 공용 기록.
 * 화면은 @/lib/unifiedHistory.js 의 mountUnifiedHistory 가 그린다(사이트마다 같은 화면).
 */
export default function UnifiedHistoryTab({ email, seed, seedKey }) {
  const hostRef = useRef(null);
  const { lang } = useI18n();
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const inst = mountUnifiedHistory(el, {
      site: "malmun",
      email: email || "",
      seed: seed || null,
      lang: lang || "ko",
      theme: "light",
    });
    return () => {
      try { inst.destroy(); } catch (e) { /* 무시 */ }
    };
  }, [email, seedKey, lang]);
  return <div ref={hostRef} data-unified-history="malmun" />;
}
