import React from "react";
import { useI18n } from "@/i18n/I18nContext";

// 🃏 2026-12-26 고스톱 손맛 — 정답 순간 탁 붙는 점수 팝업(+10 · 연속 콤보).
//   · GameStageShell 안에 absolute 로 뜬다. pointer-events: none 이라 보기·입력은 그대로.
//   · 자동 진행 타이머는 건드리지 않는다(기존 흐름 그대로).
export default function ScorePop({ show, combo = 0, points = 10 }) {
  const { t } = useI18n();
  if (!show) return null;
  return (
    <div
      aria-live="polite"
      data-testid="score-pop"
      data-combo={combo}
      data-points={points}
      className="pointer-events-none absolute inset-x-0 top-16 z-[60] flex justify-center"
    >
      <div className="kcf-score-pop flex flex-col items-center">
        <span className="rounded-full border-2 border-emerald-300 bg-emerald-400 px-3.5 py-1 text-lg font-extrabold tabular-nums text-[#041a10] shadow-[0_0_28px_-2px_rgba(52,211,153,0.95)]">
          +{points}
        </span>
        {combo >= 2 && (
          <span className="mt-1 rounded-full border border-amber-300/70 bg-amber-400/25 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
            {t("p20.gostop.combo", { n: combo })}
          </span>
        )}
      </div>
    </div>
  );
}
