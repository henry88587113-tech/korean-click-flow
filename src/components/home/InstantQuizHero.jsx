import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, X, Zap } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import InstallAppButton from "@/components/pwa/InstallAppButton";
import { trackLiveActivity } from "@/lib/liveActivityTracker";
import { recordGameComplete } from "@/lib/rewards";
import { celebrateHighScore, celebrateRecord } from "@/lib/confetti";
import {
  INSTANT_QUIZ_SIZE,
  INSTANT_QUIZ_BANK_PATH,
  buildInstantQuizSet,
  instantExplanation,
  isInstantAnswerCorrect,
  makeInstantSeed,
  normalizeInstantBank,
  splitInstantPrompt,
} from "@/lib/instantQuiz";

// ⚡ 첫 화면 최상단 "로그인 없이 1문제 바로 풀기" 즉시 퀴즈 카드 (2026-12-25)
//
// 관제탑 실사용 분석: 말문클릭(malmoonclick.com) 유입 1위(263세션)인데 그냥 이탈률 91.3%(게임 시작 8.7%).
//  · 메뉴·긴 설명·배너보다 위(above the fold)에서 초급/생활 한국어 1문제 + 보기 4개를 바로 보여 준다.
//  · 첫 터치 → liveActivityTracker `game_start`, 3문제 미니 콤보 완주 → `game_complete`
//    (`?from=` 유입 꼬리표는 liveActivityTracker 가 그대로 문서에 남긴다 · QA·로봇 자동 제외).
//  · 문제은행: public/content/kcf-bank/instant_quiz.json (기존 초급 fill_blank 100문항에서 생성)
//  · 보기 순서: choiceSpread.js(시드 Fisher–Yates + 정답 위치 균등 배치) 재사용.
//  · 문구: p19.instantQuiz.* (10개 언어 · 외국인 기본 en "Try 1 Korean Question — No Login!").

const CHOICE_MARKS = ["①", "②", "③", "④"];

export default function InstantQuizHero() {
  const { t, lang } = useI18n();
  const [pool, setPool] = useState(null);
  const [questions, setQuestions] = useState(null); // null = 불러오는 중
  const [loadError, setLoadError] = useState(false);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState(null);
  const [results, setResults] = useState([]);
  const [finished, setFinished] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const seedRef = useRef(null);
  if (seedRef.current == null) seedRef.current = makeInstantSeed();
  const startedRef = useRef(false); // 첫 터치 → game_start (세션 1회)
  const completedRef = useRef(false); // 미니 콤보 완주 → game_complete (세션 1회)

  // 문제은행은 첫 화면에서 바로 받는다(41KB · gzip 9KB) — 514KB fill_blank.json 전체를 받지 않는다.
  useEffect(() => {
    let alive = true;
    setLoadError(false);
    (async () => {
      try {
        const url = new URL(INSTANT_QUIZ_BANK_PATH, document.baseURI).toString();
        const res = await fetch(url);
        if (!res || !res.ok) throw new Error(`HTTP ${res && res.status}`);
        const raw = await res.json();
        const valid = normalizeInstantBank(raw);
        if (!valid.length) throw new Error("empty-bank");
        if (!alive) return;
        setPool(valid);
        setQuestions(buildInstantQuizSet(valid, { seed: seedRef.current, count: INSTANT_QUIZ_SIZE }));
      } catch (e) {
        if (alive) {
          setLoadError(true);
          setQuestions(null);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [retryTick]);

  const startNewSet = useCallback(() => {
    if (!pool || !pool.length) return;
    seedRef.current = makeInstantSeed();
    setQuestions(buildInstantQuizSet(pool, { seed: seedRef.current, count: INSTANT_QUIZ_SIZE }));
    setIdx(0);
    setSelected(null);
    setResults([]);
    setFinished(false);
  }, [pool]);

  const handleSelect = (option) => {
    if (selected !== null || finished || !questions || !questions[idx]) return;
    const q = questions[idx];
    if (!startedRef.current) {
      startedRef.current = true;
      // 첫 터치 → 관제탑 「실제 사람 실시간 활동」 게임 시작 (개인정보 0 · QA/로봇 자동 제외 · from 꼬리표 유지)
      try {
        trackLiveActivity("game_start").catch(() => {});
      } catch (e) {
        /* 추적 실패가 화면을 막지 않는다 */
      }
    }
    const correct = isInstantAnswerCorrect(q, option);
    const nextResults = [...results];
    nextResults[idx] = correct;
    setSelected(option);
    setResults(nextResults);

    const last = idx === questions.length - 1;
    if (last) {
      setFinished(true);
      if (!completedRef.current) {
        completedRef.current = true;
        // 3문제 미니 콤보 완주 → game_complete 1건
        try {
          trackLiveActivity("game_complete").catch(() => {});
        } catch (e) {
          /* 무시 */
        }
        // 🏆 학습 보상 — 로그인 없이 3문제를 끝까지 풀어도 불꽃·별·XP 적립(이 기기)
        try {
          const rwTotal = nextResults.length || questions.length;
          const rwCorrect = nextResults.filter(Boolean).length;
          recordGameComplete({
            gameType: "instant_quiz",
            accuracy: rwTotal > 0 ? Math.round((rwCorrect / rwTotal) * 100) : 0,
          });
        } catch (e) {
          /* 보상 적립 실패는 퀴즈를 막지 않는다 */
        }
      }
    }
    // 즉시 쾌감 피드백 — 정답이면 짧은 축하(3문제 모두 맞히면 더 크게)
    try {
      if (correct && last && nextResults.every(Boolean)) celebrateRecord();
      else if (correct) celebrateHighScore();
    } catch (e) {
      /* 폭죽 실패는 무시 */
    }
  };

  const handleNext = () => {
    if (!questions || idx >= questions.length - 1) return;
    setIdx(idx + 1);
    setSelected(null);
  };

  const q = questions && questions[idx] ? questions[idx] : null;
  const answered = q != null && selected !== null;
  const isCorrect = answered && isInstantAnswerCorrect(q, selected);
  const isLast = q != null && idx === questions.length - 1;
  const correctCount = results.filter(Boolean).length;

  return (
    <section
      data-testid="instant-quiz"
      className="relative overflow-hidden border-b border-sky-100 bg-gradient-to-br from-amber-50 via-white to-sky-50"
    >
      <div className="mx-auto max-w-3xl px-3 py-3 sm:px-4 sm:py-2.5">
        <div className="rounded-2xl border border-sky-100 bg-white p-3 shadow-[0_10px_30px_-12px_rgba(2,132,199,0.35)] sm:p-4">
          {/* 윗줄: 즉시 퀴즈 배지 + 진행 표시 */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span
              data-testid="instant-quiz-badge"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-3 py-1.5 text-sm font-extrabold text-slate-900 shadow-sm sm:text-base"
            >
              <Zap className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
              {t("p19.instantQuiz.badge")}
            </span>
            {q && (
              <span data-testid="instant-quiz-progress" className="text-xs font-bold text-slate-500 sm:text-sm">
                {t("p19.instantQuiz.progress", { n: idx + 1, total: questions.length })}
              </span>
            )}
          </div>

          {/* 문제를 아직 못 불러온 경우 */}
          {!q && !loadError && (
            <p data-testid="instant-quiz-loading" className="mt-3 animate-pulse text-base font-bold text-slate-500 sm:text-lg">
              {t("p19.instantQuiz.loading")}
            </p>
          )}
          {!q && loadError && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <p data-testid="instant-quiz-error" className="text-base font-bold text-rose-600">
                {t("p19.instantQuiz.loadError")}
              </p>
              <button
                type="button"
                data-testid="instant-quiz-retry"
                onClick={() => setRetryTick((v) => v + 1)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                {t("p19.instantQuiz.retry")}
              </button>
            </div>
          )}

          {q && (
            <>
              {/* 문제 문장 — '___' 빈칸은 색 상자로, 답을 고르면 정답 단어가 그 자리에 들어간다 */}
              <p
                data-testid="instant-quiz-prompt"
                className="mt-3 break-keep text-lg font-extrabold leading-snug text-slate-900 sm:text-2xl"
              >
                {splitInstantPrompt(q.prompt).map((part, i, arr) => (
                  <React.Fragment key={i}>
                    {part}
                    {i < arr.length - 1 && (
                      <span
                        className={
                          "mx-1 inline-flex min-w-[2.8em] items-center justify-center rounded-md border-b-4 px-1 align-baseline " +
                          (answered
                            ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                            : "border-amber-400 bg-amber-100/80 text-transparent")
                        }
                      >
                        {answered ? q.answer : "___"}
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </p>

              {/* 보기 4개 — 큰 탭 영역(초등 1학년·70세도 바로 누르게) */}
              <div className="mt-3 grid gap-2 sm:grid-cols-2 sm:gap-2.5" role="group">
                {q.options.map((opt, i) => {
                  const isAnswer = opt === q.answer;
                  const isPicked = selected === opt;
                  let stateCls = "border-slate-200 bg-white text-slate-800 hover:border-sky-400 hover:bg-sky-50 active:scale-[0.99]";
                  let markCls = "bg-slate-100 text-slate-500";
                  if (answered) {
                    if (isAnswer) {
                      stateCls = "border-emerald-500 bg-emerald-50 text-emerald-800";
                      markCls = "bg-emerald-500 text-white";
                    } else if (isPicked) {
                      stateCls = "border-rose-500 bg-rose-50 text-rose-700";
                      markCls = "bg-rose-500 text-white";
                    } else {
                      stateCls = "border-slate-200 bg-white text-slate-400 opacity-70";
                    }
                  }
                  return (
                    <button
                      key={`${q.id}-${opt}`}
                      type="button"
                      data-testid="instant-quiz-option"
                      data-index={i}
                      data-option={opt}
                      data-state={answered ? (isAnswer ? "correct" : isPicked ? "wrong" : "dim") : "idle"}
                      disabled={answered}
                      onClick={() => handleSelect(opt)}
                      className={
                        "flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left text-base font-bold leading-snug transition disabled:cursor-default sm:text-lg " +
                        stateCls
                      }
                    >
                      <span
                        className={
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-black " + markCls
                        }
                        aria-hidden="true"
                      >
                        {CHOICE_MARKS[i] || i + 1}
                      </span>
                      <span className="flex-1 break-keep">{opt}</span>
                      {answered && isAnswer && (
                        <Check className="h-5 w-5 shrink-0 animate-bounce text-emerald-600" aria-hidden="true" />
                      )}
                      {answered && isPicked && !isAnswer && (
                        <X className="h-5 w-5 shrink-0 text-rose-500" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* 즉시 피드백 — 초록(정답) / 정답 표시 + 짧은 해설(오답) */}
              {answered && (
                <div
                  data-testid="instant-quiz-feedback"
                  data-result={isCorrect ? "correct" : "wrong"}
                  className={
                    "mt-3 rounded-xl border p-3 " +
                    (isCorrect ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50")
                  }
                >
                  <p
                    className={
                      "flex items-center gap-1.5 text-base font-extrabold sm:text-lg " +
                      (isCorrect ? "text-emerald-700" : "text-rose-700")
                    }
                  >
                    {isCorrect ? (
                      <Check className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <X className="h-5 w-5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {isCorrect
                        ? t("p19.instantQuiz.correct")
                        : t("p19.instantQuiz.wrong", { answer: q.answer })}
                    </span>
                  </p>
                  <p className="mt-1 break-keep text-sm font-medium text-slate-700 sm:text-base">
                    <span className="me-1.5 font-bold text-slate-500">{t("p19.instantQuiz.explanation")}</span>
                    {instantExplanation(q, lang)}
                  </p>
                  <p className="mt-0.5 break-keep text-sm text-slate-500">
                    <span className="me-1.5 font-bold">{t("p19.instantQuiz.fullSentence")}</span>
                    {q.full}
                  </p>
                </div>
              )}

              {/* 3문제 미니 콤보 완주 */}
              {finished && (
                <p
                  data-testid="instant-quiz-complete"
                  className="mt-3 rounded-xl bg-gradient-to-r from-amber-100 to-orange-100 px-3 py-2 text-center text-base font-extrabold text-orange-800 sm:text-lg"
                >
                  {t("p19.instantQuiz.complete")}{" "}
                  <span className="ms-1">
                    {t("p19.instantQuiz.score", { correct: correctCount, total: questions.length })}
                  </span>
                </p>
              )}

              {/* 답을 고른 뒤 — 다음 문제 계속 풀기 ▶ + 전체 게임 보기 + 앱 설치하기 */}
              {answered && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!isLast ? (
                    <button
                      type="button"
                      data-testid="instant-quiz-next"
                      onClick={handleNext}
                      className="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 text-base font-extrabold text-slate-900 shadow-md transition hover:from-amber-300 hover:to-orange-400 active:scale-[0.99] sm:w-auto sm:px-6 sm:text-lg"
                    >
                      {t("p19.instantQuiz.next")}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-testid="instant-quiz-replay"
                      onClick={startNewSet}
                      className="inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 text-base font-extrabold text-white shadow-md transition hover:from-sky-400 hover:to-indigo-400 active:scale-[0.99] sm:w-auto sm:px-6 sm:text-lg"
                    >
                      {t("p19.instantQuiz.replay")}
                    </button>
                  )}
                  <Link
                    to="/games"
                    data-testid="instant-quiz-all-games"
                    className="inline-flex h-12 items-center justify-center gap-1 rounded-xl border-2 border-sky-200 bg-white px-4 text-sm font-bold text-sky-700 transition hover:bg-sky-50 sm:text-base"
                  >
                    {t("p19.instantQuiz.allGames")}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <InstallAppButton
                    variant="inline"
                    label={t("p19.instantQuiz.installApp")}
                    className="!h-12 !rounded-xl !px-4 !text-sm sm:!text-base"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
