import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useI18n } from "@/i18n/I18nContext";
import { speakTutor, stopTutorSpeech, TUTOR_VOICE_KO } from "@/lib/koreanSpeech";
import {
  MALMUN_WORLD_VERBS_URL,
  MIDDLES,
  OBJECT_WORDS,
  PERSON_WORDS,
  PLACE_WORDS,
  SENTENCE_GUIDE_VIDEO_URL,
  SUBJECTS,
  TENSE_CARDS,
  VERBS,
  buildSentence,
  glossFor,
  hasBatchim,
  verbsForMiddle,
  withObjectParticle,
  withPersonParticle,
  withPlaceParticle,
} from "@/lib/sentenceGuide";

/**
 * 🧩 문장 연결 웹진 (#/sentence-guide) — 초등학생 1학년도 한눈에!
 *  · 색깔 짝꿍 조사 규칙: 을/를(노랑 · 받침 자동) · 에(초록 · 장소) · 한테/에게(하늘 · 사람)
 *  · 탭해서 문장 만들기: [누가] + [무엇을·어디에] + [동사] 큰 버튼 3칸 → 완성 문장 + 로마자 + 뜻 + TTS(0.75x)
 *  · 시제 카드: 어제 ⏪ · 지금 · 내일 ⏩
 *  · 말문 월드 60동사 3D 아바타 연습 바로가기 (#/verbs)
 *  드래그·타이핑 0 · 48px+ 큰 터치 버튼 · 모바일 390px 가로 넘침 0
 */
export default function SentenceGuidePage() {
  const { t, lang } = useI18n();

  /* ── 색깔 조사 규칙 — 눌러서 확인하는 단어 ── */
  const [objectWord, setObjectWord] = useState(OBJECT_WORDS[0].word);
  const [placeWord, setPlaceWord] = useState(PLACE_WORDS[0].word);
  const [personWord, setPersonWord] = useState(PERSON_WORDS[0].word);

  /* ── 탭해서 문장 만들기 ── */
  const [subjectId, setSubjectId] = useState(SUBJECTS[0].id);
  const [middleId, setMiddleId] = useState(MIDDLES[0].id);
  const [verbId, setVerbId] = useState("eat");

  const localeKey = lang || "ko";
  const sentence = useMemo(
    () => buildSentence({ subjectId, middleId, verbId, lang: localeKey }),
    [subjectId, middleId, verbId, localeKey]
  );

  /* ── 한국어 TTS (성우 음성 우선 · 브라우저 음성 자동 폴백) ── */
  const speakRef = useRef(null);
  const [playingId, setPlayingId] = useState("");

  const stopSpeaking = useCallback(() => {
    try {
      speakRef.current?.cancel?.();
    } catch (e) {
      /* noop */
    }
    speakRef.current = null;
    try {
      stopTutorSpeech();
    } catch (e) {
      /* noop */
    }
    setPlayingId("");
  }, []);

  const speakKo = useCallback(
    (text, { slow = false, id = "sentence" } = {}) => {
      const value = String(text || "").trim();
      if (!value) return;
      try {
        speakRef.current?.cancel?.();
      } catch (e) {
        /* noop */
      }
      try {
        stopTutorSpeech();
      } catch (e) {
        /* noop */
      }
      setPlayingId(id);
      speakRef.current = speakTutor({
        text: value,
        lang: "ko-KR",
        voice: TUTOR_VOICE_KO,
        rate: slow ? 0.75 : 0.95,
        apiRate: slow ? "-25%" : undefined,
        onEnd: () => setPlayingId((cur) => (cur === id ? "" : cur)),
      });
    },
    []
  );

  useEffect(() => () => stopSpeaking(), [stopSpeaking]);

  const pickSubject = (id) => {
    setSubjectId(id);
    const next = buildSentence({ subjectId: id, middleId, verbId, lang: localeKey });
    speakKo(next.ko, { id: "sentence" });
  };

  const pickMiddle = (id) => {
    const allowed = verbsForMiddle(id);
    const nextVerb = allowed.includes(verbId) ? verbId : allowed[0] || verbId;
    setMiddleId(id);
    setVerbId(nextVerb);
    const next = buildSentence({ subjectId, middleId: id, verbId: nextVerb, lang: localeKey });
    speakKo(next.ko, { id: "sentence" });
  };

  const pickVerb = (id) => {
    setVerbId(id);
    const next = buildSentence({ subjectId, middleId, verbId: id, lang: localeKey });
    speakKo(next.ko, { id: "sentence" });
  };

  const verbOptions = verbsForMiddle(middleId);

  /* ── 색깔 조사 규칙 결과 ── */
  const objectHasBatchim = hasBatchim(objectWord);
  const objectResult = withObjectParticle(objectWord);
  const objectRoman = `${(OBJECT_WORDS.find((w) => w.word === objectWord) || {}).roman || ""}${objectHasBatchim ? "-eul" : "-reul"}`;
  const placeResult = withPlaceParticle(placeWord);
  const placeRoman = `${(PLACE_WORDS.find((w) => w.word === placeWord) || {}).roman || ""}-e`;
  const personPolite = withPersonParticle(personWord, false);
  const personCasual = withPersonParticle(personWord, true);
  const personRoman = `${(PERSON_WORDS.find((w) => w.word === personWord) || {}).roman || ""}-e-ge / -han-te`;

  const particleChipClass = (active, tone) => {
    const base =
      "inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-2 text-base font-black shadow-sm transition active:scale-[0.97]";
    if (tone === "amber") {
      return `${base} ${active ? "border-amber-500 bg-amber-400 text-amber-950 shadow-md" : "border-amber-200 bg-white text-amber-900 hover:bg-amber-50"}`;
    }
    if (tone === "emerald") {
      return `${base} ${active ? "border-emerald-500 bg-emerald-400 text-emerald-950 shadow-md" : "border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50"}`;
    }
    return `${base} ${active ? "border-sky-500 bg-sky-400 text-sky-950 shadow-md" : "border-sky-200 bg-white text-sky-900 hover:bg-sky-50"}`;
  };

  const slotButtonClass = (active, tone) => {
    const base =
      "flex min-h-[56px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 px-3 py-2 text-center font-black shadow-sm transition active:scale-[0.97]";
    if (active) {
      if (tone === "violet") return `${base} border-violet-500 bg-violet-500 text-white shadow-md`;
      if (tone === "amber") return `${base} border-amber-500 bg-amber-400 text-amber-950 shadow-md`;
      if (tone === "emerald") return `${base} border-emerald-500 bg-emerald-400 text-emerald-950 shadow-md`;
      if (tone === "sky") return `${base} border-sky-500 bg-sky-400 text-sky-950 shadow-md`;
      return `${base} border-orange-500 bg-orange-400 text-orange-950 shadow-md`;
    }
    if (tone === "violet") return `${base} border-violet-200 bg-white text-violet-900 hover:bg-violet-50`;
    if (tone === "amber") return `${base} border-amber-200 bg-white text-amber-900 hover:bg-amber-50`;
    if (tone === "emerald") return `${base} border-emerald-200 bg-white text-emerald-900 hover:bg-emerald-50`;
    if (tone === "sky") return `${base} border-sky-200 bg-white text-sky-900 hover:bg-sky-50`;
    return `${base} border-orange-200 bg-white text-orange-900 hover:bg-orange-50`;
  };

  const middleTone = (m) => (m.particle === "object" ? "amber" : m.particle === "place" ? "emerald" : "sky");

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-4 py-8 md:py-12" data-testid="sentence-guide-page">
        {/* ── 히어로 ── */}
        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-violet-500 via-fuchsia-500 to-amber-400 p-5 text-white shadow-lg md:p-9">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-[11.5px] font-black">
            {t("p14.sentenceGuide.badge")}
          </span>
          <h1 className="mt-2 break-keep text-2xl font-black tracking-tight md:text-4xl">
            {t("p14.sentenceGuide.title")}
          </h1>
          <p className="mt-2 max-w-2xl break-keep text-sm font-semibold leading-relaxed text-white/95 md:text-base">
            {t("p14.sentenceGuide.subtitle")}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={MALMUN_WORLD_VERBS_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="sentence-world-cta"
              data-href={MALMUN_WORLD_VERBS_URL}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-black text-fuchsia-700 shadow-md transition hover:-translate-y-0.5 hover:bg-fuchsia-50"
            >
              {t("p14.sentenceGuide.worldCta")}
            </a>
            <a
              href={SENTENCE_GUIDE_VIDEO_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("p14.sentenceGuide.guideVideoAria")}
              data-testid="sentence-guide-video-cta"
              data-href={SENTENCE_GUIDE_VIDEO_URL}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-white/80 bg-white/15 px-5 py-3 text-sm font-black text-white shadow-md backdrop-blur-sm transition hover:-translate-y-0.5 hover:bg-white/25"
            >
              {t("p14.sentenceGuide.guideVideoCta")}
            </a>
          </div>
        </section>

        {/* ── 1) 색깔 짝꿍 조사 규칙 ── */}
        <section className="mt-6 rounded-3xl border-2 border-violet-200 bg-white p-4 shadow-sm md:p-6" data-testid="sentence-guide-rule">
          <h2 className="text-lg font-black text-slate-900 md:text-xl">{t("p14.sentenceGuide.ruleTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p14.sentenceGuide.ruleSub")}</p>

          {/* 조사 공식: [누가] + [무엇을 · 어디에] + [동사] */}
          <div className="mt-4 flex flex-col items-stretch gap-2 sm:flex-row sm:items-stretch" data-testid="sentence-guide-formula">
            <div className="flex min-w-0 flex-1 flex-col items-center justify-center rounded-2xl border-2 border-violet-300 bg-violet-50 px-3 py-3 text-center">
              <span className="text-[11px] font-black uppercase tracking-wide text-violet-700">{t("p14.sentenceGuide.ruleWho")}</span>
              <span data-ko-example="1" className="mt-0.5 text-xl font-black text-slate-900">친구가</span>
              <span className="text-[10.5px] font-bold text-slate-500">chin-gu-ga</span>
            </div>
            <span className="flex items-center justify-center text-2xl font-black text-violet-400" aria-hidden="true">+</span>
            <div className="flex min-w-0 flex-[1.4] flex-col items-center justify-center rounded-2xl border-2 border-amber-300 bg-amber-50 px-3 py-3 text-center">
              <span className="text-[11px] font-black uppercase tracking-wide text-amber-700">{t("p14.sentenceGuide.ruleWhat")}</span>
              <span className="mt-0.5 flex flex-wrap items-center justify-center gap-1.5">
                <span data-ko-example="1" className="rounded-lg bg-amber-300/70 px-1.5 text-xl font-black text-amber-950">사과를</span>
                <span data-ko-example="1" className="rounded-lg bg-emerald-200/80 px-1.5 text-xl font-black text-emerald-950">학교에</span>
                <span data-ko-example="1" className="rounded-lg bg-sky-200/80 px-1.5 text-xl font-black text-sky-950">친구에게</span>
              </span>
            </div>
            <span className="flex items-center justify-center text-2xl font-black text-violet-400" aria-hidden="true">+</span>
            <div className="flex min-w-0 flex-1 flex-col items-center justify-center rounded-2xl border-2 border-orange-300 bg-orange-50 px-3 py-3 text-center">
              <span className="text-[11px] font-black uppercase tracking-wide text-orange-700">{t("p14.sentenceGuide.ruleVerb")}</span>
              <span data-ko-example="1" className="mt-0.5 text-xl font-black text-slate-900">먹어요</span>
              <span className="text-[10.5px] font-bold text-slate-500">meog-eo-yo</span>
            </div>
          </div>

          {/* 3색 카드 */}
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            {/* 🟡 을/를 — 받침 자동 */}
            <div
              data-testid="rule-object"
              className="min-w-0 rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-amber-50 to-white p-4 shadow-sm"
            >
              <h3 className="break-keep text-base font-black text-amber-900">{t("p14.sentenceGuide.yellowTitle")}</h3>
              <p className="mt-1 break-keep text-[12.5px] font-bold text-amber-800/90">{t("p14.sentenceGuide.yellowDesc")}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {OBJECT_WORDS.map((w) => (
                  <button
                    key={w.word}
                    type="button"
                    data-testid={`object-word-${w.word}`}
                    data-batchim={hasBatchim(w.word) ? "1" : "0"}
                    onClick={() => setObjectWord(w.word)}
                    className={particleChipClass(objectWord === w.word, "amber")}
                  >
                    <span aria-hidden="true">{w.emoji}</span>
                    <span data-ko-example="1">{w.word}</span>
                  </button>
                ))}
              </div>
              <div className="mt-3 rounded-2xl border-2 border-amber-400 bg-white px-4 py-3 text-center">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span data-testid="rule-object-result" data-ko-example="1" data-batchim={objectHasBatchim ? "1" : "0"} className="text-2xl font-black text-amber-950">
                    {objectResult}
                  </span>
                  <span
                    data-testid="rule-object-badge"
                    className={`rounded-full px-2.5 py-1 text-[11px] font-black ${
                      objectHasBatchim ? "bg-amber-200 text-amber-900" : "bg-amber-100 text-amber-700"
                    }`}
                  >
                    {objectHasBatchim ? t("p14.sentenceGuide.yellowHasBatchim") : t("p14.sentenceGuide.yellowNoBatchim")}
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] font-bold text-slate-500">{objectRoman}</p>
              </div>
              <p className="mt-2 text-[11px] font-bold text-amber-700/80">👆 {t("p14.sentenceGuide.yellowTap")}</p>
            </div>

            {/* 🟢 에 — 장소 */}
            <div
              data-testid="rule-place"
              className="min-w-0 rounded-2xl border-2 border-emerald-300 bg-gradient-to-b from-emerald-50 to-white p-4 shadow-sm"
            >
              <h3 className="break-keep text-base font-black text-emerald-900">{t("p14.sentenceGuide.greenTitle")}</h3>
              <p className="mt-1 break-keep text-[12.5px] font-bold text-emerald-800/90">{t("p14.sentenceGuide.greenDesc")}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {PLACE_WORDS.map((w) => (
                  <button
                    key={w.word}
                    type="button"
                    data-testid={`place-word-${w.word}`}
                    onClick={() => setPlaceWord(w.word)}
                    className={particleChipClass(placeWord === w.word, "emerald")}
                  >
                    <span aria-hidden="true">{w.emoji}</span>
                    <span data-ko-example="1">{w.word}</span>
                  </button>
                ))}
              </div>
              <div className="mt-3 rounded-2xl border-2 border-emerald-400 bg-white px-4 py-3 text-center">
                <span data-testid="rule-place-result" data-ko-example="1" className="text-2xl font-black text-emerald-950">
                  {placeResult}
                </span>
                <p className="mt-0.5 text-[11.5px] font-bold text-slate-500">{placeRoman}</p>
              </div>
              <p className="mt-2 text-[11px] font-bold text-emerald-700/80">👆 {t("p14.sentenceGuide.greenTap")}</p>
            </div>

            {/* 🔵 에게/한테 — 사람 */}
            <div
              data-testid="rule-person"
              className="min-w-0 rounded-2xl border-2 border-sky-300 bg-gradient-to-b from-sky-50 to-white p-4 shadow-sm"
            >
              <h3 className="break-keep text-base font-black text-sky-900">{t("p14.sentenceGuide.skyTitle")}</h3>
              <p className="mt-1 break-keep text-[12.5px] font-bold text-sky-800/90">{t("p14.sentenceGuide.skyDesc")}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {PERSON_WORDS.map((w) => (
                  <button
                    key={w.word}
                    type="button"
                    data-testid={`person-word-${w.word}`}
                    onClick={() => setPersonWord(w.word)}
                    className={particleChipClass(personWord === w.word, "sky")}
                  >
                    <span aria-hidden="true">{w.emoji}</span>
                    <span data-ko-example="1">{w.word}</span>
                  </button>
                ))}
              </div>
              <div className="mt-3 rounded-2xl border-2 border-sky-400 bg-white px-4 py-3 text-center">
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                  <span data-testid="rule-person-result" data-ko-example="1" className="text-2xl font-black text-sky-950">
                    {personPolite}
                  </span>
                  <span data-ko-example="1" className="text-xl font-black text-sky-700/80">
                    {personCasual}
                  </span>
                </div>
                <p className="mt-0.5 text-[11.5px] font-bold text-slate-500">{personRoman}</p>
              </div>
              <p className="mt-2 text-[11px] font-bold text-sky-700/80">👆 {t("p14.sentenceGuide.skyTap")}</p>
            </div>
          </div>
        </section>

        {/* ── 2) 탭해서 문장 만들기 ── */}
        <section className="mt-6 rounded-3xl border-2 border-amber-200 bg-white p-4 shadow-sm md:p-6" data-testid="sentence-guide-practice">
          <h2 className="text-lg font-black text-slate-900 md:text-xl">{t("p14.sentenceGuide.practiceTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p14.sentenceGuide.practiceSub")}</p>

          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {/* [누가] */}
            <div className="min-w-0 rounded-2xl border-2 border-violet-200 bg-violet-50/60 p-3">
              <h3 className="text-center text-sm font-black text-violet-800">👤 {t("p14.sentenceGuide.slotWho")}</h3>
              <div className="mt-2 grid gap-2">
                {SUBJECTS.map((s) => {
                  const active = subjectId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      data-testid={`pick-subject-${s.id}`}
                      aria-pressed={active}
                      onClick={() => pickSubject(s.id)}
                      className={slotButtonClass(active, "violet")}
                    >
                      <span className="text-xl" aria-hidden="true">{s.emoji}</span>
                      <span className="flex min-w-0 flex-col items-center leading-tight">
                        <span data-ko-example="1" className="text-lg font-black">{s.ko}</span>
                        <span className={`text-[10.5px] font-bold ${active ? "text-white/85" : "text-violet-500"}`}>{s.roman}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* [무엇을 · 어디에] */}
            <div className="min-w-0 rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-3">
              <h3 className="text-center text-sm font-black text-amber-800">🎯 {t("p14.sentenceGuide.slotWhat")}</h3>
              <p className="mt-1 text-center text-[10.5px] font-black tracking-wide text-amber-600/90">
                <span data-ko-example="1" className="rounded bg-amber-200 px-1">을·를</span>{" "}
                <span data-ko-example="1" className="rounded bg-emerald-200 px-1">에</span>{" "}
                <span data-ko-example="1" className="rounded bg-sky-200 px-1">에게</span>
              </p>
              <div className="mt-2 grid gap-2">
                {MIDDLES.map((m) => {
                  const active = middleId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`pick-middle-${m.id}`}
                      data-particle={m.particle}
                      aria-pressed={active}
                      onClick={() => pickMiddle(m.id)}
                      className={slotButtonClass(active, middleTone(m))}
                    >
                      <span className="text-xl" aria-hidden="true">{m.emoji}</span>
                      <span className="flex min-w-0 flex-col items-center leading-tight">
                        <span data-ko-example="1" className="text-lg font-black">{m.ko}</span>
                        <span className={`text-[10.5px] font-bold ${active ? "text-slate-900/70" : "text-slate-500"}`}>{m.roman}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* [동사] */}
            <div className="min-w-0 rounded-2xl border-2 border-orange-200 bg-orange-50/60 p-3">
              <h3 className="text-center text-sm font-black text-orange-800">🏃 {t("p14.sentenceGuide.slotVerb")}</h3>
              <div className="mt-2 grid gap-2">
                {verbOptions.map((vKey) => {
                  const v = VERBS[vKey];
                  const active = sentence.verbKey === vKey;
                  return (
                    <button
                      key={vKey}
                      type="button"
                      data-testid={`pick-verb-${vKey}`}
                      aria-pressed={active}
                      onClick={() => pickVerb(vKey)}
                      className={slotButtonClass(active, "orange")}
                    >
                      <span className="text-xl" aria-hidden="true">{v.emoji}</span>
                      <span className="flex min-w-0 flex-col items-center leading-tight">
                        <span data-ko-example="1" className="text-lg font-black">{v.ko}</span>
                        <span className={`text-[10.5px] font-bold ${active ? "text-slate-900/70" : "text-orange-500"}`}>{v.roman}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 완성 문장 결과 카드 */}
          <div
            data-testid="sentence-result-card"
            className="mt-4 rounded-3xl border-2 border-fuchsia-300 bg-gradient-to-br from-fuchsia-50 via-white to-amber-50 p-4 text-center shadow-md md:p-6"
          >
            <p className="text-[11px] font-black uppercase tracking-wide text-fuchsia-600">{t("p14.sentenceGuide.resultLabel")}</p>
            <p
              data-testid="sentence-result"
              data-ko-example="1"
              dir="ltr"
              className="mt-1 break-keep text-2xl font-black tracking-tight text-slate-900 md:text-4xl"
            >
              {sentence.ko}
            </p>
            <p data-testid="sentence-roman" className="mt-1 break-keep text-[12.5px] font-bold text-slate-500">
              {t("p14.sentenceGuide.romanLabel")}: {sentence.roman}
            </p>
            <p data-testid="sentence-meaning" className="mt-2 break-keep text-sm font-black text-slate-700 md:text-base">
              {t("p14.sentenceGuide.meaningLabel")}: {sentence.meaning}
            </p>

            <div className="mt-4 flex flex-col items-stretch justify-center gap-2 sm:flex-row sm:items-center">
              <button
                type="button"
                data-testid="sentence-listen"
                onClick={() => speakKo(sentence.ko, { slow: false, id: "sentence" })}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-fuchsia-600 px-5 py-3 text-sm font-black text-white shadow-md transition hover:bg-fuchsia-700 active:scale-[0.98]"
              >
                {playingId === "sentence" ? t("p14.sentenceGuide.playing") : t("p14.sentenceGuide.listen")}
              </button>
              <button
                type="button"
                data-testid="sentence-listen-slow"
                onClick={() => speakKo(sentence.ko, { slow: true, id: "sentence-slow" })}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-fuchsia-400 bg-white px-5 py-3 text-sm font-black text-fuchsia-700 shadow-sm transition hover:bg-fuchsia-50 active:scale-[0.98]"
              >
                {playingId === "sentence-slow" ? t("p14.sentenceGuide.playing") : t("p14.sentenceGuide.listenSlow")}
              </button>
              <button
                type="button"
                data-testid="sentence-stop"
                onClick={stopSpeaking}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-5 py-3 text-sm font-black text-slate-600 shadow-sm transition hover:bg-slate-50 active:scale-[0.98]"
              >
                {t("p14.sentenceGuide.stop")}
              </button>
            </div>
          </div>
        </section>

        {/* ── 3) 시제 카드 — 어제 ⏪ · 지금 · 내일 ⏩ ── */}
        <section className="mt-6 rounded-3xl border-2 border-sky-200 bg-white p-4 shadow-sm md:p-6" data-testid="sentence-guide-tense">
          <h2 className="text-lg font-black text-slate-900 md:text-xl">{t("p14.sentenceGuide.tenseTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p14.sentenceGuide.tenseSub")}</p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            {TENSE_CARDS.map((card) => {
              const labelKey =
                card.id === "past"
                  ? "p14.sentenceGuide.tensePast"
                  : card.id === "future"
                    ? "p14.sentenceGuide.tenseFuture"
                    : "p14.sentenceGuide.tensePresent";
              const noteKey =
                card.id === "past"
                  ? "p14.sentenceGuide.tensePastNote"
                  : card.id === "future"
                    ? "p14.sentenceGuide.tenseFutureNote"
                    : "p14.sentenceGuide.tensePresentNote";
              const tone =
                card.id === "past"
                  ? "border-amber-300 bg-amber-50/80"
                  : card.id === "future"
                    ? "border-emerald-300 bg-emerald-50/80"
                    : "border-sky-300 bg-sky-50/80";
              const btnTone =
                card.id === "past"
                  ? "bg-amber-500 hover:bg-amber-600"
                  : card.id === "future"
                    ? "bg-emerald-500 hover:bg-emerald-600"
                    : "bg-sky-500 hover:bg-sky-600";
              const isPlaying = playingId === `tense-${card.id}`;
              return (
                <div
                  key={card.id}
                  data-testid={`tense-card-${card.id}`}
                  className={`flex min-w-0 flex-col rounded-2xl border-2 p-4 shadow-sm ${tone}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[12px] font-black text-slate-800 shadow-sm">
                      <span aria-hidden="true">{card.emoji}</span> {t(labelKey)}
                    </span>
                    <span className="break-keep text-[10.5px] font-bold text-slate-500">{t(noteKey)}</span>
                  </div>
                  <p
                    data-ko-example="1"
                    dir="ltr"
                    className="mt-3 break-keep text-center text-xl font-black leading-snug text-slate-900"
                  >
                    {card.sentence}
                  </p>
                  <p className="mt-1 break-keep text-center text-[11px] font-bold text-slate-500">{card.roman}</p>
                  <p className="mt-1.5 break-keep text-center text-[12.5px] font-black text-slate-700">
                    {glossFor(card.gloss, localeKey)}
                  </p>
                  <button
                    type="button"
                    data-testid={`tense-listen-${card.id}`}
                    onClick={() => speakKo(card.sentence, { slow: false, id: `tense-${card.id}` })}
                    className={`mt-3 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-black text-white shadow-sm transition ${btnTone}`}
                  >
                    {isPlaying ? t("p14.sentenceGuide.playing") : t("p14.sentenceGuide.listen")}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── 4) 실전 연결 — 말문 월드 3D 아바타 ── */}
        <section
          data-testid="sentence-guide-world"
          className="mt-6 overflow-hidden rounded-3xl border-2 border-indigo-300 bg-gradient-to-br from-indigo-50 via-white to-fuchsia-50 p-5 text-center shadow-md md:p-8"
        >
          <h2 className="text-lg font-black text-slate-900 md:text-2xl">{t("p14.sentenceGuide.worldTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p14.sentenceGuide.worldDesc")}</p>
          <a
            href={MALMUN_WORLD_VERBS_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("p14.sentenceGuide.worldAria")}
            data-testid="sentence-world-cta-bottom"
            data-href={MALMUN_WORLD_VERBS_URL}
            className="mt-4 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-500 to-fuchsia-500 px-5 py-3 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-105 sm:w-auto sm:text-base"
          >
            {t("p14.sentenceGuide.worldCta")}
          </a>
          <p className="mt-2 break-keep text-[11.5px] font-bold text-slate-500">{t("p14.sentenceGuide.worldNote")}</p>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/my-learning"
              data-testid="sentence-to-my-learning"
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              {t("p14.sentenceGuide.toMyLearning")}
            </Link>
            <Link
              to="/classroom"
              data-testid="sentence-to-classroom"
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border-2 border-slate-200 bg-white px-4 py-2 text-xs font-black text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              {t("p14.sentenceGuide.toClassroom")}
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
