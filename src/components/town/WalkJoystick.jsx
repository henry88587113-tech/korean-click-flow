import React, { useEffect, useRef, useState } from "react";

// 🕹️ 가상 조이스틱 + 키보드(방향키·WASD) 걷기 입력 — 미니룸(#/miniroom)과 타운(#/town)이 함께 쓴다.
//   · 모바일: 동그란 조이스틱을 손가락으로 밀면 그 방향으로 걷는다 (초1·70대도 1초에 이해!)
//   · PC: 방향키(↑↓←→) / WASD 를 누르고 있는 동안 걷는다
//   · 추가 비용 ₩0 · 외부 라이브러리 0 — 포인터 이벤트 + requestAnimationFrame 만 사용

const KEY_VEC = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
};

// 키보드 입력 — 누르고 있는 키를 Set 에 담아 둔다 (enabled=false 면 듣지 않는다)
export function useWalkKeys(enabled) {
  const downRef = useRef(null);
  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      downRef.current = null;
      return undefined;
    }
    const down = new Set();
    downRef.current = down;
    const isTyping = (el) =>
      Boolean(el) && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable === true);
    const onKeyDown = (e) => {
      if (isTyping(e.target) || !KEY_VEC[e.key]) return;
      down.add(e.key);
      if (e.cancelable) e.preventDefault();
    };
    const onKeyUp = (e) => {
      if (!KEY_VEC[e.key]) return;
      down.delete(e.key);
    };
    const onBlur = () => down.clear();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      downRef.current = null;
    };
  }, [enabled]);
  return downRef;
}

// 지금 눌린 키 → 방향 벡터 (대각선은 길이 1로 맞춘다)
export function readKeyVector(downRef) {
  const down = downRef && downRef.current;
  if (!down || down.size === 0) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const k of down) {
    const v = KEY_VEC[k];
    if (v) {
      x += v[0];
      y += v[1];
    }
  }
  if (x === 0 && y === 0) return { x: 0, y: 0 };
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

export function WalkJoystick({ onChange, className = "", size = 88 }) {
  const padRef = useRef(null);
  const pidRef = useRef(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const lastRef = useRef({ x: 0, y: 0 });

  const emit = (x, y) => {
    const prev = lastRef.current;
    if (Math.abs(prev.x - x) < 0.01 && Math.abs(prev.y - y) < 0.01) return;
    lastRef.current = { x, y };
    onChange?.(x, y);
  };

  const calc = (clientX, clientY) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxTravel = rect.width * 0.32;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > maxTravel) {
      dx = (dx / len) * maxTravel;
      dy = (dy / len) * maxTravel;
    }
    setKnob({ x: dx, y: dy, active: true });
    const nx = dx / maxTravel;
    const ny = dy / maxTravel;
    if (Math.hypot(nx, ny) < 0.16) emit(0, 0);
    else emit(nx, ny);
  };

  const onDown = (e) => {
    e.preventDefault();
    e.stopPropagation();
    pidRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* noop */
    }
    calc(e.clientX, e.clientY);
  };
  const onMove = (e) => {
    if (pidRef.current !== e.pointerId) return;
    if (e.cancelable) e.preventDefault();
    calc(e.clientX, e.clientY);
  };
  const onUp = (e) => {
    if (pidRef.current !== e.pointerId) return;
    pidRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    emit(0, 0);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      /* noop */
    }
  };

  return (
    <div
      ref={padRef}
      data-testid="walk-joystick"
      data-active={knob.active ? "1" : "0"}
      role="application"
      aria-label="가상 조이스틱 — 손가락으로 밀면 그 방향으로 걸어요"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      className={
        "touch-none select-none rounded-full border-[3px] border-white/95 bg-white/65 shadow-[0_8px_18px_-8px_rgba(15,23,42,0.55)] backdrop-blur-sm " +
        className
      }
      style={{ width: size, height: size, touchAction: "none", WebkitTapHighlightColor: "transparent" }}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 text-[11px] font-black leading-none text-slate-400">
        <span className="absolute left-1/2 top-1 -translate-x-1/2">▲</span>
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2">▼</span>
        <span className="absolute left-1 top-1/2 -translate-y-1/2">◀</span>
        <span className="absolute right-1 top-1/2 -translate-y-1/2">▶</span>
      </span>
      <span
        data-testid="walk-joystick-knob"
        aria-hidden="true"
        className={
          "pointer-events-none absolute left-1/2 top-1/2 block h-[42%] w-[42%] rounded-full border-2 border-amber-500 bg-gradient-to-b from-amber-300 to-orange-400 shadow-[0_4px_8px_-2px_rgba(120,53,15,0.6)] " +
          (knob.active ? "scale-110" : "")
        }
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

export default WalkJoystick;
