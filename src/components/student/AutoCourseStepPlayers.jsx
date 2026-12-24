import React, { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import {
  SPEECH_PASS_SCORE,
  isOrderCorrect,
  isTypingCorrect,
  speechSimilarity,
} from "@/lib/autoStudy";

/* ───────────────────────── 공통 조각 ───────────────────────── */

function QuestionDots({ total, index }) {
  return (
    <div className="flex items-center gap-1.5" aria-hidden="true">
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full ${i < index ? "bg-emerald-500" : i === index ? "bg-amber-400" : "bg-slate-200"}`}
        />
      ))}
    </div>
  );
}

function nextStepLabel(t, isLast) {
  return isLast ? t("p15.autoCourse.finishStep") : t("p15.autoCourse.nextQuestion");
}

/* ───────────────────────── Step 1 · 그림·동사 타이핑 ───────────────────────── */

export function StepTypingPlayer({ stepMeta, questions = [], onComplete, busy = false }) {
  const { t } = useI18n();
  const [idx, setIdx] = useState(0);
  const [input, setInput] = useState("");
  const [feedback, setFeedback] = useState(null); // { ok, answer }
  const [correctCount, setCorrectCount] = useState(0);
  const startedAtRef = useRef(Date.now());
  const wrongRef = useRef([]);
  const inputRef = useRef(null);

  const q = questions[idx] || null;
  const isLast = idx >= questions.length - 1;

  useEffect(() => {
    if (q && !feedback && inputRef.current) {
      const timer = setTimeout(() => {
        try { inputRef.current?.focus(); } catch (e) { /* noop */ }
      }, 60);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [idx, q, feedback]);

  useEffect(() => {
    startedAtRef.current = Date.now();
    wrongRef.current = [];
  }, [stepMeta?.step]);

  if (!q) {
    return (
      <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700" data-testid="typing-empty">
        {t("p15.autoCourse.noQuestions")}
      </p>
    );
  }

  const submit = () => {
    if (feedback || busy) return;
    const ok = isTypingCorrect(input, q.accepted);
    setFeedback({ ok, answer: q.answer });
    if (ok) setCorrectCount((n) => n + 1);
    else {
      // 2단계: 틀린 문항을 기록에 남겨 목요일 방탈출이 '오답 우선'으로 다시 낸다
      wrongRef.current = [...wrongRef.current, {
        id: q.id, type: q.type, prompt: q.prompt, answer: q.answer, accepted: q.accepted,
        hint: q.hint, meaning: q.meaning, imageUrl: q.imageUrl, hintWords: q.hintWords,
      }].slice(0, 5);
    }
  };

  const next = () => {
    if (!feedback) return;
    if (isLast) {
      const total = questions.length;
      const correct = correctCount;
      const minutes = Math.max(1, Math.min(10, Math.round((Date.now() - startedAtRef.current) / 60000)));
      onComplete({ total, correct, accuracy: total ? Math.round((correct / total) * 100) : 0, score: total ? Math.round((correct / total) * 100) : 0, minutes, wrong: wrongRef.current.slice(0, 5) });
      return;
    }
    setIdx((i) => i + 1);
    setInput("");
    setFeedback(null);
  };

  const tenseLabel = q.type === "verb_tense" ? t(`p15.autoCourse.tense_${q.tense}`) : "";

  return (
    <div data-testid="step1-player" data-question-type={q.type} className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black text-slate-500" data-testid="typing-progress">
          {t("p15.autoCourse.questionN", { n: idx + 1, total: questions.length })}
        </span>
        <QuestionDots total={questions.length} index={idx} />
      </div>

      <div className="mt-3 rounded-2xl border-2 border-amber-200 bg-white p-4">
        {q.type === "image_word" ? (
          <>
            <p className="text-sm font-black text-slate-800">{t("p15.autoCourse.imagePrompt")}</p>
                        <div className="mt-2 flex min-h-[140px] items-center justify-center overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200">
              <img
                src={q.imageUrl}
                alt={t("p15.autoCourse.imageAlt")}
                data-testid="typing-image"
                loading="eager"
                className="mx-auto max-h-56 min-h-[120px] w-full object-contain"
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black text-slate-500">{t("p15.autoCourse.wordBankLabel")}</span>
              {(q.hintWords || []).map((w) => (
                <span
                  key={w}
                  data-testid="typing-hint-word"
                  className="rounded-lg bg-amber-50 px-2 py-1 text-xs font-black text-amber-900 ring-1 ring-amber-200"
                >
                  {w}
                </span>
              ))}
            </div>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-black text-violet-800" data-testid="typing-tense-badge">
              {tenseLabel}
            </span>
            <p className="mt-2 break-keep text-lg font-black leading-relaxed text-slate-900 md:text-xl" data-testid="typing-prompt" dir="auto">
              {q.prompt}
            </p>
            <p className="mt-1 text-xs font-bold text-slate-500">
              {t("p15.autoCourse.baseVerbLabel", { verb: q.hint || "" })}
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
            data-testid="typing-answer-input"
            value={input}
            disabled={!!feedback || busy}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
            placeholder={t("p15.autoCourse.typePlaceholder")}
            className="min-h-[52px] flex-1 rounded-2xl border-2 border-slate-200 px-4 text-base font-bold text-slate-900 outline-none focus:border-amber-400 disabled:bg-slate-50"
          />
          <button
            type="button"
            data-testid="typing-submit"
            onClick={submit}
            disabled={!input.trim() || !!feedback || busy}
            className="min-h-[52px] rounded-2xl bg-amber-500 px-6 text-base font-black text-white shadow transition hover:bg-amber-600 disabled:opacity-50"
          >
            {t("p15.autoCourse.check")}
          </button>
        </div>

        {feedback ? (
          <div
            data-testid="typing-feedback"
            data-correct={feedback.ok ? "1" : "0"}
            className={`mt-3 rounded-2xl px-4 py-3 text-sm font-black ${feedback.ok ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-1 ring-rose-200"}`}
          >
            {feedback.ok ? (
              <span>✅ {t("p15.autoCourse.correctMsg")}</span>
            ) : (
              <span>✏️ {t("p15.autoCourse.wrongMsg", { answer: feedback.answer })}</span>
            )}
            <button
              type="button"
              data-testid="typing-next"
              onClick={next}
              disabled={busy}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-black text-white transition hover:bg-slate-700 disabled:opacity-60"
            >
              {nextStepLabel(t, isLast)} →
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ───────────────────────── Step 2 · 문장 나열·만들기 ───────────────────────── */

export function StepSentenceOrderPlayer({ questions = [], onComplete, busy = false }) {
  const { t } = useI18n();
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState([]); // [{ token, key }]
  const [feedback, setFeedback] = useState(null);
  const [correctCount, setCorrectCount] = useState(0);
  const startedAtRef = useRef(Date.now());
  const wrongRef = useRef([]);

  const q = questions[idx] || null;
  const isLast = idx >= questions.length - 1;

  // 문제마다 토큰에 고유 키(index) 부여 — 같은 낱말이 두 번 나와도 구분
  const chips = useMemo(() => (q ? (q.tokens || []).map((token, i) => ({ token, key: `${i}:${token}` })) : []), [q]);
  const usedKeys = useMemo(() => new Set(selected.map((s) => s.key)), [selected]);
  const available = chips.filter((c) => !usedKeys.has(c.key));

  useEffect(() => {
    startedAtRef.current = Date.now();
  }, []);

  if (!q) {
    return <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{t("p15.autoCourse.noQuestions")}</p>;
  }

  const addChip = (chip) => {
    if (feedback || busy) return;
    setSelected((prev) => [...prev, chip]);
  };
  const removeAt = (i) => {
    if (feedback || busy) return;
    setSelected((prev) => prev.filter((_, j) => j !== i));
  };
  const check = () => {
    if (feedback || busy || selected.length !== chips.length) return;
    const ok = isOrderCorrect(selected.map((s) => s.token), q);
    setFeedback({ ok });
    if (ok) setCorrectCount((n) => n + 1);
    else {
      wrongRef.current = [...wrongRef.current, {
        id: q.id, type: "sentence_order", prompt: q.answer, answer: q.answer,
        correctOrder: q.correctOrder, acceptedAnswers: q.acceptedAnswers, meaning: q.meaning,
      }].slice(0, 5);
    }
  };
  const next = () => {
    if (!feedback) return;
    if (isLast) {
      const total = questions.length;
      const correct = correctCount;
      const minutes = Math.max(1, Math.min(10, Math.round((Date.now() - startedAtRef.current) / 60000)));
      onComplete({ total, correct, accuracy: total ? Math.round((correct / total) * 100) : 0, score: total ? Math.round((correct / total) * 100) : 0, minutes, wrong: wrongRef.current.slice(0, 5) });
      return;
    }
    setIdx((i) => i + 1);
    setSelected([]);
    setFeedback(null);
  };

  return (
    <div data-testid="step2-player" className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black text-slate-500" data-testid="order-progress">
          {t("p15.autoCourse.questionN", { n: idx + 1, total: questions.length })}
        </span>
        <QuestionDots total={questions.length} index={idx} />
      </div>

      <div className="mt-3 rounded-2xl border-2 border-sky-200 bg-white p-4">
        <p className="text-sm font-black text-slate-800">{t("p15.autoCourse.orderPrompt")}</p>
        {q.meaning ? <p className="mt-1 text-xs font-bold text-slate-500" lang="en" data-testid="order-meaning">({q.meaning})</p> : null}

        {/* 내가 고른 조각 */}
        <div
          data-testid="order-answer-area"
          className={`mt-3 flex min-h-[64px] flex-wrap items-center gap-2 rounded-2xl border-2 border-dashed p-2.5 ${
            feedback ? (feedback.ok ? "border-emerald-300 bg-emerald-50" : "border-rose-300 bg-rose-50") : "border-sky-200 bg-sky-50/50"
          }`}
        >
          {selected.length === 0 ? (
            <span className="text-xs font-bold text-slate-400">{t("p15.autoCourse.orderEmptyHint")}</span>
          ) : (
            selected.map((s, i) => (
              <button
                key={s.key}
                type="button"
                data-testid="order-selected-chip"
                onClick={() => removeAt(i)}
                className="rounded-xl bg-sky-500 px-3 py-2 text-sm font-black text-white shadow-sm active:scale-95"
              >
                {s.token}
              </button>
            ))
          )}
        </div>

        {/* 아직 안 쓴 조각 */}
        <div className="mt-3 flex flex-wrap gap-2" data-testid="order-chips">
          {available.map((c) => (
            <button
              key={c.key}
              type="button"
              data-testid="order-chip"
              disabled={!!feedback || busy}
              onClick={() => addChip(c)}
              className="min-h-[44px] rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-black text-slate-700 shadow-sm transition hover:border-sky-400 active:scale-95 disabled:opacity-50"
            >
              {c.token}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="order-clear"
            onClick={() => setSelected([])}
            disabled={!selected.length || !!feedback || busy}
            className="min-h-[48px] rounded-2xl border-2 border-slate-200 px-4 text-sm font-black text-slate-600 disabled:opacity-40"
          >
            {t("p15.autoCourse.clear")}
          </button>
          <button
            type="button"
            data-testid="order-submit"
            onClick={check}
            disabled={selected.length !== chips.length || !!feedback || busy}
            className="min-h-[48px] flex-1 rounded-2xl bg-sky-500 px-6 text-base font-black text-white shadow transition hover:bg-sky-600 disabled:opacity-50"
          >
            {t("p15.autoCourse.check")}
          </button>
        </div>

        {feedback ? (
          <div
            data-testid="order-feedback"
            data-correct={feedback.ok ? "1" : "0"}
            className={`mt-3 rounded-2xl px-4 py-3 text-sm font-black ${feedback.ok ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-rose-50 text-rose-800 ring-1 ring-rose-200"}`}
          >
            {feedback.ok ? (
              <span>✅ {t("p15.autoCourse.correctOrderMsg", { sentence: q.answer })}</span>
            ) : (
              <span>🧩 {t("p15.autoCourse.wrongOrderMsg", { answer: q.answer })}</span>
            )}
            <button
              type="button"
              data-testid="order-next"
              onClick={next}
              disabled={busy}
              className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-sm font-black text-white transition hover:bg-slate-700 disabled:opacity-60"
            >
              {nextStepLabel(t, isLast)} →
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ───────────────────────── Step 3 · 듣고 따라 말하기 (0.75배속 → 1배속) ───────────────────────── */

function pickKoreanVoice() {
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.find((v) => /^ko[-_]KR/i.test(v.lang)) || voices.find((v) => /^ko/i.test(v.lang)) || null;
  } catch (e) {
    return null;
  }
}

export function StepSpeakPlayer({ questions = [], onComplete, busy = false }) {
  const { t } = useI18n();
  const [idx, setIdx] = useState(0);
  const [stage, setStage] = useState("listen"); // listen | try | result
  const [result, setResult] = useState(null); // { ok, heard, mode: 'mic' | 'self' }
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState("");
  const [normalPlayed, setNormalPlayed] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const startedAtRef = useRef(Date.now());
  const recognitionRef = useRef(null);

  const q = questions[idx] || null;
  const isLast = idx >= questions.length - 1;
  const ttsSupported = typeof window !== "undefined" && !!window.speechSynthesis;
  const recognitionSupported = typeof window !== "undefined" && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    startedAtRef.current = Date.now();
    return () => {
      try { window.speechSynthesis?.cancel(); } catch (e) { /* noop */ }
      try { recognitionRef.current?.abort?.(); } catch (e) { /* noop */ }
    };
  }, []);

  useEffect(() => {
    try { window.speechSynthesis?.cancel(); } catch (e) { /* noop */ }
  }, [idx]);

  if (!q) {
    return <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{t("p15.autoCourse.noQuestions")}</p>;
  }

  const speak = (rate) => {
    if (!ttsSupported) return;
    try {
      window.speechSynthesis.cancel();
      const u = new window.SpeechSynthesisUtterance(q.sentence);
      u.lang = "ko-KR";
      u.rate = rate;
      const voice = pickKoreanVoice();
      if (voice) u.voice = voice;
      window.speechSynthesis.speak(u);
    } catch (e) {
      /* 소리 재생 실패 — 화면은 그대로 */
    }
  };

  const finishAttempt = (ok, text, mode) => {
    setResult({ ok: !!ok, heard: text || "", mode });
    setStage("result");
    if (ok) setCorrectCount((n) => n + 1);
  };

  const startMic = () => {
    if (listening || busy || stage === "result") return;
    setMicError("");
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
        finishAttempt(bestSim >= SPEECH_PASS_SCORE, best, "mic");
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

  const next = () => {
    if (stage !== "result") return;
    if (isLast) {
      const total = questions.length;
      const correct = correctCount;
      const minutes = Math.max(1, Math.min(10, Math.round((Date.now() - startedAtRef.current) / 60000)));
      onComplete({ total, correct, accuracy: total ? Math.round((correct / total) * 100) : 0, score: total ? Math.round((correct / total) * 100) : 0, minutes });
      return;
    }
    setIdx((i) => i + 1);
    setStage("listen");
    setResult(null);
    setMicError("");
    setNormalPlayed(false);
    setListening(false);
  };

  return (
    <div data-testid="step3-player" className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-black text-slate-500" data-testid="speak-progress">
          {t("p15.autoCourse.questionN", { n: idx + 1, total: questions.length })}
        </span>
        <QuestionDots total={questions.length} index={idx} />
      </div>

      <div className="mt-3 rounded-2xl border-2 border-emerald-200 bg-white p-4">
        <p className="break-keep text-lg font-black leading-relaxed text-slate-900 md:text-xl" data-testid="speak-sentence" dir="auto">
          {q.sentence}
        </p>
        {q.meaning ? <p className="mt-1 text-xs font-bold text-slate-500" lang="en">({q.meaning})</p> : null}
        {!ttsSupported ? (
          <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">{t("p15.autoCourse.ttsUnsupported")}</p>
        ) : null}

        {/* 1) 0.75배속으로 듣기 */}
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            data-testid="speak-play-slow"
            onClick={() => speak(0.75)}
            disabled={!ttsSupported}
            className="min-h-[56px] rounded-2xl bg-emerald-500 px-4 text-base font-black text-white shadow transition hover:bg-emerald-600 disabled:opacity-50"
          >
            🐢 {t("p15.autoCourse.playSlow")}
          </button>
          <button
            type="button"
            data-testid="speak-play-normal"
            onClick={() => { speak(1); setNormalPlayed(true); }}
            disabled={!ttsSupported}
            className="min-h-[56px] rounded-2xl border-2 border-emerald-300 bg-white px-4 text-base font-black text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"
          >
            🐇 {t("p15.autoCourse.playNormal")}
          </button>
        </div>

        {/* 2) 따라 말하기 */}
        {stage !== "result" ? (
          <div className="mt-3">
            <button
              type="button"
              data-testid="speak-try"
              onClick={startMic}
              disabled={listening || busy || !recognitionSupported}
              className="flex min-h-[56px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-base font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-50"
            >
              {listening ? `🎙️ ${t("p15.autoCourse.listening")}` : `🎤 ${t("p15.autoCourse.trySpeak")}`}
            </button>
            <div className="mt-2 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200">
              {(!recognitionSupported || micError) ? (
                <p className="break-keep text-[11.5px] font-bold text-slate-500" data-testid="speak-mic-hint">
                  {micError === "not-allowed" || micError === "service-not-allowed"
                    ? t("p15.autoCourse.micDenied")
                    : t("p15.autoCourse.micUnsupported")}
                </p>
              ) : null}
              <button
                type="button"
                data-testid="speak-self-confirm"
                onClick={() => finishAttempt(true, "", "self")}
                disabled={busy}
                className="mt-1 min-h-[48px] w-full rounded-xl bg-white px-4 text-sm font-black text-emerald-700 ring-2 ring-emerald-300 transition hover:bg-emerald-50"
              >
                ✅ {t("p15.autoCourse.selfConfirm")}
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] font-bold text-slate-400">
              {t("p15.autoCourse.speakTip")}
              {normalPlayed ? "" : ` · ${t("p15.autoCourse.normalNextHint")}`}
            </p>
          </div>
        ) : (
          <div
            data-testid="speak-feedback"
            data-correct={result?.ok ? "1" : "0"}
            data-mode={result?.mode || ""}
            className={`mt-3 rounded-2xl px-4 py-3 text-sm font-black ${result?.ok ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"}`}
          >
            {result?.mode === "mic" ? (
              result.ok ? (
                <p>🎉 {t("p15.autoCourse.speakGreat", { heard: result.heard })}</p>
              ) : (
                <p>🔁 {t("p15.autoCourse.speakTryAgain", { heard: result.heard || "…" })}</p>
              )
            ) : (
              <p>🎤 {t("p15.autoCourse.speakSelfDone")}</p>
            )}
            <p className="mt-1 text-[11.5px] font-bold opacity-80">🐇 {t("p15.autoCourse.playNormalHint")}</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              {!result?.ok ? (
                <button
                  type="button"
                  data-testid="speak-retry"
                  onClick={() => { setResult(null); setStage("listen"); }}
                  className="min-h-[48px] flex-1 rounded-xl border-2 border-amber-300 bg-white px-4 text-sm font-black text-amber-700"
                >
                  🎤 {t("p15.autoCourse.retrySpeak")}
                </button>
              ) : null}
              <button
                type="button"
                data-testid="speak-next"
                onClick={next}
                disabled={busy}
                className="min-h-[48px] flex-1 rounded-xl bg-slate-900 px-4 text-sm font-black text-white transition hover:bg-slate-700 disabled:opacity-60"
              >
                {nextStepLabel(t, isLast)} →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
