import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { loadMyMockResults, readLastMockResult } from "@/lib/topikMockService";

/**
 * 🏛️ 마이페이지 — TOPIK 모의 시험장 진입 카드 + 3단계 불빛 순서 가이드
 *   초등학생 1학년·70대도 그대로 따라 누를 수 있게:
 *     ① TOPIK I / II 고르기 → ② 시간 맞추고 OMR 누르기 → ③ 내 예상 급수·약점 보기
 *   큰 번호·아이콘·짧은 1줄 설명 + [▶ 따라 하며 시작하기] 버튼.
 */
const STEPS = [
  { n: 1, emoji: "🎯", titleKey: "p17.topikMock.step1Title", descKey: "p17.topikMock.step1Desc", tone: "amber" },
  { n: 2, emoji: "⏱️", titleKey: "p17.topikMock.step2Title", descKey: "p17.topikMock.step2Desc", tone: "indigo" },
  { n: 3, emoji: "🏆", titleKey: "p17.topikMock.step3Title", descKey: "p17.topikMock.step3Desc", tone: "emerald" },
];

const TONE = {
  amber: "bg-amber-400 text-amber-950 shadow-[0_0_16px_rgba(251,191,36,0.75)] ring-amber-200",
  indigo: "bg-indigo-500 text-white shadow-[0_0_16px_rgba(99,102,241,0.65)] ring-indigo-200",
  emerald: "bg-emerald-500 text-white shadow-[0_0_16px_rgba(16,185,129,0.65)] ring-emerald-200",
};

export default function TopikMockGuideCard() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";
  const [last, setLast] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const local = readLastMockResult(uid);
      if (alive) setLast(local);
      if (uid) {
        const rows = await loadMyMockResults(uid);
        const top = rows && rows[0];
        if (alive && top && (!local || String(top.finishedAt || "") >= String(local.finishedAt || ""))) {
          setLast({
            level: top.level,
            mode: top.mode,
            totalScore: top.totalScore,
            maxScore: top.maxScore,
            grade: top.grade,
            passed: top.passed,
            finishedAt: top.finishedAt,
          });
        }
      }
      if (alive) setLoaded(true);
    })();
    return () => { alive = false; };
  }, [uid]);

  const gradeText = (g) => {
    const m = /^([1-6])급$/.exec(String(g || ""));
    if (!m) return "";
    return t(`p17.topikMock.grade${m[1]}`);
  };

  return (
    <section
      data-testid="topik-guide-card"
      data-loaded={loaded ? "1" : "0"}
      className="mt-4 rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-indigo-50 p-4 shadow-md md:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-400 text-3xl shadow-lg md:h-16 md:w-16 md:text-4xl" aria-hidden="true">
          🏛️
        </span>
        <div className="min-w-0 flex-1">
          <span className="inline-flex rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-black text-amber-950 shadow-sm">
            ✨ {t("p17.topikMock.entryBadge")}
          </span>
          <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900 md:text-2xl">
            {t("p17.topikMock.entryTitle")}
          </h2>
          <p className="mt-1 break-keep text-[12.5px] font-bold text-slate-600 md:text-sm">
            {t("p17.topikMock.entryDesc")}
          </p>
        </div>
      </div>

      {/* 3단계 불빛 순서 가이드 */}
      <ol className="mt-4 grid gap-2 md:grid-cols-3" data-testid="topik-guide-steps">
        {STEPS.map((s, i) => (
          <li
            key={s.n}
            data-testid={`topik-guide-step-${s.n}`}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white/90 p-3 shadow-sm"
          >
            <span
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-black ring-4 ${TONE[s.tone]}`}
              aria-hidden="true"
            >
              {s.emoji}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-[13.5px] font-black leading-tight text-slate-900 md:text-sm">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[11px] font-black text-white">{s.n}</span>
                {t(s.titleKey)}
              </p>
              <p className="mt-0.5 break-keep text-[11.5px] font-bold leading-snug text-slate-500">{t(s.descKey)}</p>
            </div>
            {i < STEPS.length - 1 ? (
              <span className="hidden shrink-0 text-lg font-black text-indigo-300 md:inline" aria-hidden="true">→</span>
            ) : null}
          </li>
        ))}
      </ol>

      {/* 지난 기록 */}
      <p
        data-testid="topik-guide-last"
        data-has-record={last ? "1" : "0"}
        className={`mt-3 break-keep rounded-xl px-3 py-2 text-center text-xs font-black ${
          last ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-white/70 text-slate-500 ring-1 ring-slate-200"
        }`}
      >
        {last
          ? last.grade
            ? t("p17.topikMock.lastResult", { grade: gradeText(last.grade), score: last.totalScore, max: last.maxScore })
            : t("p17.topikMock.lastResultFail", { score: last.totalScore, max: last.maxScore })
          : t("p17.topikMock.noRecord")}
      </p>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Link
          to="/topik-mock?guide=1"
          data-testid="topik-guide-start"
          className="flex min-h-[56px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-sky-500 px-5 text-base font-black text-white shadow-lg transition hover:from-indigo-700 hover:to-sky-600"
        >
          ▶ {t("p17.topikMock.startGuideBtn")}
        </Link>
        <Link
          to="/topik-mock"
          data-testid="topik-guide-go"
          className="flex min-h-[48px] items-center justify-center rounded-2xl border-2 border-indigo-200 bg-white px-4 text-sm font-black text-indigo-700 hover:bg-indigo-50"
        >
          {t("p17.topikMock.goNow")} →
        </Link>
      </div>
    </section>
  );
}
