import React from "react";
import { Pause, Play, Square } from "lucide-react";

// F-1 전체 반복 듣기 컨트롤. ▶ 전체 재생 / ⏸ 일시정지 / ■ 정지 + 반복·속도·쉬는 시간.
const REPEAT_OPTIONS = [
  { value: 1, label: "1회" },
  { value: 3, label: "3회" },
  { value: 5, label: "5회" },
  { value: "infinite", label: "무한" },
];
const RATE_OPTIONS = [0.5, 0.75, 1.0, 1.25, 1.5];
const GAP_OPTIONS = [
  { value: 2, label: "2초" },
  { value: 3, label: "3초" },
  { value: 5, label: "5초" },
];

const selectClass =
  "min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-400";

export default function PlaybackControls({
  status,
  settings,
  onSettingsChange,
  onPlay,
  onPause,
  onResume,
  onStop,
  disabled,
}) {
  const isActive = status === "playing" || status === "paused";
  const selectHandler = (key) => (e) =>
    onSettingsChange(key, e.target.value === "infinite" ? "infinite" : Number(e.target.value));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          type="button"
          className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-blue-500 px-5 text-sm font-semibold text-white shadow hover:bg-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:opacity-40 sm:flex-none"
          onClick={onPlay}
          disabled={disabled || isActive}
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          전체 재생
        </button>
        <button
          type="button"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:opacity-40"
          onClick={status === "paused" ? onResume : onPause}
          disabled={disabled || (status === "paused" ? false : status !== "playing")}
        >
          {status === "paused" ? (
            <>
              <Play className="h-4 w-4" aria-hidden="true" />
              이어서 재생
            </>
          ) : (
            <>
              <Pause className="h-4 w-4" aria-hidden="true" />
              일시정지
            </>
          )}
        </button>
        <button
          type="button"
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:opacity-40"
          onClick={onStop}
          disabled={disabled || !isActive}
        >
          <Square className="h-4 w-4" aria-hidden="true" />
          정지
        </button>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500">반복</span>
          <select
            className={selectClass}
            value={settings.repeat}
            onChange={selectHandler("repeat")}
            aria-label="반복 횟수"
          >
            {REPEAT_OPTIONS.map((o) => (
              <option key={String(o.value)} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500">속도</span>
          <select
            className={selectClass}
            value={settings.rate}
            onChange={selectHandler("rate")}
            aria-label="재생 속도"
          >
            {RATE_OPTIONS.map((r) => (
              <option key={r} value={r}>
                {r}x
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-slate-500">쉬는 시간</span>
          <select
            className={selectClass}
            value={settings.gapSeconds}
            onChange={selectHandler("gapSeconds")}
            aria-label="문장 사이 쉬는 시간"
          >
            {GAP_OPTIONS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}