import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/lib/AuthContext";
import { computeTopikCalibration } from "@/lib/topikMock";
import { loadTopikCalibrationSamples, saveTopikCalibration } from "@/lib/topikMockService";

/**
 * 📊 실제 TOPIK 응시 점수 제보 → 누적 보정표 (topik_calibration · ₩0)
 *   · 선택 입력(비강제) · 이메일·이름 저장 안 함(익명 숫자만)
 *   · 표본 N < 5 → "현재 제보 N건 · 5건 이상 쌓이면 보정 시작" (더미 데이터 금지)
 *   · N ≥ 5 → 보정 추정치 + ±오차 범위 + 표본 수 표시
 */
export default function TopikMockCalibration({ result }) {
  const { t } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [samples, setSamples] = useState(null); // null = 불러오는 중
  const [actualLevel, setActualLevel] = useState(result?.level === "topik2" ? "topik2" : "topik1");
  const [actualScore, setActualScore] = useState("");
  const [actualRound, setActualRound] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(""); // '' | saved | error | invalid

  useEffect(() => {
    setActualLevel(result?.level === "topik2" ? "topik2" : "topik1");
  }, [result?.level]);

  const refresh = useCallback(async () => {
    try {
      const list = await loadTopikCalibrationSamples();
      setSamples(Array.isArray(list) ? list : []);
    } catch (e) {
      setSamples([]);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const actualMax = actualLevel === "topik2" ? 300 : 200;
  const mockLevel = result?.level === "topik2" ? "topik2" : "topik1";
  const cal = useMemo(
    () => computeTopikCalibration(samples || [], mockLevel, Number(result?.totalScore) || 0),
    [samples, mockLevel, result?.totalScore]
  );

  const onSubmit = useCallback(async () => {
    if (busy) return;
    setStatus("");
    const sc = Number(actualScore);
    if (String(actualScore).trim() === "" || !Number.isFinite(sc) || sc < 0 || sc > actualMax || Math.round(sc) !== sc) {
      setStatus("invalid");
      return;
    }
    setBusy(true);
    try {
      const res = await saveTopikCalibration(uid, {
        mockLevel: result?.level,
        mockMode: result?.mode,
        mockScore: Number(result?.totalScore) || 0,
        mockMax: Number(result?.maxScore) || 200,
        actualLevel,
        actualScore: sc,
        actualRound,
      });
      if (res && res.ok) {
        setStatus("saved");
        setActualScore("");
        setActualRound("");
        setSamples(null);
        await refresh();
      } else {
        setStatus("error");
      }
    } catch (e) {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }, [busy, actualScore, actualMax, uid, result, actualLevel, actualRound, refresh]);

  return (
    <div data-testid="topik-calibration" className="rounded-3xl border border-sky-200 bg-white p-4 md:p-5">
      <details data-testid="topik-cal-details" className="group">
        <summary
          data-testid="topik-cal-open"
          className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-2 rounded-2xl bg-sky-50 px-3 py-2.5 text-sm font-black text-sky-900 ring-1 ring-sky-200 marker:hidden"
        >
          <span className="min-w-0 break-keep">📊 {t("p17.topikMock.calTitle")}</span>
          <span aria-hidden="true" className="shrink-0 text-[11px] font-black text-sky-600 group-open:hidden">＋</span>
          <span aria-hidden="true" className="hidden shrink-0 text-[11px] font-black text-sky-600 group-open:inline">－</span>
        </summary>

        <div data-testid="topik-cal-form" className="mt-3 space-y-3">
          <p className="break-keep text-[12px] font-bold leading-relaxed text-slate-500">{t("p17.topikMock.calDesc")}</p>

          <div className="rounded-2xl bg-slate-50 px-3 py-2 ring-1 ring-slate-200">
            <p className="text-[11px] font-black text-slate-500">{t("p17.topikMock.calMockScore")}</p>
            <p data-testid="topik-cal-mock-score" className="mt-0.5 text-base font-black text-indigo-700">
              {Number(result?.totalScore) || 0} / {Number(result?.maxScore) || 0}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="block min-w-0">
              <span className="text-[11px] font-black text-slate-600">{t("p17.topikMock.calActualLevel")}</span>
              <select
                data-testid="topik-cal-level"
                value={actualLevel}
                onChange={(e) => {
                  setActualLevel(e.target.value === "topik2" ? "topik2" : "topik1");
                  setStatus("");
                }}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-black text-slate-800 outline-none focus:border-sky-400"
              >
                <option value="topik1">{t("p17.topikMock.calLevel1")}</option>
                <option value="topik2">{t("p17.topikMock.calLevel2")}</option>
              </select>
            </label>

            <label className="block min-w-0">
              <span className="text-[11px] font-black text-slate-600">{t("p17.topikMock.calActualScore")}</span>
              <input
                data-testid="topik-cal-score"
                type="number"
                inputMode="numeric"
                min={0}
                max={actualMax}
                step={1}
                value={actualScore}
                onChange={(e) => {
                  setActualScore(e.target.value);
                  setStatus("");
                }}
                placeholder={t("p17.topikMock.calScorePlaceholder", { max: actualMax })}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-black text-slate-800 outline-none focus:border-sky-400"
              />
            </label>

            <label className="block min-w-0 sm:col-span-2">
              <span className="text-[11px] font-black text-slate-600">{t("p17.topikMock.calRound")}</span>
              <input
                data-testid="topik-cal-round"
                type="text"
                maxLength={40}
                value={actualRound}
                onChange={(e) => setActualRound(e.target.value)}
                placeholder={t("p17.topikMock.calRoundPlaceholder")}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-800 outline-none focus:border-sky-400"
              />
            </label>
          </div>

          <button
            type="button"
            data-testid="topik-cal-submit"
            onClick={onSubmit}
            disabled={busy}
            className="min-h-[52px] w-full rounded-2xl bg-sky-600 px-4 text-base font-black text-white shadow-sm transition hover:bg-sky-700 disabled:opacity-50"
          >
            {busy ? `⏳ ${t("p17.topikMock.calSubmitting")}` : `📨 ${t("p17.topikMock.calSubmit")}`}
          </button>

          {status ? (
            <p
              data-testid="topik-cal-status"
              data-state={status}
              role="status"
              className={`break-keep rounded-xl px-3 py-2 text-[12px] font-black ${
                status === "saved"
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : "bg-rose-50 text-rose-700 ring-1 ring-rose-200"
              }`}
            >
              {status === "saved"
                ? t("p17.topikMock.calSaved")
                : status === "invalid"
                  ? t("p17.topikMock.calInvalid", { max: actualMax })
                  : t("p17.topikMock.calError")}
            </p>
          ) : null}

          <p className="break-keep text-[11px] font-bold text-slate-400">🔒 {t("p17.topikMock.calPrivacy")}</p>
        </div>
      </details>

      {/* 보정 추정치 — 표본 수에 따라 정직하게 */}
      <div
        data-testid="topik-cal-estimate"
        data-ready={cal.ready ? "1" : "0"}
        data-n={cal.n}
        className="mt-3 rounded-2xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200"
      >
        {samples === null ? (
          <p className="text-[12px] font-bold text-slate-500">⏳ {t("p17.topikMock.calLoading")}</p>
        ) : cal.ready ? (
          <>
            <p data-testid="topik-cal-estimate-text" className="break-keep text-sm font-black text-indigo-800">
              🎯 {t("p17.topikMock.calEstimate", { score: cal.estimate, err: cal.margin })}
            </p>
            <p data-testid="topik-cal-estimate-note" className="mt-0.5 break-keep text-[11.5px] font-bold text-slate-500">
              {t("p17.topikMock.calEstimateNote", { n: cal.n, diff: cal.meanDiff })}
            </p>
          </>
        ) : (
          <p data-testid="topik-cal-count-text" className="break-keep text-[12.5px] font-black text-slate-600">
            📈 {t("p17.topikMock.calCount", { n: cal.n })}
          </p>
        )}
      </div>
    </div>
  );
}
