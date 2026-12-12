import React, { useEffect, useRef, useState } from "react";
import { AlarmClock } from "lucide-react";

export function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

// 응시 화면 상단 남은 시간 표시.
// - 기준값은 서버가 돌려준 남은 초(deadline 기준)이고,
// - 흐르는 시간은 브라우저 시계(Date)가 아니라 경과시간(performance.now)으로만 계산하므로
//   시스템 시계를 바꿔도 시간이 늘어나지 않는다.
// - 탭 전환/복귀 시 다시 계산되어 백그라운드 스로틀링과 무관하게 정확하다.
export default function ExamCountdown({ seconds, onExpire }) {
  const initial = Math.max(0, Math.floor(Number(seconds) || 0));
  const [remaining, setRemaining] = useState(initial);
  const baseRef = useRef(initial);
  const anchorRef = useRef(0);
  const expireRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;

  useEffect(() => {
    baseRef.current = Math.max(0, Math.floor(Number(seconds) || 0));
    anchorRef.current = typeof performance !== "undefined" ? performance.now() : Date.now();
    expireRef.current = false;
    setRemaining(baseRef.current);

    const nowMs = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

    const tick = () => {
      const left = baseRef.current - Math.floor((nowMs() - anchorRef.current) / 1000);
      const safe = left > 0 ? left : 0;
      setRemaining(safe);
      if (safe === 0 && !expireRef.current) {
        expireRef.current = true;
        if (onExpireRef.current) onExpireRef.current();
      }
    };

    tick();
    const id = setInterval(tick, 1000);
    const onVisible = () => {
      if (document.visibilityState !== "hidden") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [seconds]);

  if (!Number.isFinite(Number(seconds))) return null;

  const danger = remaining <= 300;
  return (
    <span
      role="timer"
      aria-live="polite"
      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-sm font-bold tabular-nums ${
        danger
          ? "border-red-200 bg-red-50 text-red-600"
          : "border-slate-200 bg-slate-50 text-slate-700"
      }`}
    >
      <AlarmClock className={`h-4 w-4 ${danger ? "text-red-500" : "text-slate-400"}`} />
      {formatCountdown(remaining)}
    </span>
  );
}