import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { ensureBankKey } from "@/api/migratedBank";
import { getMigratedBank } from "@/api/questions";
import {
  KC2027_FORM_ID,
  KC2027_TIME_GUIDE_MIN,
  KC2027_TOTAL,
  buildKc2027LevelTest,
  buildLevelTestRecord,
  gradeKc2027LevelTest,
  kstIsoNow,
  recommendPlacement,
} from "@/lib/kc2027LevelTest";
import { buildStagePlan, formatTestDate } from "@/lib/kc2027Growth";
import { loadMergedResearch, submitLevelTestResult } from "@/lib/kc2027ResearchService";

const BANK_KEYS = ["wrong_sentence", "fill_blank", "listening", "sentence_order"];

const STAGE_TITLE_KEY = {
  pre: "p26.levelTest.stageTitlePre",
  mid4: "p26.levelTest.stageTitleMid4",
  mid8: "p26.levelTest.stageTitleMid8",
  post12: "p26.levelTest.stageTitlePost12",
};
const STAGE_SHORT_KEY = {
  pre: "p26.growth.testStagePre",
  mid4: "p26.growth.testStageMid4",
  mid8: "p26.growth.testStageMid8",
  post12: "p26.growth.testStagePost12",
};
const AREA_KEY = {
  vocab: "p26.levelTest.areaVocab",
  blank: "p26.levelTest.areaBlank",
  listen: "p26.levelTest.areaListen",
  order: "p26.levelTest.areaOrder",
};

/** 브라우저 내장 한국어 읽기 (무료 speechSynthesis · 소리가 없으면 조용히 무시) */
function speakKorean(text) {
  try {
    if (typeof window === "undefined" || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== "function") return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new window.SpeechSynthesisUtterance(String(text || ""));
    u.lang = "ko-KR";
    u.rate = 0.9;
    const voices = synth.getVoices() || [];
    const ko = voices.find((v) => /^ko([-_]|$)/i.test(String(v.lang || "")));
    if (ko) u.voice = ko;
    synth.speak(u);
  } catch (e) { /* 무시 */ }
}

function signStr(v) {
  const n = Number(v) || 0;
  return `${n > 0 ? "+" : ""}${n}`;
}

export default function Kc2027LevelTestPage() {
  const { t } = useI18n();
  const { user, isAuthenticated, isLoadingAuth } = useAuth();
  const uid = isAuthenticated ? user?.id || "" : "";
  const email = user?.email || "";

  const [boot, setBoot] = useState({ loading: true, error: false });
  const [test, setTest] = useState(null);
  const [research, setResearch] = useState(null);
  const [phase, setPhase] = useState("intro"); // intro | quiz | result
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const startedAtRef = useRef(0);
  const [reloadKey, setReloadKey] = useState(0);

  const loadAll = useCallback(async () => {
    setBoot({ loading: true, error: false });
    try {
      const loaded = await Promise.all(BANK_KEYS.map((k) => ensureBankKey(k).catch(() => false)));
      const banks = {};
      BANK_KEYS.forEach((k, i) => { if (loaded[i]) banks[k] = getMigratedBank(k); });
      const built = buildKc2027LevelTest(banks);
      if (!built || built.total !== KC2027_TOTAL) throw new Error("bank-load-failed");
      let merged = null;
      if (uid || email) {
        merged = await loadMergedResearch({ uid, email }).catch(() => null);
      }
      setTest(built);
      setResearch(merged);
      setBoot({ loading: false, error: false });
    } catch (e) {
      setBoot({ loading: false, error: true });
    }
  }, [uid, email]);

  useEffect(() => { loadAll(); }, [loadAll, reloadKey]);

  const tests = research?.level_tests || {};
  const plan = useMemo(() => buildStagePlan(tests, Date.now()), [tests]);
  const stage = plan.current;

  const q = test && phase === "quiz" ? test.questions[idx] : null;

  // 듣기 문항이 나오면 한 번 자동으로 읽어 준다
  useEffect(() => {
    if (phase !== "quiz" || !q) return;
    if (q.kind === "listen") speakKorean(q.sentence);
  }, [phase, q]);

  const startQuiz = () => {
    setAnswers({});
    setIdx(0);
    setResult(null);
    setConfirmQuit(false);
    startedAtRef.current = Date.now();
    setPhase("quiz");
  };

  const goNext = () => {
    if (!test) return;
    if (idx + 1 >= test.questions.length) {
      finishQuiz();
      return;
    }
    setIdx((i) => i + 1);
  };

  const saveResult = async (rec, recClass, grade) => {
    setResult((prev) => (prev ? { ...prev, saveState: "saving" } : prev));
    try {
      const res = await submitLevelTestResult({
        uid,
        email,
        stage,
        record: rec,
        recommendClassId: stage === "pre" ? recClass : undefined,
      });
      const ok = !!(res && res.ok);
      setResult((prev) => (prev ? {
        ...prev,
        saveState: ok ? "ok" : "error",
        placementRes: res?.placementRes || null,
        mirror: res?.mirror || null,
      } : prev));
      if (ok) {
        try { window.dispatchEvent(new CustomEvent("kcf-2027-research-changed")); } catch (e) { /* 무시 */ }
        // 저장된 결과를 화면 상태에도 반영
        setResearch((prev) => {
          const base = prev || { level_tests: {}, placement: null, consent: { on: false } };
          const nextTests = { ...(base.level_tests || {}), [stage]: rec };
          let nextPlacement = base.placement;
          if (res.placement) nextPlacement = res.placement;
          return { ...base, level_tests: nextTests, placement: nextPlacement };
        });
      }
      return ok;
    } catch (e) {
      setResult((prev) => (prev ? { ...prev, saveState: "error" } : prev));
      return false;
    }
  };

  const finishQuiz = () => {
    if (!test) return;
    const grade = gradeKc2027LevelTest(test, answers);
    const takenAt = kstIsoNow();
    const elapsedSec = Math.max(1, Math.round((Date.now() - (startedAtRef.current || Date.now())) / 1000));
    const rec = buildLevelTestRecord({
      stage,
      score: grade.score,
      total: grade.total,
      accuracy: grade.accuracy,
      takenAt,
      elapsedSec,
    });
    const recClass = recommendPlacement(grade.accuracy);
    const payload = { ...grade, record: rec, recClass, stage, saveState: "saving", placementRes: null, mirror: null };
    setResult(payload);
    setPhase("result");
    // 저장 (student_history → 접수판 미러)
    (async () => { await saveResult(rec, recClass, grade); })();
  };

  const retrySave = () => {
    if (!result) return;
    (async () => { await saveResult(result.record, result.recClass, result); })();
  };

  /* ───────────── 렌더 ───────────── */

  const backLinks = (
    <div className="flex flex-wrap items-center gap-3 text-xs font-black">
      <Link to="/my-learning" className="text-slate-500 hover:text-indigo-700">{t("p26.levelTest.backToMypage")}</Link>
      <Link to="/recruit-2027" className="text-slate-500 hover:text-indigo-700">{t("p26.levelTest.backToRecruit")}</Link>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {backLinks}

        {boot.loading || isLoadingAuth ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-500" />
            <p className="mt-3 text-sm font-bold">{t("p26.levelTest.loading")}</p>
          </div>
        ) : boot.error ? (
          <div className="mt-6 rounded-2xl border border-rose-200 bg-white p-8 text-center">
            <p className="text-sm font-black text-rose-700">{t("p26.levelTest.loadError")}</p>
            <button
              type="button"
              onClick={() => setReloadKey((n) => n + 1)}
              className="mt-4 rounded-xl border border-slate-300 px-4 py-2 text-sm font-black text-slate-600 hover:bg-slate-50"
            >
              {t("p26.levelTest.retry")}
            </button>
          </div>
        ) : !isAuthenticated ? (
          <div className="mt-6 rounded-2xl border-2 border-indigo-200 bg-white p-8 text-center" data-testid="kc2027-lt-login">
            <p className="text-4xl">📝</p>
            <h1 className="mt-2 text-xl font-black text-slate-900">{t("p26.levelTest.loginTitle")}</h1>
            <p className="mt-2 break-keep text-sm font-semibold text-slate-500">{t("p26.levelTest.loginDesc")}</p>
            <Link
              to={`/login?returnTo=${encodeURIComponent("/kc2027-level-test")}`}
              className="mt-4 inline-flex rounded-xl bg-indigo-600 px-6 py-3 text-sm font-black text-white hover:bg-indigo-700"
            >
              {t("p26.levelTest.loginBtn")}
            </Link>
          </div>
        ) : phase === "intro" ? (
          <div data-testid="kc2027-lt-intro">
            <header className="mt-4">
              <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t("p26.levelTest.title")}</h1>
              <p className="mt-2 break-keep text-sm font-semibold text-slate-500">{t("p26.levelTest.sub")}</p>
            </header>

            {/* 단계 상태판 Pre → Mid4 → Mid8 → Post12 */}
            <div className="mt-4 grid grid-cols-4 gap-1.5" data-testid="kc2027-lt-stage-plan">
              {plan.stages.map((st) => {
                const rec = st.record;
                const tone = st.state === "done"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : st.state === "current"
                    ? "border-indigo-500 bg-indigo-50 text-indigo-800 ring-2 ring-indigo-200"
                    : st.state === "missed"
                      ? "border-dashed border-slate-300 bg-white text-slate-400"
                      : "border-slate-200 bg-white text-slate-400";
                const badge = st.state === "done" ? t("p26.levelTest.stageDoneBadge")
                  : st.state === "current" ? t("p26.levelTest.stageCurrentBadge")
                    : st.state === "missed" ? t("p26.levelTest.stageMissedBadge") : t("p26.levelTest.stageUpcomingBadge");
                return (
                  <div key={st.id} data-testid={`kc2027-lt-stage-chip-${st.id}`} data-state={st.state} className={`rounded-xl border-2 px-1.5 py-2 text-center ${tone}`}>
                    <p className="text-[10px] font-black leading-tight">{t(STAGE_SHORT_KEY[st.id])}</p>
                    <p className="mt-0.5 text-[13px] font-black leading-tight">
                      {rec ? `${Math.round(rec.score)}/${Math.round(rec.total)}` : "—"}
                    </p>
                    <p className="text-[9.5px] font-bold leading-tight">{rec ? `${rec.accuracy}%` : badge}</p>
                  </div>
                );
              })}
            </div>

            {/* 지금 볼 시험 카드 */}
            <section className="mt-4 rounded-2xl border-2 border-indigo-300 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10.5px] font-black text-white">{t("p26.levelTest.stageCurrentBadge")}</span>
                <h2 className="text-lg font-black text-slate-900" data-testid="kc2027-lt-stage-title">{t(STAGE_TITLE_KEY[stage])}</h2>
              </div>
              <p className="mt-1 text-xs font-bold text-slate-500">
                {t("p26.levelTest.infoItems", { n: KC2027_TOTAL, min: KC2027_TIME_GUIDE_MIN, total: KC2027_TOTAL })}
              </p>
              {tests[stage] ? (
                <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5 ring-1 ring-emerald-200" data-testid="kc2027-lt-last-result">
                  <p className="text-[10.5px] font-black text-emerald-700">{t("p26.levelTest.lastResult")}</p>
                  <p className="text-sm font-black text-emerald-900">
                    {t("p26.levelTest.resultScoreFmt", { score: Math.round(tests[stage].score), total: Math.round(tests[stage].total) })}
                    {" · "}
                    {t("p26.levelTest.resultAccFmt", { acc: tests[stage].accuracy })}
                    <span className="ml-1 text-[10.5px] font-bold text-emerald-600">{formatTestDate(tests[stage].taken_at)}</span>
                  </p>
                  <p className="mt-0.5 break-keep text-[10.5px] font-semibold text-emerald-700">{t("p26.levelTest.retakeNote")}</p>
                </div>
              ) : null}

              {/* 3단계 안내 (초1·70대도 3초에 이해) */}
              <div className="mt-3 rounded-xl bg-slate-50 p-3">
                <p className="text-xs font-black text-slate-700">{t("p26.levelTest.howTitle")}</p>
                <ol className="mt-1.5 space-y-1 text-sm font-bold text-slate-700">
                  <li>{t("p26.levelTest.how1")}</li>
                  <li>{t("p26.levelTest.how2")}</li>
                  <li>{t("p26.levelTest.how3")}</li>
                </ol>
              </div>

              <p className="mt-3 break-keep text-xs font-semibold text-slate-600">· {t("p26.levelTest.infoSameForm")}</p>
              <p className="mt-1 break-keep text-xs font-semibold text-slate-600">· {t("p26.levelTest.infoPlacement")}</p>
              <p className="mt-1 break-keep text-xs font-semibold text-slate-600">· {t("p26.levelTest.infoFinal")}</p>

              <button
                type="button"
                data-testid="kc2027-lt-start"
                onClick={startQuiz}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-4 text-base font-black text-white shadow-md transition hover:bg-indigo-700 active:scale-[0.99]"
              >
                {tests[stage]
                  ? t("p26.levelTest.startBtnRetake", { stage: t(STAGE_SHORT_KEY[stage]) })
                  : t("p26.levelTest.startBtn")}
              </button>
              <p className="mt-2 text-center text-[10.5px] font-bold text-slate-400">{KC2027_FORM_ID} · standard</p>
            </section>
          </div>
        ) : phase === "quiz" && q ? (
          <div data-testid="kc2027-lt-quiz">
            {/* 진행 바 */}
            <div className="mt-4 flex items-center justify-between gap-2">
              <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-black text-indigo-700 ring-1 ring-indigo-200" data-testid="kc2027-lt-area">
                {t(AREA_KEY[q.area] || "p26.levelTest.areaVocab")}
              </span>
              <span className="text-sm font-black text-slate-700" data-testid="kc2027-lt-progress">
                {t("p26.levelTest.progressFmt", { no: idx + 1, total: test.total })}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div className="h-full rounded-full bg-indigo-500 transition-all" style={{ width: `${Math.round(((idx + 1) / test.total) * 100)}%` }} />
            </div>

            <section className="mt-4 rounded-2xl border-2 border-indigo-200 bg-white p-4 shadow-sm" data-testid="kc2027-lt-question" data-qid={q.id} data-kind={q.kind}>
              <p className="text-xs font-black text-indigo-700">
                {q.kind === "listen" ? t("p26.levelTest.instructionListen") : q.kind === "order" ? t("p26.levelTest.instructionOrder") : t("p26.levelTest.instructionChoice")}
              </p>

              {q.kind === "choice" ? (
                <p className="mt-2 break-keep text-lg font-black leading-relaxed text-slate-900 md:text-xl" data-testid="kc2027-lt-prompt">{q.prompt}</p>
              ) : null}

              {q.kind === "listen" ? (
                <div className="mt-2 text-center">
                  <button
                    type="button"
                    data-testid="kc2027-lt-play"
                    onClick={() => speakKorean(q.sentence)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-4 text-lg font-black text-white shadow hover:bg-indigo-700"
                  >
                    {t("p26.levelTest.playAudio")}
                  </button>
                  <p className="mt-2 text-xs font-bold text-slate-400">{t("p26.levelTest.audioHint")}</p>
                  {q.meaning ? (
                    <p className="mt-1 text-sm font-black text-slate-600" data-testid="kc2027-lt-meaning">
                      {t("p26.levelTest.audioMeaningFmt", { meaning: q.meaning })}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {q.kind === "order" ? (
                <div className="mt-2" data-testid="kc2027-lt-order">
                  <p className="text-xs font-semibold text-slate-500">{t("p26.levelTest.orderHint")}</p>
                  {/* 답 칸 */}
                  <div className="mt-2 min-h-[56px] rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/50 p-2" data-testid="kc2027-lt-order-answer">
                    {(Array.isArray(answers[q.id]) ? answers[q.id] : []).length === 0 ? (
                      <p className="text-xs font-bold text-slate-400">{t("p26.levelTest.orderEmptySlot")}</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {(answers[q.id] || []).map((tok, i) => (
                          <button
                            key={`${tok}-${i}`}
                            type="button"
                            data-testid={`kc2027-lt-order-picked-${i}`}
                            onClick={() => {
                              const cur = Array.isArray(answers[q.id]) ? answers[q.id].slice() : [];
                              cur.splice(i, 1);
                              setAnswers((p) => ({ ...p, [q.id]: cur }));
                            }}
                            className="rounded-lg border-2 border-indigo-400 bg-white px-2.5 py-2 text-sm font-black text-indigo-800"
                          >
                            {tok}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* 조각 */}
                  <div className="mt-2 flex flex-wrap gap-2" data-testid="kc2027-lt-order-tokens">
                    {q.tokens.map((tok, i) => {
                      const used = (answers[q.id] || []).filter((x) => x === tok).length;
                      const totalTok = q.tokens.filter((x) => x === tok).length;
                      const exhausted = used >= totalTok;
                      return (
                        <button
                          key={`${tok}-${i}`}
                          type="button"
                          data-testid={`kc2027-lt-order-token-${i}`}
                          disabled={exhausted}
                          onClick={() => {
                            const cur = Array.isArray(answers[q.id]) ? answers[q.id].slice() : [];
                            if (cur.length >= q.tokens.length) return;
                            cur.push(tok);
                            setAnswers((p) => ({ ...p, [q.id]: cur }));
                          }}
                          className="rounded-xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-base font-black text-slate-800 shadow-sm transition hover:border-indigo-400 disabled:opacity-30"
                        >
                          {tok}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, [q.id]: [] }))}
                    className="mt-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-black text-slate-600"
                  >
                    {t("p26.levelTest.clearBtn")}
                  </button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="kc2027-lt-options">
                  {(q.options || []).map((opt, i) => {
                    const selected = answers[q.id] === opt;
                    return (
                      <button
                        key={`${opt}-${i}`}
                        type="button"
                        data-testid={`kc2027-lt-choice-${i}`}
                        onClick={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                        className={
                          selected
                            ? "flex min-h-[56px] items-center gap-2 rounded-xl border-2 border-indigo-500 bg-indigo-50 px-3.5 py-3 text-left text-base font-black text-indigo-900 shadow-sm"
                            : "flex min-h-[56px] items-center gap-2 rounded-xl border-2 border-slate-200 bg-white px-3.5 py-3 text-left text-base font-bold text-slate-800 hover:border-indigo-300"
                        }
                      >
                        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black ${selected ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"}`}>
                          {selected ? "✓" : i + 1}
                        </span>
                        <span className="break-keep">{opt}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 이전 / 다음 */}
              <div className="mt-4 flex items-center gap-2">
                {idx > 0 ? (
                  <button
                    type="button"
                    onClick={() => setIdx((i) => Math.max(0, i - 1))}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-xs font-black text-slate-600 hover:bg-slate-50"
                  >
                    ←
                  </button>
                ) : null}
                <button
                  type="button"
                  data-testid="kc2027-lt-next"
                  disabled={q.kind === "order"
                    ? !(Array.isArray(answers[q.id]) && answers[q.id].length === q.tokens.length)
                    : !answers[q.id]}
                  onClick={goNext}
                  className="flex flex-1 items-center justify-center rounded-2xl bg-indigo-600 px-5 py-3.5 text-base font-black text-white shadow-md transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {idx + 1 >= test.total ? t("p26.levelTest.lastBtn") : t("p26.levelTest.nextBtn")}
                </button>
              </div>
            </section>

            <div className="mt-4 text-center">
              {!confirmQuit ? (
                <button type="button" onClick={() => setConfirmQuit(true)} className="text-xs font-bold text-slate-400 underline">
                  {t("p26.levelTest.quitBtn")}
                </button>
              ) : (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-700">
                  <p>{t("p26.levelTest.quitConfirm")}</p>
                  <div className="mt-2 flex justify-center gap-2">
                    <button type="button" data-testid="kc2027-lt-quit-yes" onClick={() => { setConfirmQuit(false); setPhase("intro"); }} className="rounded-lg bg-rose-600 px-3 py-1.5 font-black text-white">
                      {t("p26.levelTest.quitBtn")}
                    </button>
                    <button type="button" onClick={() => setConfirmQuit(false)} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-black text-slate-600">
                      ✕
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : phase === "result" && result ? (
          <div data-testid="kc2027-lt-result" className="mt-4">
            <section className="rounded-2xl border-2 border-indigo-300 bg-white p-5 text-center shadow-sm">
              <p className="text-xs font-black text-indigo-700">
                {result.stage === "pre" ? t("p26.levelTest.resultTitlePre") : t("p26.levelTest.resultTitleStage", { stage: t(STAGE_SHORT_KEY[result.stage]) })}
              </p>
              <p className="mt-2 text-4xl font-black tracking-tight text-slate-900" data-testid="kc2027-lt-score">
                {t("p26.levelTest.resultScoreFmt", { score: result.score, total: result.total })}
              </p>
              <p className="mt-1 text-lg font-black text-indigo-700" data-testid="kc2027-lt-acc">
                {t("p26.levelTest.resultAccFmt", { acc: result.accuracy })}
              </p>

              {result.stage === "pre" ? (
                <div className="mt-4 rounded-2xl bg-indigo-50 px-4 py-3 ring-1 ring-indigo-200" data-testid="kc2027-lt-rec" data-class={result.recClass}>
                  <p className="text-[11px] font-black text-indigo-600">{t("p26.levelTest.resultRecLabel")}</p>
                  <p className="mt-0.5 text-xl font-black text-indigo-900">
                    {result.recClass === "INTERMEDIATE" ? t("p26.levelTest.classIntermediate") : t("p26.levelTest.classBeginner")}
                  </p>
                  <p className="mt-1 break-keep text-[11px] font-semibold text-indigo-600">{t("p26.levelTest.resultRecExplain")}</p>
                </div>
              ) : null}

              {/* Pre 대비 변화 (같은 form_id 비교) */}
              {result.stage !== "pre" && tests.pre ? (() => {
                const preAcc = tests.pre.accuracy;
                const curAcc = result.accuracy;
                const diff = Math.round((curAcc - preAcc) * 10) / 10;
                const txt = diff > 0
                  ? t("p26.levelTest.gainUpFmt", { pre: preAcc, stage: t(STAGE_SHORT_KEY[result.stage]), cur: curAcc, gain: Math.round(diff * 10) / 10 })
                  : diff < 0
                    ? t("p26.levelTest.gainDownFmt", { pre: preAcc, stage: t(STAGE_SHORT_KEY[result.stage]), cur: curAcc, gain: diff })
                    : t("p26.levelTest.gainSameFmt", { pre: preAcc, stage: t(STAGE_SHORT_KEY[result.stage]), cur: curAcc });
                return (
                  <p className={`mt-3 inline-flex rounded-full px-3 py-1 text-xs font-black ${diff >= 0 ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`} data-testid="kc2027-lt-gain">
                    {txt}
                  </p>
                );
              })() : null}

              {/* 저장 상태 */}
              <div className="mt-4" data-testid="kc2027-lt-save-status" data-state={result.saveState}>
                {result.saveState === "saving" ? (
                  <p className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> {t("p26.levelTest.saving")}
                  </p>
                ) : result.saveState === "ok" ? (
                  <p className="text-xs font-black text-emerald-700">{t("p26.levelTest.savedOk")}</p>
                ) : (
                  <div className="rounded-xl bg-rose-50 px-3 py-2.5 ring-1 ring-rose-200">
                    <p className="text-xs font-black text-rose-700">{t("p26.levelTest.saveFail")}</p>
                    <button type="button" data-testid="kc2027-lt-save-retry" onClick={retrySave} className="mt-2 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-black text-white">
                      {t("p26.levelTest.saveRetry")}
                    </button>
                  </div>
                )}
              </div>

              <p className="mt-2 break-keep text-[11px] font-semibold text-slate-500">
                {result.stage === "pre" ? t("p26.levelTest.resultNotePre") : t("p26.levelTest.resultNoteStage")}
              </p>
              <p className="mt-1 break-keep text-[10.5px] font-bold text-slate-400">
                {plan.daysToNextStage != null && plan.nextStage
                  ? t("p26.levelTest.resultNextStage", { stage: t(STAGE_SHORT_KEY[plan.nextStage]), days: plan.daysToNextStage })
                  : t("p26.levelTest.resultNextNone")}
              </p>
              {!(research?.app) ? (
                <p className="mt-1 break-keep text-[10.5px] font-bold text-slate-400">{t("p26.levelTest.resultNotLinked")}</p>
              ) : null}

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Link to="/my-learning" data-testid="kc2027-lt-result-graph" className="rounded-xl bg-indigo-600 px-4 py-3 text-center text-sm font-black text-white hover:bg-indigo-700">
                  {t("p26.levelTest.resultGraph")}
                </Link>
                <button type="button" data-testid="kc2027-lt-again" onClick={startQuiz} className="rounded-xl border-2 border-indigo-300 bg-white px-4 py-3 text-sm font-black text-indigo-700 hover:bg-indigo-50">
                  {t("p26.levelTest.resultAgain")}
                </button>
              </div>
              <Link to="/" className="mt-3 inline-block text-xs font-black text-slate-500 hover:text-slate-700">
                {t("p26.levelTest.resultHome")}
              </Link>
            </section>
          </div>
        ) : (
          <div className="mt-6 text-center">
            <button type="button" onClick={() => setPhase("intro")} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-black text-slate-600">
              {t("p26.levelTest.backToMypage")}
            </button>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
