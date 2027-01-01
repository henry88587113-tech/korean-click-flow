import React from "react";

// 🚪 v1.1.98 문 전환 연출 — 문을 열고 들어갈 때/나올 때 화면이 툭 끊기지 않게
//   · phase="out": 0.34초 동안 화면이 살짝 확대(1.00 → 1.06)되며 따뜻한 빛으로 부드럽게 덮인다
//   · phase="in" : 도착한 화면이 0.36초 동안 1.06 → 1.00 으로 돌아오며 드러난다
//   · 순수 CSS · 외부 에셋 0 · prefers-reduced-motion 이면 즉시 전환
export const DOOR_FX_MS = 340;

const DOOR_FX_CSS = `
@keyframes kcfDoorFxOut { 0% { opacity: 0; transform: scale(1); } 100% { opacity: 1; transform: scale(1.09); } }
@keyframes kcfDoorFxIn { 0% { opacity: 1; transform: scale(1.09); } 100% { opacity: 0; transform: scale(1); } }
@keyframes kcfDoorCard { 0% { opacity: 0; transform: translateY(10px) scale(0.86); } 40% { opacity: 1; transform: translateY(0) scale(1.05); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes kcfDoorZoom { 0% { transform: scale(1); opacity: 1; } 100% { transform: scale(1.07); opacity: 0.3; } }
@keyframes kcfDoorArrive { 0% { transform: scale(0.93); opacity: 0.35; } 100% { transform: scale(1); opacity: 1; } }
.kcf-door-fx { position: fixed; inset: 0; z-index: 2147483550; display: grid; place-items: center; pointer-events: none; background: radial-gradient(circle at 50% 46%, rgba(255,249,232,0.97) 0%, rgba(254,235,200,0.94) 46%, rgba(253,214,170,0.9) 100%); }
.kcf-door-fx-out { animation: kcfDoorFxOut 0.34s ease-out both; }
.kcf-door-fx-in { animation: kcfDoorFxIn 0.36s ease-out both; }
.kcf-door-fx-card { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 22px; border-radius: 24px; border: 3px solid #fff; background: rgba(255,255,255,0.74); box-shadow: 0 18px 38px -18px rgba(180,120,40,0.7); animation: kcfDoorCard 0.34s ease-out both; }
.kcf-door-fx-emoji { font-size: 42px; line-height: 1; }
.kcf-door-fx-label { font-size: 16px; font-weight: 900; color: #7c2d12; white-space: nowrap; }
.kcf-door-zoom { animation: kcfDoorZoom 0.34s ease-in both; transform-origin: 50% 50%; }
.kcf-door-arrive { animation: kcfDoorArrive 0.36s ease-out both; transform-origin: 50% 50%; }
@media (prefers-reduced-motion: reduce) {
  .kcf-door-fx-out, .kcf-door-fx-in, .kcf-door-fx-card, .kcf-door-zoom, .kcf-door-arrive { animation-duration: 0.01s !important; }
  .kcf-door-zoom { opacity: 0.3; }
}
`;

export default function DoorTransition({ fx }) {
  if (!fx) return null;
  const phase = fx.phase === "in" ? "in" : "out";
  return (
    <div
      data-testid="door-transition"
      data-phase={phase}
      aria-live="polite"
      className={"kcf-door-fx kcf-door-fx-" + phase}
    >
      <style>{DOOR_FX_CSS}</style>
      <div className="kcf-door-fx-card">
        <span className="kcf-door-fx-emoji" aria-hidden="true">{fx.emoji || "🚪"}</span>
        <span className="kcf-door-fx-label">{fx.label || "문을 여는 중"}</span>
      </div>
    </div>
  );
}
