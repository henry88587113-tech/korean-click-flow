import React, { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import { SPEECH_PASS_SCORE, speechSimilarity } from "@/lib/autoStudy";

/**
 * 📝 레벨 종합 시험 — 문항 하나를 풀는 카드 (6개 영역 공용)
 *   choice(단어 체크·빈칸 채우기) · typing(그림·문장 타이핑) · order(문장 나열) · listening(듣기 객관식) · speak(말하기 따라 읽기)
 *   응시 중에는 정답을 알려 주지 않는다(시험). 답을 내면 onSubmit(value) 로 넘긴다.
 */
function pickKoreanVoice() {
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.find((v) => /^ko[-_]KR/i.test(v.lang)) || voices.find((v) => /^ko/i.test(v.lang)) || null;
  } catch (e) {
    return null;
  }
}

export default function LevelExamQuestion({ q, areaMeta, areaIndex, areaCount, number, total, onSubmit, busy }) {
  const { t } = useI18n();
  const [selected, setSelected] = useState("");
  const [input, setInput] = useState("");
  const [picked, setPicked] = useState([]); // [{token, key}]
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState(null); // { text, sim, ok }
  const [micError, setMicError] = useState("");
  const [played, setPlayed] = useState(false);
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);

  const ttsSupported = typeof window !== "undefined" && !!window.speechSynthesis;
  const recognitionSupported = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  const chips = useMemo(() => (q ? (q.tokens || []).map((token, i) => ({ token, key: `${i}:${token}` })) : []), [q]);
  const usedKeys = useMemo(() => new Set(picked.map((p) => p.key)), [picked]);
  const available = chips.filter((c) => !usedKeys.has(c.key));

  useEffect(() => {
    try { window.speechSynthesis?.cancel(); } catch (e) { /* noop */ }
    return () => {
      try { window.speechSynthesis?.cancel(); } catch (e) { /* noop */ }
      try { recognitionRef.current?.abort?.(); } catch (e) { /* noop */ }
    };
  }, [q?.id]);

  useEffect(() => {
    if (q && (q.type === "typing" || q.sub === "blank") && inputRef.current) {
      const timer = setTimeout(() => { try { inputRef.current?.focus(); } catch (e) { /* noop */ } }, 80);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [q]);

  if (!q) return null;

  const speak = (text, rate = 1) => {
    if (!ttsSupported) return;
    try {
      window.speechSynthesis.cancel();
      const u = new window.SpeechSynthesisUtterance(text);
      u.lang = "ko-KR";
      u.rate = rate;
      const voice = pickKoreanVoice();
      if (voice) u.voice = voice;
      window.speechSynthesis.speak(u);
      setPlayed(true);
    } catch (e) { /* noop */ }
  };

  const submit = (value) => {
    if (busy) return;
    onSubmit(value);
  };

  const pickOption = (opt) => {
    if (busy) return;
    setSelected(opt);
    submit(opt); // 시험은 한 번 누르면 바로 다음 문항으로 (2번 누르는 번거로움 없이)
  };

  const addChip = (chip) => {
    if (busy) return;
    setPicked((prev) => [...prev, chip]);
  };
  const removeAt = (i) => {
    if (busy) return;
    setPicked((prev) => prev.filter((_, j) => j !== i));
  };
  const submitOrder = () => {
    if (busy || picked.length !== chips.length) return;
    submit(picked.map((p) => p.token));
  };

  const startMic = () => {
    if (listening || busy) return;
    setMicError("");
    setHeard(null);
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) {
      setMicError("unsupported");
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = "ko-KR";
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      rec.onresult = (ev) => {
        const results = ev.results || [];
        let best = "";
        let bestSim = -1;
        for (let i = 0; i < results.length; i += 1) {
          const alt = results[i];
          for (let j = 0; j < (alt.length || 1); j += 1) {
            const text = alt[j]?.transcript || "";
            const sim = speechSimilarity(text, q.sentence);
            if (sim > bestSim) { bestSim = sim; best = text; }
          }
        }
        setListening(false);
        const ok = bestSim >= SPEECH_PASS_SCORE;
        setHeard({ text: best, sim: bestSim, ok });
        if (ok) submit({ mode: "mic", heard: best });
      };
      rec.onerror = (ev) => {
        setListening(false);
        setMicError(ev?.error || "error");
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch (e) {
      setListening(false);
      setMicError("error");
    }
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span data-testid="exam-area-label" className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-black text-indigo-800">
        {areaMeta?.emoji} {areaMeta ? t(areaMeta.titleKey) : ""} · {areaIndex + 1}/{areaCount}
      </span>
      <span data-testid="exam-question-number" className="text-xs font-black text-slate-500">
        {t("p16.levelExam.questionNo", { n: number, total })}
      </span>
    </div>
  );

  const subLabel = q.sub === "vocab_verb"
    ? t("p16.levelExam.typePromptVocab")
    : q.sub === "vocab_word"
      ? t("p16.levelExam.typePromptVocabWord")
      : q.sub === "blank"
        ? t("p16.levelExam.typePromptBlank")
        : q.type === "listening"
          ? t("p16.levelExam.typePromptListening")
          : q.type === "speak"
            ? t("p16.levelExam.typePromptSpeak")
            : q.type === "order"
              ? t("p16.levelExam.typePromptOrder")
              : q.sub === "sentence"
                ? t("p16.levelExam.typePromptTense")
                : t("p16.levelExam.typePromptTyping");

  /* ── 4지선다 (단어 체크 · 빈칸 채우기 · 듣기) ── */
  if (q.type === "choice" || q.type === "listening") {
    const isListening = q.type === "listening";
    return (
      <div data-testid="exam-question-card" data-qtype={q.type} data-sub={q.sub || ""} data-qid={q.id} className="mt-3">
        {header}
        <div className="mt-3 rounded-2xl border-2 border-indigo-200 bg-white p-4 md:p-5">
          <p className="text-xs font-black text-indigo-600">{subLabel}</p>
          {isListening ? (
            <>
              <div className="mt-3 flex flex-col items-center gap-2 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200">
                <button
                  type="button"
                  data-testid="exam-listen-play"
                  onClick={() => speak(q.sentence, 1)}
                  disabled={!ttsSupported || busy}
                  className="flex min-h-[64px] w-full max-w-sm items-center justify-center rounded-2xl bg-indigo-600 px-5 text-lg font-black text-white shadow-md transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  🔊 {played ? t("p16.levelExam.listeningReplay") : t("p16.levelExam.listeningPlay")}
                </button>
                <p className="break-keep text-center text-[11.5px] font-bold text-slate-500">
                  {ttsSupported ? t("p16.levelExam.listeningHint") : t("p16.levelExam.ttsUnsupported")}
                </p>
              </div>
            </>
          ) : (
            <p className="mt-2 break-keep text-lg font-black leading-relaxed text-slate-900 md:text-xl">{q.prompt}</p>
          )}
          <div className="mt-4 grid gap-2 sm:grid-cols-2" data-testid="exam-options">
            {(q.options || []).map((opt, i) => (
              <button
                key={`${i}:${opt}`}
                type="button"
                data-testid="exam-option"
                onClick={() => pickOption(opt)}
                disabled={busy}
                className={`min-h-[56px] rounded-2xl border-2 px-4 py-2 text-left text-base font-black transition active:scale-[0.99] ${
                  selected === opt
                    ? "border-indigo-500 bg-indigo-50 text-indigo-900"
                    : "border-slate-200 bg-white text-slate-800 hover:border-indigo-400 hover:bg-indigo-50/40"
                } disabled:opacity-60`}
              >
                <span className="mr-1.5 text-indigo-500">{i + 1}.</span>
                {opt}
              </button>
            ))}
          </div>
          {isListening && played ? (
            <p className="mt-3 break-keep rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-500">{t("p16.levelExam.typePromptListening")}</p>
          ) : null}
        </div>
      </div>
    );
  }

  /* ── 타이핑 (그림 낱말 · 문장 속 동사) ── */
  if (q.type === "typing") {
    const isPicture = q.sub === "picture";
    return (
      <div data-testid="exam-question-card" data-qtype="typing" data-sub={q.sub || ""} data-qid={q.id} className="mt-3">
        {header}
        <div className="mt-3 rounded-2xl border-2 border-indigo-200 bg-white p-4 md:p-5">
          <p className="text-xs font-black text-indigo-600">{subLabel}</p>
          {isPicture ? (
            <>
              <div className="mt-2 flex min-h-[150px] items-center justify-center overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200">
                <img src={q.imageUrl} alt={t("p16.levelExam.typePromptTyping")} data-testid="exam-image" className="mx-auto max-h-56 min-h-[120px] w-full object-contain" />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-black text-slate-500">{t("p16.levelExam.wordBankLabel")}</span>
                {(q.hintWords || []).map((w) => (
                  <span key={w} data-testid="exam-hint-word" className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-black text-amber-900 ring-1 ring-amber-200">{w}</span>
                ))}
              </div>
            </>
          ) : (
            <>
              {q.tense ? (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-black text-violet-800">
                  {t(`p15.autoStudy.tense_${q.tense}`)}
                </span>
              ) : null}
              <p className="mt-2 break-keep text-lg font-black leading-relaxed text-slate-900 md:text-xl" data-testid="exam-typing-prompt" dir="auto">
                {q.prompt}
              </p>
              <p className="mt-1 break-keep text-xs font-bold text-slate-500">
                {q.hint ? `${t("p16.levelExam.baseVerbLabel", { verb: q.hint })}` : ""}
                {q.meaning ? <span className="ml-2 text-slate-400" lang="en">({q.meaning})</span> : null}
              </p>
            </>
          )}
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              ref={inputRef}
              type="text"
              dir="auto"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              data-testid="exam-typing-input"
              value={input}
              disabled={busy}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && input.trim()) submit(input); }}
              placeholder={t("p16.levelExam.typePlaceholder")}
              className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-200 px-4 text-base font-bold text-slate-900 outline-none focus:border-indigo-400 disabled:bg-slate-50"
            />
            <button
              type="button"
              data-testid="exam-typing-submit"
              onClick={() => submit(input)}
              disabled={!input.trim() || busy}
              className="min-h-[52px] rounded-2xl bg-indigo-600 px-6 text-base font-black text-white shadow transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {t("p16.levelExam.check")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── 문장 나열 ── */
  if (q.type === "order") {
    return (
      <div data-testid="exam-question-card" data-qtype="order" data-qid={q.id} className="mt-3">
        {header}
        <div className="mt-3 rounded-2xl border-2 border-indigo-200 bg-white p-4 md:p-5">
          <p className="text-xs font-black text-indigo-600">{subLabel}</p>
          {q.meaning ? <p className="mt-1 break-keep text-xs font-bold text-slate-500" lang="en">({q.meaning})</p> : null}
          <div data-testid="exam-order-answer" className="mt-3 flex min-h-[64px] flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed border-sky-200 bg-sky-50/50 p-2.5">
            {picked.length === 0 ? (
              <span className="text-xs font-bold text-slate-400">{t("p16.levelExam.orderEmptyHint")}</span>
            ) : (
              picked.map((p, i) => (
                <button key={p.key} type="button" data-testid="exam-order-selected" onClick={() => removeAt(i)} className="rounded-xl bg-sky-500 px-3 py-2 text-sm font-black text-white shadow-sm active:scale-95">
                  {p.token}
                </button>
              ))
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2" data-testid="exam-order-chips">
            {available.map((c) => (
              <button
                key={c.key}
                type="button"
                data-testid="exam-order-chip"
                disabled={busy}
                onClick={() => addChip(c)}
                className="min-h-[44px] rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-black text-slate-700 shadow-sm transition hover:border-sky-400 active:scale-95 disabled:opacity-50"
              >
                {c.token}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" data-testid="exam-order-clear" onClick={() => setPicked([])} disabled={!picked.length || busy} className="min-h-[48px] rounded-2xl border-2 border-slate-200 px-4 text-sm font-black text-slate-600 disabled:opacity-40">
              {t("p16.levelExam.clear")}
            </button>
            <button
              type="button"
              data-testid="exam-order-submit"
              onClick={submitOrder}
              disabled={picked.length !== chips.length || busy}
              className="min-h-[48px] flex-1 rounded-2xl bg-sky-500 px-6 text-base font-black text-white shadow transition hover:bg-sky-600 disabled:opacity-50"
            >
              {t("p16.levelExam.check")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── 말하기 따라 읽기 ── */
  if (q.type === "speak") {
    return (
      <div data-testid="exam-question-card" data-qtype="speak" data-qid={q.id} className="mt-3">
        {header}
        <div className="mt-3 rounded-2xl border-2 border-emerald-200 bg-white p-4 md:p-5">
          <p className="text-xs font-black text-emerald-700">{subLabel}</p>
          <p className="mt-2 break-keep text-xl font-black leading-relaxed text-slate-900 md:text-2xl" data-testid="exam-speak-sentence" dir="auto">{q.sentence}</p>
          {q.meaning ? <p className="mt-1 break-keep text-xs font-bold text-slate-500" lang="en">({q.meaning})</p> : null}
          {!ttsSupported ? (
            <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">{t("p16.levelExam.ttsUnsupported")}</p>
          ) : null}
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" data-testid="exam-speak-slow" onClick={() => speak(q.sentence, 0.75)} disabled={!ttsSupported || busy} className="min-h-[56px] rounded-2xl bg-emerald-500 px-4 text-base font-black text-white shadow transition hover:bg-emerald-600 disabled:opacity-50">
              🐢 {t("p16.levelExam.speakPlaySlow")}
            </button>
            <button type="button" data-testid="exam-speak-normal" onClick={() => speak(q.sentence, 1)} disabled={!ttsSupported || busy} className="min-h-[56px] rounded-2xl border-2 border-emerald-300 bg-white px-4 text-base font-black text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50">
              🐇 {t("p16.levelExam.speakPlayNormal")}
            </button>
          </div>

          {heard ? (
            <div data-testid="exam-speak-feedback" data-correct={heard.ok ? "1" : "0"} className={`mt-3 rounded-2xl px-4 py-3 text-sm font-black ${heard.ok ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"}`}>
              {heard.ok ? `🎉 ${t("p16.levelExam.speakGreat", { heard: heard.text })}` : `🔁 ${t("p16.levelExam.speakTryAgain", { heard: heard.text || "…" })}`}
              {!heard.ok ? (
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <button type="button" data-testid="exam-speak-retry" onClick={startMic} disabled={listening || busy} className="min-h-[48px] flex-1 rounded-xl border-2 border-amber-300 bg-white px-4 text-sm font-black text-amber-700">
                    🎤 {t("p16.levelExam.trySpeak")}
                  </button>
                  <button type="button" data-testid="exam-speak-self" onClick={() => submit({ mode: "self" })} disabled={busy} className="min-h-[48px] flex-1 rounded-xl bg-white px-4 text-sm font-black text-emerald-700 ring-2 ring-emerald-300">
                    ✅ {t("p16.levelExam.selfConfirm")}
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="mt-3">
              <button
                type="button"
                data-testid="exam-speak-try"
                onClick={startMic}
                disabled={listening || busy || !recognitionSupported}
                className="flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-base font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-50"
              >
                {listening ? `🎙️ ${t("p16.levelExam.listening")}` : `🎤 ${t("p16.levelExam.trySpeak")}`}
              </button>
              {!recognitionSupported || micError ? (
                <p className="mt-2 break-keep text-[11.5px] font-bold text-slate-500" data-testid="exam-speak-mic-hint">
                  {micError === "not-allowed" || micError === "service-not-allowed" ? t("p16.levelExam.micDenied") : t("p16.levelExam.micUnsupported")}
                </p>
              ) : null}
              <button
                type="button"
                data-testid="exam-speak-self"
                onClick={() => submit({ mode: "self" })}
                disabled={busy}
                className="mt-2 min-h-[48px] w-full rounded-xl bg-white px-4 text-sm font-black text-emerald-700 ring-2 ring-emerald-300 transition hover:bg-emerald-50"
              >
                ✅ {t("p16.levelExam.selfConfirm")}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
