import React, { useCallback } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import {
  MOCK_SECTION_EMOJI,
  MOCK_SECTION_LABEL_KEYS,
  MOCK_TYPE_LABEL_KEYS,
  buildWeakPracticeLinks,
  formatClock,
  mockPracticeLink,
} from "@/lib/topikMock";
import TopikMockCalibration from "./TopikMockCalibration";

const PRACTICE_DIFF_LABEL_KEYS = {
  beginner: "p17.topikMock.practiceDiffBeginner",
  intermediate: "p17.topikMock.practiceDiffIntermediate",
  advanced: "p17.topikMock.practiceDiffAdvanced",
};

/**
 * 🏛️ TOPIK 모의 시험장 — 결과 리포트
 *   예상 급수(+부족 점수) · 총점/만점 · 영역별 점수 · 유형별 약점 그래프 · 쓰기 자기평가 루브릭 · 오답 목록+해설
 */
function speakText(text) {
  try {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new window.SpeechSynthesisUtterance(text);
    u.lang = "ko-KR";
    u.rate = 0.95;
    const voices = window.speechSynthesis.getVoices() || [];
    const v = voices.find((x) => /^ko[-_]KR/i.test(x.lang)) || voices.find((x) => /^ko/i.test(x.lang));
    if (v) u.voice = v;
    window.speechSynthesis.speak(u);
  } catch (e) { /* noop */ }
}

export default function TopikMockResult({ result, meta = {}, self = {}, onSelfChange, onRetry }) {
  const { t } = useI18n();
  const gradeText = useCallback((g) => {
    const m = /^([1-6])급$/.exec(String(g || ""));
    if (!m) return String(g || "");
    return t(`p17.topikMock.grade${m[1]}`);
  }, [t]);

  if (!result) return null;
  const g = result.grade || {};
  const passed = !!g.passed;
  const heroTone = passed
    ? "border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-sky-50"
    : "border-amber-300 bg-gradient-to-br from-amber-50 via-white to-rose-50";

  const typeColor = (acc) => (acc >= 70 ? "bg-emerald-500" : acc >= 40 ? "bg-amber-400" : "bg-rose-400");
  const typeText = (acc) => (acc >= 70 ? "text-emerald-700" : acc >= 40 ? "text-amber-700" : "text-rose-700");
  // 약한 유형 TOP 3 → 맞춤 연습 게임 바로가기 (₩0 · 실제 라우트만)
  const weakLinks = buildWeakPracticeLinks(result, 3);
  const gameLevelLabel = (w) => (String(w.route || "").startsWith("/topik-game")
    ? (String(w.route).endsWith("topik2") ? "TOPIK II" : "TOPIK I")
    : t(PRACTICE_DIFF_LABEL_KEYS[w.difficulty] || PRACTICE_DIFF_LABEL_KEYS.intermediate));

  return (
    <div
      data-testid="topik-result"
      data-level={result.level}
      data-mode={result.mode}
      data-score={result.totalScore}
      data-max={result.maxScore}
      data-grade={g.grade || ""}
      data-next={g.nextGrade || ""}
      data-shortfall={g.shortfall || 0}
      data-passed={passed ? "1" : "0"}
      className="mt-5 space-y-4"
    >
      {/* ── 예상 급수 · 총점 ── */}
      <div className={`rounded-3xl border-2 p-5 text-center shadow-md md:p-8 ${heroTone}`}>
        <p className="text-sm font-black text-slate-600">{t("p17.topikMock.resultTitle")} · {t("p17.topikMock.predictedGrade")}</p>
        <p className="mt-2 text-6xl font-black tracking-tight text-slate-900" data-testid="topik-result-grade">
          {passed ? gradeText(g.grade) : t("p17.topikMock.failGrade")}
        </p>
        <p className={`mt-2 inline-flex rounded-full px-4 py-1 text-sm font-black ${passed ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"}`}>
          {passed ? `🎉 ${t("p17.topikMock.passedGrade")}` : "💪"}
        </p>
        <p className="mt-3 text-5xl font-black tracking-tight text-slate-900" data-testid="topik-result-score">
          {result.totalScore}
          <span className="ml-1 text-xl font-black text-slate-500">/ {result.maxScore}</span>
        </p>
        <p className="text-[11px] font-black text-slate-500">{t("p17.topikMock.scoreLabel", { score: result.totalScore, max: result.maxScore })}</p>

        {g.nextGrade ? (
          <p data-testid="topik-result-next" className="mt-3 inline-flex rounded-xl bg-white px-4 py-2 text-sm font-black text-indigo-700 ring-1 ring-indigo-200">
            🎯 {t("p17.topikMock.nextNeed", { grade: gradeText(g.nextGrade), n: g.shortfall })}
          </p>
        ) : (
          <p data-testid="topik-result-next" className="mt-3 inline-flex rounded-xl bg-white px-4 py-2 text-sm font-black text-emerald-700 ring-1 ring-emerald-200">
            🏆 {t("p17.topikMock.maxGrade")}
          </p>
        )}

        {result.mode === "half" ? (
          <p data-testid="topik-result-half-note" className="mt-3 break-keep rounded-xl bg-amber-100 px-3 py-2 text-[11.5px] font-black text-amber-900">
            {t("p17.topikMock.halfNoteResult")}
          </p>
        ) : null}

        <p className="mt-2 text-[11px] font-bold text-slate-400">
          {meta.durationMs ? `⏱️ ${formatClock(Math.round(meta.durationMs / 1000))}` : ""}
          {meta.attemptId ? ` · ${meta.attemptId}` : ""}
        </p>
        <p data-testid="topik-result-saved" data-synced={meta.saved ? "1" : "0"} className="mt-1 text-[11px] font-bold text-slate-400">
          {meta.saved ? t("p17.topikMock.savedNotice") : t("p17.topikMock.localOnlyNotice")}
        </p>
        {meta.wrongSaved > 0 ? (
          <p data-testid="topik-result-wrong-saved" className="mt-1 text-[11px] font-bold text-rose-500">
            📕 {t("p17.topikMock.wrongSaved", { n: meta.wrongSaved })}
          </p>
        ) : null}
      </div>

      {/* ── 📊 실제 TOPIK 점수 제보 → 보정표 ── */}
      <TopikMockCalibration result={result} />

      {/* ── 번호대별 공식 배점 안내 ── */}
      <div data-testid="topik-scoring-note" className="rounded-2xl bg-indigo-50/60 px-3 py-2 ring-1 ring-indigo-100">
        <p className="break-keep text-[11.5px] font-black text-indigo-800">🏷️ {t("p17.topikMock.scoringNote")}</p>
        <p className="mt-0.5 break-keep text-[11px] font-bold text-indigo-600">{t("p17.topikMock.difficultyNote")}</p>
        <p data-testid="topik-result-level-guide" className="mt-1 break-keep rounded-lg bg-white/70 px-2 py-1 text-[11px] font-black text-indigo-700 ring-1 ring-indigo-100">
          📏 {t(result.level === "topik1" ? "p17.topikMock.level1Guide" : "p17.topikMock.level2Guide")}
        </p>
        <p className="mt-0.5 break-keep text-[10.5px] font-bold text-slate-500">{t("p17.topikMock.levelGuideNote")}</p>
      </div>

      {/* ── 영역별 점수 ── */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5" data-testid="topik-section-score">
        <h2 className="text-base font-black text-slate-800">{t("p17.topikMock.sectionScoreTitle")}</h2>
        <ul className="mt-3 space-y-2.5">
          {result.sections.map((s) => (
            <li key={s.id} data-testid={`topik-section-${s.id}`} data-score={s.score} data-correct={s.correct} data-total={s.total} className="space-y-1">
              <div className="flex items-center gap-3">
                <span className="w-24 shrink-0 text-xs font-black text-slate-700 md:w-32">{MOCK_SECTION_EMOJI[s.id]} {t(MOCK_SECTION_LABEL_KEYS[s.id])}</span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${s.score >= 70 ? "bg-emerald-500" : s.score >= 40 ? "bg-amber-400" : "bg-rose-400"}`} style={{ width: `${Math.max(0, Math.min(100, s.score))}%` }} />
                </div>
                <span className="w-24 shrink-0 text-right text-xs font-black text-slate-700">{s.score}/100 · {s.correct}/{s.total}</span>
              </div>
              {Array.isArray(s.pointsBands) && s.pointsBands.length ? (
                <p data-testid={`topik-section-points-${s.id}`} className="pl-0.5 text-[10.5px] font-black text-indigo-600 md:pl-0">
                  🏷️ {s.pointsBands.map((b) => t("p17.topikMock.pointsTimes", { p: b.points, n: b.count })).join(" + ")}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>

      {/* ── 유형별 약점 그래프 + 약한 유형 1탭 연습 바로가기 ── */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5" data-testid="topik-weak-chart">
        <h2 className="text-base font-black text-slate-800">{t("p17.topikMock.weakTitle")}</h2>
        <p className="mt-0.5 text-[11.5px] font-bold text-slate-500">{t("p17.topikMock.weakHint")}</p>
        <ul className="mt-3 space-y-2.5">
          {[...result.types].sort((a, b) => a.accuracy - b.accuracy).map((ty) => {
            const link = mockPracticeLink(ty.type, result.level, ty.accuracy);
            return (
              <li key={ty.type} data-testid="topik-weak-row" data-type={ty.type} data-accuracy={ty.accuracy} data-correct={ty.correct} data-total={ty.total} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="w-[68px] shrink-0 text-[11.5px] font-black text-slate-700 md:w-32 md:text-xs">{t(MOCK_TYPE_LABEL_KEYS[ty.type] || ty.type)}</span>
                <div className="h-3 min-w-[40px] flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${typeColor(ty.accuracy)}`} style={{ width: `${ty.accuracy}%` }} />
                </div>
                <span className={`w-[74px] shrink-0 text-right text-[11px] font-black md:text-xs ${typeText(ty.accuracy)}`}>{ty.correct}/{ty.total} · {ty.accuracy}%</span>
                {link ? (
                  <Link
                    to={link.route}
                    data-testid={`topik-weak-practice-${ty.type}`}
                    data-route={link.route}
                    data-difficulty={link.difficulty}
                    className="inline-flex min-h-[34px] shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-indigo-600 px-2.5 text-[10.5px] font-black text-white shadow-sm hover:bg-indigo-700"
                  >
                    {t("p17.topikMock.practiceRowBtn")}
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      {/* ── 🎯 약한 유형 맞춤 연습 TOP 3 → 바로가기 ── */}
      {weakLinks.length ? (
        <div className="rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-4 shadow-sm md:p-5" data-testid="topik-practice-box">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900">{t("p17.topikMock.practiceTitle")}</h2>
            <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10.5px] font-black text-white">{t("p17.topikMock.practiceTop3Label")}</span>
          </div>
          <p className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">{t("p17.topikMock.practiceHint")}</p>
          <ul className="mt-3 space-y-2">
            {weakLinks.map((w, i) => (
              <li key={w.type} data-testid="topik-practice-item" data-type={w.type} data-route={w.route} data-difficulty={w.difficulty}>
                <Link
                  to={w.route}
                  className="flex min-h-[60px] items-center gap-3 rounded-2xl border-2 border-indigo-200 bg-white px-3 py-2 shadow-sm transition hover:border-indigo-400 hover:bg-indigo-50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-black text-white">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-black text-slate-900">
                      {t(MOCK_TYPE_LABEL_KEYS[w.type] || w.type)} · <span className={typeText(w.accuracy)}>{w.accuracy}%</span>
                      <span className="ml-1 text-[11px] font-bold text-slate-400">({w.correct}/{w.total})</span>
                    </span>
                    <span className="mt-0.5 block break-keep text-[11.5px] font-bold text-indigo-700">
                      {t(w.gameKey)} · {gameLevelLabel(w)}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full bg-emerald-500 px-3 py-1.5 text-[11.5px] font-black text-white">▶ {t("p17.topikMock.practiceGo")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* ── 쓰기 답안 · 모범답안 비교 + 자기평가 루브릭 ── */}
      {result.writing && result.writing.length ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5" data-testid="topik-writing-review">
          <h2 className="text-base font-black text-slate-800">{t("p17.topikMock.writingReviewTitle")}</h2>
          <div className="mt-3 space-y-4">
            {result.writing.map((w, i) => {
              const level = self[w.id] || "";
              return (
                <div key={w.id} data-testid="topik-writing-item" data-qid={w.id} data-score={w.score} data-max={w.max} className="rounded-2xl border-2 border-indigo-100 bg-indigo-50/30 p-3 md:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-black text-white">✍️ {i + 1}</span>
                    <span data-testid="topik-writing-score" className="text-xs font-black text-indigo-700">
                      {t("p17.topikMock.writingScore", { score: w.score, max: w.max })}
                    </span>
                    <span data-testid="topik-writing-points" data-points={w.points || w.max} className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10.5px] font-black text-indigo-700">
                      {t("p17.topikMock.pointsBadge", { n: w.points || w.max })}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line break-keep text-[12.5px] font-bold leading-relaxed text-slate-600" dir="auto">{w.prompt}</p>

                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                      <p className="text-[11px] font-black text-slate-500">{t("p17.topikMock.writingMine")}</p>
                      <p data-testid="topik-writing-mine" className="mt-1 whitespace-pre-line break-words text-[13.5px] font-semibold leading-relaxed text-slate-800" dir="auto">
                        {w.answer ? w.answer : <span className="font-bold text-slate-400">{t("p17.topikMock.writingNoAnswer")}</span>}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/60 p-3 ring-1 ring-emerald-200">
                      <p className="text-[11px] font-black text-emerald-700">{t("p17.topikMock.writingModel")}</p>
                      <p data-testid="topik-writing-model" className="mt-1 whitespace-pre-line break-words text-[13px] font-semibold leading-relaxed text-slate-800" dir="auto">
                        {w.modelAnswer}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3">
                    <p className="text-[11px] font-black text-slate-600">
                      {t("p17.topikMock.writingKeywords")} · {t("p17.topikMock.writingMatched", { n: w.matched.length, total: w.keywords.length })}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {w.keywords.map((k) => {
                        const hit = w.matched.includes(k);
                        return (
                          <span
                            key={k}
                            data-testid="topik-keyword-chip"
                            data-hit={hit ? "1" : "0"}
                            className={`rounded-full px-2.5 py-1 text-[11.5px] font-black ring-1 ${
                              hit ? "bg-emerald-500 text-white ring-emerald-500" : "bg-white text-slate-500 ring-slate-200"
                            }`}
                          >
                            {hit ? "✓ " : ""}{k}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {w.writingKind !== "short" ? (
                    <div className="mt-3">
                      <p className="break-keep text-[11.5px] font-black text-slate-600">{t("p17.topikMock.selfRubricTitle")}</p>
                      <div className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
                        {[
                          { key: "high", labelKey: "p17.topikMock.selfHigh", cls: "border-emerald-400 bg-emerald-50 text-emerald-900" },
                          { key: "mid", labelKey: "p17.topikMock.selfMid", cls: "border-amber-400 bg-amber-50 text-amber-900" },
                          { key: "low", labelKey: "p17.topikMock.selfLow", cls: "border-rose-300 bg-rose-50 text-rose-900" },
                        ].map((o) => (
                          <button
                            key={o.key}
                            type="button"
                            data-testid={`topik-self-${o.key}`}
                            data-selected={level === o.key ? "1" : "0"}
                            onClick={() => onSelfChange && onSelfChange(w.id, o.key)}
                            className={`min-h-[48px] rounded-xl border-2 px-2.5 py-2 text-left text-[11.5px] font-black transition ${
                              level === o.key ? `${o.cls} ring-2 ring-offset-1 ring-indigo-300` : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300"
                            }`}
                          >
                            {t(o.labelKey)}
                          </button>
                        ))}
                      </div>
                      {!level ? <p className="mt-1 text-[11px] font-bold text-slate-400">{t("p17.topikMock.selfNone")}</p> : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* ── 오답 목록 + 해설 ── */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 md:p-5" data-testid="topik-wrong-list">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black text-slate-800">{t("p17.topikMock.wrongTitle")}</h2>
          {result.wrong.length ? (
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-black text-rose-700">
              {t("p17.topikMock.wrongCount", { n: result.wrong.length })}
            </span>
          ) : null}
        </div>

        {result.wrong.length === 0 ? (
          <p data-testid="topik-wrong-empty" className="mt-3 rounded-2xl bg-emerald-50 px-4 py-3 text-center text-sm font-black text-emerald-700">
            {t("p17.topikMock.wrongEmpty")}
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {result.wrong.map((w) => (
              <div key={w.id} data-testid="topik-wrong-item" data-qid={w.id} data-type={w.type} className="rounded-2xl border border-rose-100 bg-rose-50/30 p-3 md:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                    {t(MOCK_SECTION_LABEL_KEYS[w.section])} {w.number}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-black text-slate-500 ring-1 ring-slate-200">
                    {t(MOCK_TYPE_LABEL_KEYS[w.type] || w.type)}
                  </span>
                  {w.points ? (
                    <span data-testid="topik-wrong-points" data-points={w.points} className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10.5px] font-black text-indigo-700">
                      {t("p17.topikMock.pointsBadge", { n: w.points })}
                    </span>
                  ) : null}
                  {w.audioText ? (
                    <button
                      type="button"
                      onClick={() => speakText(w.audioText)}
                      className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-black text-sky-700 hover:bg-sky-200"
                    >
                      🔊 {t("p17.topikMock.listenReplay")}
                    </button>
                  ) : null}
                </div>
                <p className="mt-2 break-keep text-[13.5px] font-black text-slate-900" dir="auto">{w.prompt}</p>
                {w.passage ? (
                  <p className="mt-2 whitespace-pre-line rounded-xl bg-white p-2.5 text-[13px] font-semibold leading-relaxed text-slate-800 ring-1 ring-slate-200" dir="auto">
                    {w.passage}
                  </p>
                ) : null}

                {w.options && w.options.length ? (
                  <ul className="mt-2 space-y-1">
                    {w.options.map((opt, oi) => {
                      const isAns = opt === w.correctAnswer;
                      const isMine = opt === w.userAnswer;
                      return (
                        <li
                          key={`${opt}-${oi}`}
                          className={`flex items-start gap-2 rounded-lg px-2 py-1 text-[12.5px] font-bold ${
                            isAns ? "bg-emerald-100 text-emerald-900" : isMine ? "bg-rose-100 text-rose-800" : "bg-white/70 text-slate-600"
                          }`}
                          dir="auto"
                        >
                          <span>{isAns ? "✓" : isMine ? "✗" : "·"}</span>
                          <span className="min-w-0 flex-1">{opt}</span>
                          {isAns ? <span className="shrink-0 text-[10.5px] font-black">{t("p17.topikMock.correctAnswer")}</span> : null}
                          {isMine && !isAns ? <span className="shrink-0 text-[10.5px] font-black">{t("p17.topikMock.myAnswer")}</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="mt-2 grid gap-1.5 text-[12.5px] font-bold">
                    <p className="rounded-lg bg-rose-100 px-2.5 py-1.5 text-rose-800" dir="auto">
                      {t("p17.topikMock.myAnswer")}: {w.userAnswer ? w.userAnswer : t("p17.topikMock.unanswered")}
                    </p>
                    <p className="rounded-lg bg-emerald-100 px-2.5 py-1.5 text-emerald-900" dir="auto">
                      {t("p17.topikMock.correctAnswer")}: {w.correctAnswer}
                    </p>
                  </div>
                )}

                {w.userAnswer === "" && w.options && w.options.length ? (
                  <p className="mt-1 text-[11px] font-black text-rose-600">{t("p17.topikMock.myAnswer")}: {t("p17.topikMock.unanswered")}</p>
                ) : null}

                {w.why ? (
                  <details open data-testid="topik-explain" className="mt-2 rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
                    <summary className="cursor-pointer text-[11.5px] font-black text-indigo-700">💡 {t("p17.topikMock.whyLabel")}</summary>
                    <p className="mt-1 whitespace-pre-line break-keep text-[12.5px] font-semibold leading-relaxed text-slate-700" dir="auto">{w.why}</p>
                  </details>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── 다음 행동 ── */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          data-testid="topik-result-retry"
          onClick={onRetry}
          className="flex min-h-[56px] flex-1 items-center justify-center rounded-2xl bg-indigo-600 px-5 text-base font-black text-white shadow-md hover:bg-indigo-700"
        >
          🔁 {t("p17.topikMock.retryBtn")}
        </button>
        <Link
          to="/wrong-notebook"
          data-testid="topik-result-wrong-notebook"
          className="flex min-h-[56px] flex-1 items-center justify-center rounded-2xl border-2 border-rose-200 bg-white px-5 text-base font-black text-rose-700 hover:bg-rose-50"
        >
          📕 {t("p17.topikMock.goWrongNotebook")}
        </Link>
        <Link
          to="/my-learning"
          className="flex min-h-[56px] flex-1 items-center justify-center rounded-2xl border-2 border-slate-200 bg-white px-5 text-base font-black text-slate-600 hover:bg-slate-50"
        >
          🏠 {t("p17.topikMock.goMyLearning")}
        </Link>
      </div>
    </div>
  );
}
