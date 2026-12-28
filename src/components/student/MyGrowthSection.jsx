import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { loadMergedResearch, submitResearchConsent } from "@/lib/kc2027ResearchService";
import {
  buildStagePlan,
  computePrePostGain,
  formatTestDate,
  summarizeAppTiles,
  summarizeGrowth,
} from "@/lib/kc2027Growth";
import { KC2027_STAGES } from "@/lib/kc2027LevelTest";

const STAGE_LABEL_KEY = {
  pre: "p26.growth.testStagePre",
  mid4: "p26.growth.testStageMid4",
  mid8: "p26.growth.testStageMid8",
  post12: "p26.growth.testStagePost12",
};
const TT_STAGE_KEY = {
  pre: "p26.levelTest.stageTitlePre",
  mid4: "p26.levelTest.stageTitleMid4",
  mid8: "p26.levelTest.stageTitleMid8",
  post12: "p26.levelTest.stageTitlePost12",
};
const APP_NAME_KEY = {
  malmun: "p26.growth.appMalmun",
  malmun3d: "p26.growth.appMalmun3d",
  battlelingo: "p26.growth.appBattlelingo",
  readclick: "p26.growth.appReadclick",
  drive_tikitaka: "p26.growth.appDriveTikitaka",
};
const CLASS_NAME_KEY = {
  BEGINNER: "p26.growth.classBeginner",
  INTERMEDIATE: "p26.growth.classIntermediate",
};

/** 주차별 정확도 선 + 풀이량 막대 (SVG · 340×176 · 외부 라이브러리 0) */
function GrowthChart({ series, t }) {
  const W = 340; const H = 176;
  const left = 34; const right = 14; const top = 16; const base = 96;
  const n = series.length;
  const xOf = (i) => (n === 1 ? (left + W - right) / 2 : left + (i / (n - 1)) * (W - left - right));
  const yOf = (acc) => top + (1 - Math.max(0, Math.min(100, acc)) / 100) * (base - top);
  const maxItems = Math.max(1, ...series.map((p) => p.items));
  const itemKeys = useMemo(() => series.map((p) => p.week), [series]);
  const labelEvery = n <= 4 ? 1 : Math.ceil(n / 4);
  const barBase = 152; const barMax = 24;

  const linePts = series.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p.accuracy).toFixed(1)}`).join(" ");
  const area = n > 1 ? `${linePts} L${xOf(n - 1).toFixed(1)},${base} L${xOf(0).toFixed(1)},${base} Z` : "";

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full max-w-[460px]" role="img" aria-label={t("p26.growth.chartAria")} data-testid="growth-chart">
      {/* 정확도 격자 */}
      {[100, 50, 0].map((g) => (
        <g key={g}>
          <line x1={left} x2={W - right} y1={yOf(g)} y2={yOf(g)} stroke="#e2e8f0" strokeWidth="1" strokeDasharray={g === 0 ? "" : "3 3"} />
          <text x={left - 5} y={yOf(g) + 3.5} textAnchor="end" fontSize="9.5" fill="#94a3b8">{g}%</text>
        </g>
      ))}
      {n > 1 ? <path d={area} fill="#3b82f6" opacity="0.10" /> : null}
      {n > 1 ? <path d={linePts} fill="none" stroke="#2563eb" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /> : null}
      {series.map((p, i) => {
        const last = i === n - 1;
        const x = xOf(i);
        const y = yOf(p.accuracy);
        const bh = Math.max(p.items > 0 ? 2 : 0, Math.round((p.items / maxItems) * barMax));
        const showLabel = i === 0 || last || i === Math.floor((n - 1) / 2) || (n <= 8 && i % labelEvery === 0);
        return (
          <g key={itemKeys[i]}>
            {bh > 0 ? (
              <rect x={x - 5} y={barBase - bh} width="10" height={bh} rx="3" fill="#fdba74" data-testid={`growth-bar-${p.week}`} />
            ) : null}
            <circle cx={x} cy={y} r={last ? 4.6 : 3.2} fill={last ? "#2563eb" : "#93c5fd"} stroke="#fff" strokeWidth="1.4" />
            {last ? <text x={x} y={y - 8} textAnchor={n > 3 ? "end" : "middle"} fontSize="10.5" fontWeight="800" fill="#1d4ed8">{p.accuracy}%</text> : null}
            {showLabel ? <text x={x} y={base + 16} textAnchor={i === 0 ? "start" : last ? "end" : "middle"} fontSize="9.5" fill="#64748b">{p.weekLabel}</text> : null}
          </g>
        );
      })}
      <line x1={left} x2={W - right} y1={barBase} y2={barBase} stroke="#e2e8f0" strokeWidth="1" />
    </svg>
  );
}

function StatBox({ label, value, unit, testId }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2" data-testid={testId}>
      <p className="text-[10.5px] font-bold text-slate-500">{label}</p>
      <p className="mt-0.5 text-base font-black text-slate-800">
        {value}
        {unit ? <span className="ml-0.5 text-[11px] font-bold text-slate-500">{unit}</span> : null}
      </p>
    </div>
  );
}

/**
 * 📈 2027 Wave 3-B — 학생용 「나의 향상 그래프」 + 🔬 익명 연구 활용 동의 (마이페이지 · 학생 본인만)
 *
 *  · student_history/{key} (5대 앱 통합 이력) + 접수판 미러(level_tests·placement·research_consent)를 읽어
 *    - 주차별 정확도·풀이량 차트 (첫 게임부터 누적 · 기록 없으면 정직한 안내)
 *    - Pre → Mid4 → Mid8 → Post12 배지 + 추천 반배정 + 다음 단계 안내
 *    - 5대 앱(말문클릭·말문 3D·배틀링고·읽기클릭·한영 입트임) 합산 타일
 *  · 동의는 체크박스 1개 — 기본값 false · 누르면 student_history(+접수판)에 저장 · 다시 누르면 철회.
 */
export default function MyGrowthSection() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";
  const email = user?.email || "";

  const [state, setState] = useState({ loading: true, error: false, data: null });
  const [consentBusy, setConsentBusy] = useState(false);
  const [consentError, setConsentError] = useState("");
  const [reloadSeq, setReloadSeq] = useState(0);

  const load = useCallback(async () => {
    if (!uid && !email) {
      setState({ loading: false, error: false, data: null });
      return;
    }
    setState((p) => ({ ...p, loading: true, error: false }));
    try {
      const data = await loadMergedResearch({ uid, email });
      setState({ loading: false, error: false, data });
    } catch (e) {
      setState({ loading: false, error: true, data: null });
    }
  }, [uid, email]);

  useEffect(() => { load(); }, [load, reloadSeq]);

  useEffect(() => {
    const onFocus = () => load();
    const onChanged = () => load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("kcf-2027-research-changed", onChanged);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("kcf-2027-research-changed", onChanged);
    };
  }, [load]);

  const data = state.data;
  const summary = useMemo(() => summarizeGrowth(data?.sessions || []), [data]);
  const apps = useMemo(() => summarizeAppTiles(data?.sessions || []), [data]);
  const tests = data?.level_tests || {};
  const plan = useMemo(() => buildStagePlan(tests, Date.now()), [tests]);
  const gain = useMemo(() => computePrePostGain(tests), [tests]);
  const hasAnyRecord = summary.count > 0 || KC2027_STAGES.some((s) => !!tests[s]);
  const placementClass = String(data?.placement?.class_id || "").toUpperCase();
  const hasPlacement = placementClass === "BEGINNER" || placementClass === "INTERMEDIATE";
  const consentOn = !!data?.consent?.on;

  const signGain = (v) => `${v > 0 ? "+" : ""}${v}`;

  const onToggleConsent = async (next) => {
    if (consentBusy) return;
    setConsentBusy(true);
    setConsentError("");
    try {
      const res = await submitResearchConsent({ uid, email, agree: next });
      if (res && res.ok) {
        setState((p) => {
          const prev = p.data || {};
          return {
            ...p,
            data: {
              ...prev,
              consent: { on: !!next, at: res.at || new Date().toISOString(), version: res.version || "2027-v1" },
            },
          };
        });
        try { window.dispatchEvent(new CustomEvent("kcf-2027-research-changed")); } catch (e) { /* 무시 */ }
      } else {
        setConsentError(t("p26.research.saveError"));
      }
    } catch (e) {
      setConsentError(t("p26.research.saveError"));
    } finally {
      setConsentBusy(false);
    }
  };

  const curStageInfo = plan.stages.find((s) => s.id === plan.current) || plan.stages[0];
  const curStageNeedsTest = curStageInfo.state === "current";

  return (
    <section className="mt-4 space-y-4" data-testid="my-growth-section">
      {/* 📈 나의 향상 그래프 */}
      <div className="rounded-2xl border-2 border-indigo-200 bg-white p-4 shadow-sm" data-testid="my-growth-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black text-slate-900">{t("p26.growth.sectionTitle")}</h2>
          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10.5px] font-black text-indigo-700 ring-1 ring-indigo-200">
            🔒 {t("p26.growth.badgePrivate")}
          </span>
        </div>
        <p className="mt-1 break-keep text-xs font-semibold text-slate-500">{t("p26.growth.sub")}</p>

        {state.loading ? (
          <p className="mt-4 rounded-xl bg-slate-50 px-3 py-4 text-center text-sm font-bold text-slate-400">{t("p26.growth.loading")}</p>
        ) : state.error ? (
          <div className="mt-4 rounded-xl bg-rose-50 px-3 py-3 text-center ring-1 ring-rose-200">
            <p className="text-xs font-black text-rose-700">{t("p26.growth.loadError")}</p>
            <button type="button" onClick={() => setReloadSeq((n) => n + 1)} className="mt-2 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-black text-rose-700">
              {t("p26.growth.retry")}
            </button>
          </div>
        ) : !hasAnyRecord ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center" data-testid="my-growth-empty">
            <p className="text-3xl">📈</p>
            <p className="mt-1 text-sm font-black text-slate-700">{t("p26.growth.emptyTitle")}</p>
            <p className="mt-1 break-keep text-xs font-semibold text-slate-500">{t("p26.growth.emptyDesc")}</p>
            <div className="mt-3 flex flex-col justify-center gap-2 sm:flex-row">
              <Link to="/kc2027-level-test" data-testid="my-growth-empty-test" className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white hover:bg-indigo-700">
                {t("p26.growth.emptyCtaTest")}
              </Link>
              <Link to="/games" className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-black text-slate-600 hover:bg-slate-50">
                {t("p26.growth.emptyCtaGame")}
              </Link>
            </div>
          </div>
        ) : (
          <>
            {summary.count > 0 && summary.series.length > 0 ? (
              <div className="mt-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-xs font-black text-slate-700">{t("p26.growth.chartTitle")}</p>
                  <p className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                    <span className="inline-flex items-center gap-1"><i className="inline-block h-1.5 w-3 rounded-full bg-blue-600" />{t("p26.growth.chartLegendAcc")}</span>
                    <span className="inline-flex items-center gap-1"><i className="inline-block h-2 w-2 rounded-sm bg-orange-300" />{t("p26.growth.chartLegendItems")}</span>
                  </p>
                </div>
                <GrowthChart series={summary.series} t={t} />
                {summary.series.length === 1 ? (
                  <p className="mt-1 break-keep rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800">{t("p26.growth.chartOneWeek")}</p>
                ) : null}
                <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  <StatBox label={t("p26.growth.statLatest")} value={`${summary.lastAcc}%`} testId="growth-stat-latest" />
                  <StatBox
                    label={t("p26.growth.statDelta")}
                    value={summary.deltaPp == null ? "—" : signGain(summary.deltaPp)}
                    unit={summary.deltaPp == null ? "" : t("p26.growth.unitPp")}
                    testId="growth-stat-delta"
                  />
                  <StatBox label={t("p26.growth.statItems")} value={summary.items} unit={t("p26.growth.unitItems")} testId="growth-stat-items" />
                  <StatBox label={t("p26.growth.statMinutes")} value={summary.minutes} unit={t("p26.growth.unitMinutes")} testId="growth-stat-minutes" />
                  <StatBox label={t("p26.growth.statCount")} value={summary.count} unit={t("p26.growth.unitCount")} testId="growth-stat-count" />
                </div>
              </div>
            ) : null}

            {/* Pre → Mid → Post 배지 */}
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3" data-testid="growth-tests">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-xs font-black text-slate-700">{t("p26.growth.testsTitle")}</p>
                <span className="text-[10px] font-bold text-slate-400">KC2027-STD-V1</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {plan.stages.map((st) => {
                  const rec = st.record;
                  const tone = rec
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : st.state === "current"
                      ? "border-indigo-400 bg-indigo-50 text-indigo-800"
                      : st.state === "missed"
                        ? "border-dashed border-slate-300 bg-white text-slate-400"
                        : "border-slate-200 bg-white text-slate-400";
                  return (
                    <div key={st.id} className={`rounded-lg border-2 px-1.5 py-1.5 text-center ${tone}`} data-testid={`growth-stage-${st.id}`} data-state={st.state}>
                      <p className="text-[9.5px] font-black leading-tight">{t(STAGE_LABEL_KEY[st.id])}</p>
                      {rec ? (
                        <>
                          <p className="mt-0.5 text-[13px] font-black leading-tight">{Math.round(rec.score)}/{Math.round(rec.total)}</p>
                          <p className="text-[9.5px] font-bold leading-tight">{rec.accuracy}%</p>
                        </>
                      ) : (
                        <p className="mt-0.5 text-[10.5px] font-bold leading-tight">{t("p26.growth.testNotTaken")}</p>
                      )}
                    </div>
                  );
                })}
              </div>
              {!tests.pre ? (
                <p className="mt-2 break-keep text-[11px] font-semibold text-slate-500">{t("p26.growth.testNoRecord")}</p>
              ) : null}
              {gain ? (
                <p className="mt-2 inline-flex rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-black text-emerald-800" data-testid="growth-gain">
                  {t("p26.growth.gainLabel", { gain: signGain(gain.gainPp) })}
                </p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-bold">
                <span className="rounded-full bg-white px-2 py-0.5 text-slate-700 ring-1 ring-slate-200">
                  {t("p26.growth.placementLabel")}:{" "}
                  {hasPlacement ? t(CLASS_NAME_KEY[placementClass]) : t("p26.growth.classNone")}
                </span>
                {curStageNeedsTest ? (
                  <span className="text-indigo-700">{t("p26.growth.testNextNow", { stage: t(STAGE_LABEL_KEY[plan.current]) })}</span>
                ) : plan.nextStage ? (
                  <span className="text-slate-600">
                    {t("p26.growth.testNextIn", { stage: t(STAGE_LABEL_KEY[plan.nextStage]), days: plan.daysToNextStage ?? 0 })}
                  </span>
                ) : (
                  <span className="text-emerald-700">{t("p26.growth.testAllDone")}</span>
                )}
              </div>
              <p className="mt-1.5 break-keep text-[10.5px] font-semibold text-slate-400">{t("p26.growth.placementNote")}</p>
              <Link
                to="/kc2027-level-test"
                data-testid="growth-test-cta"
                className="mt-2.5 flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow-sm hover:bg-indigo-700"
              >
                {tests[plan.current]
                  ? t("p26.growth.testCtaRetake", { stage: t(STAGE_LABEL_KEY[plan.current]) })
                  : t("p26.growth.testCta")}
              </Link>
            </div>

            {/* 5대 앱 합산 */}
            <div className="mt-3" data-testid="growth-apps">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-xs font-black text-slate-700">{t("p26.growth.appsTitle")}</p>
                <p className="text-[10.5px] font-bold text-slate-500">
                  {apps.five.count > 0
                    ? (apps.five.accuracy != null
                      ? t("p26.growth.appsTotalFmt", { count: apps.five.count, items: apps.five.items, minutes: apps.five.minutes, acc: apps.five.accuracy })
                      : t("p26.growth.appsTotalNoAcc", { count: apps.five.count, items: apps.five.items, minutes: apps.five.minutes }))
                    : t("p26.growth.appsNone")}
                </p>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                {apps.tiles.map((tile) => (
                  <div key={tile.id} className="rounded-xl border border-slate-200 bg-white px-1.5 py-2 text-center" data-testid={`growth-app-${tile.id}`} data-count={tile.count}>
                    <p className="text-lg leading-none">{tile.emoji}</p>
                    <p className="mt-1 text-[10px] font-black leading-tight text-slate-700">{t(APP_NAME_KEY[tile.id])}</p>
                    <p className="mt-0.5 text-[11px] font-black leading-tight" style={{ color: tile.count ? tile.color : "#94a3b8" }}>
                      {tile.count ? t("p26.growth.appsCountFmt", { n: tile.count }) : "—"}
                    </p>
                    {tile.count ? (
                      <p className="text-[9.5px] font-bold leading-tight text-slate-500">{t("p26.growth.appsAccFmt", { acc: tile.accuracy })}</p>
                    ) : null}
                  </div>
                ))}
              </div>
              {apps.other.count > 0 ? (
                <p className="mt-1 text-[10.5px] font-bold text-slate-400">{t("p26.growth.appsOtherFmt", { n: apps.other.count })}</p>
              ) : null}
            </div>
          </>
        )}
      </div>

      {/* 🔬 익명 연구 활용 동의 — 기본값 false · 선택 · 언제든 철회 */}
      <div className="rounded-2xl border-2 border-emerald-200 bg-white p-4 shadow-sm" data-testid="research-consent-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-black text-slate-900">{t("p26.research.title")}</h2>
          <span
            data-testid="research-consent-status"
            data-on={consentOn ? "1" : "0"}
            className={
              consentOn
                ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-800 ring-1 ring-emerald-300"
                : "rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-black text-slate-600 ring-1 ring-slate-200"
            }
          >
            {consentOn ? `✓ ${t("p26.research.statusOn")}` : t("p26.research.statusOff")}
          </span>
        </div>
        <p className="mt-1.5 break-keep text-xs font-semibold leading-relaxed text-slate-600">{t("p26.research.desc")}</p>
        {!uid && !email ? (
          <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-bold text-slate-500">{t("p26.research.needLogin")}</p>
        ) : (
          <label
            htmlFor="kc2027-research-consent"
            className={`mt-2.5 flex cursor-pointer items-start gap-2.5 rounded-xl border-2 px-3 py-2.5 transition ${consentOn ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-slate-50 hover:border-emerald-200"}`}
          >
            <input
              id="kc2027-research-consent"
              data-testid="research-consent-checkbox"
              type="checkbox"
              className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-600"
              checked={consentOn}
              disabled={consentBusy || state.loading}
              onChange={(e) => onToggleConsent(e.target.checked)}
            />
            <span className="break-keep text-xs font-black leading-relaxed text-slate-800">{t("p26.research.checkbox")}</span>
          </label>
        )}
        {consentBusy ? <p className="mt-1.5 text-[11px] font-bold text-slate-500">{t("p26.research.saving")}</p> : null}
        {consentError ? (
          <p className="mt-1.5 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] font-black text-rose-700 ring-1 ring-rose-200" data-testid="research-consent-error">
            {consentError}
          </p>
        ) : null}
        <ul className="mt-2 space-y-0.5 text-[10.5px] font-semibold text-slate-500">
          <li>· {t("p26.research.what1")}</li>
          <li>· {t("p26.research.what2")}</li>
          <li>· {t("p26.research.note")}</li>
        </ul>
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold text-slate-400">
          <span>{t("p26.research.defaultOff")}</span>
          {data?.consent?.at ? <span>{t("p26.research.atFmt", { date: formatTestDate(data.consent.at) })}</span> : null}
          <span>{t("p26.research.versionFmt", { v: data?.consent?.version || "2027-v1" })}</span>
        </p>
      </div>
    </section>
  );
}
