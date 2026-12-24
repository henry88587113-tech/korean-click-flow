import React, { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 🏛️ TOPIK 모의 시험장 — 문항 1개 (객관식 · 듣기 · 순서 배열 · 쓰기)
 *   · 시험 중에는 해설(why)을 절대 보여 주지 않는다 — 제출 뒤 결과 화면에서만 연다.
 *   · 듣기는 브라우저 내장 speechSynthesis(ko-KR 보이스 우선 · ₩0)로 읽어 준다. 재생 횟수 표시.
 *   · 보기 번호는 OMR처럼 ①②③④ 원형 버튼.
 */
function pickKoreanVoice() {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  return voices.find((v) => /^ko[-_]KR/i.test(v.lang)) || voices.find((v) => /^ko/i.test(v.lang)) || null;
}

function ttsAvailable() {
  return typeof window !== "undefined" && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === "function";
}

const CIRCLE = ["①", "②", "③", "④", "⑤", "⑥"];

export default function TopikMockQuestion({ q, number, total, value, onChange, plays = 0, onPlay }) {
  const { t } = useI18n();
  const [speaking, setSpeaking] = useState(false);
  const supported = ttsAvailable();

  useEffect(() => {
    setSpeaking(false);
    return () => {
      try { if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* noop */ }
    };
  }, [q.id]);

  const speak = useCallback(() => {
    if (!supported || !q.audioText) return;
    try {
      window.speechSynthesis.cancel();
      const u = new window.SpeechSynthesisUtterance(q.audioText);
      u.lang = "ko-KR";
      u.rate = 0.95;
      const voice = pickKoreanVoice();
      if (voice) u.voice = voice;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
      if (onPlay) onPlay();
    } catch (e) {
      setSpeaking(false);
    }
  }, [supported, q.audioText, onPlay]);

  /* ── 쓰기 (TOPIK II 51~54) ── */
  if (q.kind === "writing") {
    const text = String(value || "");
    const len = text.replace(/\s/g, "").length;
    return (
      <div
        data-testid="topik-question-card"
        data-qid={q.id}
        data-kind="writing"
        data-writing-kind={q.writingKind}
        className="mt-4 rounded-3xl border-2 border-indigo-200 bg-white p-4 shadow-sm md:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-indigo-700" data-testid="topik-question-number">
            {t("p17.topikMock.questionProgress", { n: number, total })}
          </span>
          <span
            data-testid="topik-point-badge"
            data-points={q.points}
            className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-black text-indigo-700"
          >
            {t("p17.topikMock.pointsBadge", { n: q.points })}
          </span>
        </div>
        <p data-testid="topik-prompt" className="mt-3 whitespace-pre-line break-keep text-[15px] font-black leading-relaxed text-slate-900 md:text-base" dir="auto">
          {q.prompt}
        </p>
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between gap-2">
            <label htmlFor={`tm-w-${q.id}`} className="text-xs font-black text-slate-600">{t("p17.topikMock.writingPromptLabel")}</label>
            <span data-testid="topik-writing-count" data-chars={len} className="text-[11px] font-black text-slate-500">
              {q.minChars > 0
                ? t("p17.topikMock.writingChars", { n: len, min: q.minChars, max: q.maxChars })
                : t("p17.topikMock.writingCharsNoMin", { n: len, max: q.maxChars })}
            </span>
          </div>
          <textarea
            id={`tm-w-${q.id}`}
            data-testid="topik-writing-input"
            value={text}
            onChange={(e) => onChange(e.target.value)}
            placeholder={t("p17.topikMock.writingPlaceholder")}
            rows={q.writingKind === "short" ? 4 : 10}
            className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 p-3 text-[15px] font-semibold leading-relaxed text-slate-900 outline-none focus:border-indigo-400 focus:bg-white"
            dir="auto"
          />
          <p className="mt-1 text-[11px] font-bold text-slate-400">{t("p17.topikMock.savedMark")} ✓</p>
        </div>
        {Array.isArray(q.guide) && q.guide.length ? (
          <div className="mt-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <p className="text-[11.5px] font-black text-slate-600">{t("p17.topikMock.writingGuide")}</p>
            <ul className="mt-1 space-y-0.5 text-[11.5px] font-bold text-slate-500">
              {q.guide.map((g) => <li key={g}>· {g}</li>)}
            </ul>
          </div>
        ) : null}
      </div>
    );
  }

  /* ── 순서 배열 ── */
  if (q.kind === "order") {
    const picked = Array.isArray(value) ? value.map((i) => Number(i)) : [];
    const used = new Set(picked);
    const built = picked.map((i) => q.tokens[i]).join(" ");
    return (
      <div data-testid="topik-question-card" data-qid={q.id} data-kind="order" className="mt-4 rounded-3xl border-2 border-indigo-200 bg-white p-4 shadow-sm md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-indigo-700" data-testid="topik-question-number">
            {t("p17.topikMock.questionProgress", { n: number, total })}
          </span>
          <span
            data-testid="topik-point-badge"
            data-points={q.points}
            className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-black text-indigo-700"
          >
            {t("p17.topikMock.pointsBadge", { n: q.points })}
          </span>
        </div>
        <p data-testid="topik-prompt" className="mt-3 break-keep text-[15px] font-black leading-relaxed text-slate-900 md:text-base" dir="auto">
          {q.prompt}
        </p>
        {q.passage ? (
          <p data-testid="topik-passage" className="mt-3 whitespace-pre-line rounded-2xl bg-slate-50 p-3 text-[14px] font-semibold leading-relaxed text-slate-800 ring-1 ring-slate-200" dir="auto">
            {q.passage}
          </p>
        ) : null}

        <div data-testid="topik-order-answer" className="mt-4 min-h-[56px] rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/60 p-3 text-[15px] font-black leading-relaxed text-slate-900" dir="auto">
          {built || <span className="text-[12px] font-bold text-indigo-400">👇</span>}
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-400">{t("p17.topikMock.tapHint")}</span>
          <button
            type="button"
            data-testid="topik-order-clear"
            onClick={() => onChange([])}
            disabled={!picked.length}
            className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-black text-slate-600 hover:border-rose-300 hover:text-rose-600 disabled:opacity-40"
          >
            ↺
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {q.tokens.map((tk, i) => {
            const isUsed = used.has(i);
            return (
              <button
                key={`${tk}-${i}`}
                type="button"
                data-testid="topik-order-chip"
                data-index={i}
                data-used={isUsed ? "1" : "0"}
                disabled={isUsed}
                onClick={() => onChange([...picked, i])}
                className={`min-h-[48px] rounded-2xl border-2 px-3.5 py-2 text-[14px] font-black transition ${
                  isUsed
                    ? "border-slate-100 bg-slate-100 text-slate-300"
                    : "border-indigo-300 bg-white text-slate-800 shadow-sm hover:border-indigo-500 hover:bg-indigo-50"
                }`}
              >
                {tk}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ── 객관식 (읽기 · 듣기) ── */
  const selected = String(value ?? "");
  return (
    <div data-testid="topik-question-card" data-qid={q.id} data-kind="choice" data-section={q.section} className="mt-4 rounded-3xl border-2 border-indigo-200 bg-white p-4 shadow-sm md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black text-indigo-700" data-testid="topik-question-number">
          {t("p17.topikMock.questionProgress", { n: number, total })}
        </span>
        <span className="flex items-center gap-1.5">
          {q.type === "listening" ? (
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-black text-sky-700">🎧 {t("p17.topikMock.secListening")}</span>
          ) : null}
          <span
            data-testid="topik-point-badge"
            data-points={q.points}
            className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-black text-indigo-700"
          >
            {t("p17.topikMock.pointsBadge", { n: q.points })}
          </span>
        </span>
      </div>

      <p data-testid="topik-prompt" className="mt-3 break-keep text-[15px] font-black leading-relaxed text-slate-900 md:text-base" dir="auto">
        {q.prompt}
      </p>

      {q.audioText ? (
        <div className="mt-3 rounded-2xl bg-sky-50 p-3 ring-1 ring-sky-200">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="topik-listen-btn"
              onClick={speak}
              disabled={!supported}
              className={`min-h-[56px] flex-1 rounded-2xl px-4 text-base font-black text-white shadow-md transition disabled:opacity-50 ${
                plays > 0 ? "bg-sky-600 hover:bg-sky-700" : "bg-indigo-600 hover:bg-indigo-700"
              }`}
            >
              🔊 {plays > 0 ? t("p17.topikMock.listenReplay") : t("p17.topikMock.listenPlay")}
              {speaking ? " …" : ""}
            </button>
            <span data-testid="topik-listen-count" data-plays={plays} className="rounded-full bg-white px-3 py-1 text-xs font-black text-sky-700 ring-1 ring-sky-200">
              {t("p17.topikMock.listenCount", { n: plays })}
            </span>
          </div>
          <p className="mt-2 break-keep text-[11px] font-bold text-sky-700">
            {supported ? t("p17.topikMock.listenHint") : t("p17.topikMock.ttsUnsupported")}
          </p>
        </div>
      ) : null}

      {q.passage ? (
        <p data-testid="topik-passage" className="mt-3 whitespace-pre-line rounded-2xl bg-slate-50 p-3 text-[14.5px] font-semibold leading-relaxed text-slate-800 ring-1 ring-slate-200 md:text-[15px]" dir="auto">
          {q.passage}
        </p>
      ) : null}

      <div className="mt-4 grid gap-2" data-testid="topik-options">
        {q.options.map((opt, i) => {
          const isSel = selected === opt;
          return (
            <button
              key={`${opt}-${i}`}
              type="button"
              data-testid="topik-option"
              data-index={i}
              data-selected={isSel ? "1" : "0"}
              onClick={() => onChange(opt)}
              className={`flex min-h-[56px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 text-left text-[14.5px] font-bold leading-relaxed transition md:text-[15px] ${
                isSel
                  ? "border-indigo-600 bg-indigo-50 text-indigo-950 shadow-md ring-2 ring-indigo-200"
                  : "border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40"
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg font-black ${
                  isSel ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"
                }`}
                aria-hidden="true"
              >
                {CIRCLE[i] || i + 1}
              </span>
              <span className="min-w-0 flex-1" dir="auto">{opt}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
