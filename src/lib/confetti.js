/**
 * confetti.js — 축하 폭죽 팡파레 (canvas-confetti 래퍼)
 *
 * 쓰는 곳
 *  · 게임 결과: 정답률 90% 이상 고득점, 기기 신기록
 *  · 방탈출: 탈출 성공
 *
 * 원칙
 *  1) `prefers-reduced-motion: reduce` 인 사용자에게는 절대 터뜨리지 않는다
 *     (어지럼증·멀미를 유발하지 않도록). 화면 축하 문구는 그대로 보인다.
 *  2) 폭죽은 "있으면 좋은 것"이므로, 캔버스를 못 만들거나 브라우저가 막아도
 *     게임·결과 화면이 절대 깨지지 않게 모든 호출을 try/catch 로 감싼다.
 *  3) 탭이 화면에 없을 때(document.hidden)는 그리지 않는다 — 복귀 시 터지는
 *     어색한 장면과 불필요한 연산을 막는다.
 */
import confetti from "canvas-confetti";

// 우하단 플로팅 버튼(≈2147482900)보다는 아래, 일반 모달(120)보다는 위.
const Z_INDEX = 2147482600;

/** 사용자가 '동작 줄이기'를 켰는지. */
export function prefersReducedMotion() {
  try {
    return Boolean(
      typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  } catch {
    return false;
  }
}

/** 지금 폭죽을 터뜨려도 되는 환경인지. */
export function canCelebrate() {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (prefersReducedMotion()) return false;
  if (document.hidden) return false;
  return true;
}

/**
 * 우리가 직접 만든 <canvas> 한 장에 폭죽을 그린다.
 *  · 라이브러리 기본값(useWorker)은 일부 브라우저·임베드 환경에서 워커를 못 만들어
 *    조용히 아무것도 그리지 않는 경우가 있었다(타이핑 게임 결과 화면에서 재현).
 *  · 캔버스를 우리가 붙이므로 '폭죽이 실제로 그려졌는지' 화면에서 바로 확인할 수 있다.
 */
let canvasEl = null;
let cannon = null;

function ensureCannon() {
  if (cannon) return cannon;
  canvasEl = document.createElement("canvas");
  canvasEl.id = "kcf-confetti-canvas";
  canvasEl.setAttribute("aria-hidden", "true");
  Object.assign(canvasEl.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: String(Z_INDEX),
  });
  document.body.appendChild(canvasEl);
  cannon = confetti.create(canvasEl, { resize: true, useWorker: false });
  return cannon;
}

/** 옵션 하나를 안전하게 발사한다. 성공하면 true. */
function fire(options) {
  if (!canCelebrate()) return false;
  try {
    ensureCannon()({
      disableForReducedMotion: true,
      ...options,
    });
    return true;
  } catch {
    /* 캔버스를 못 만들거나 라이브러리가 막혀도 화면은 그대로 둔다 */
    return false;
  }
}

/** 여러 발을 조금씩 시간차로 터뜨린다(타이머는 모두 try 안에서). */
function sequence(steps) {
  if (!canCelebrate()) return false;
  let fired = false;
  steps.forEach(([delay, options]) => {
    if (!delay) {
      fired = fire(options) || fired;
      return;
    }
    try {
      window.setTimeout(() => fire(options), delay);
      fired = true;
    } catch {
      /* 타이머를 못 걸어도 첫 발은 이미 나갔다 */
    }
  });
  return fired;
}

/** 정답률 90% 이상 — 양옆에서 짧게 터지는 기본 축하. */
export function celebrateHighScore() {
  return sequence([
    [0, { particleCount: 70, spread: 62, startVelocity: 42, origin: { x: 0.5, y: 0.68 }, ticks: 170 }],
    [130, { particleCount: 45, angle: 60, spread: 55, origin: { x: 0, y: 0.72 }, ticks: 160 }],
    [230, { particleCount: 45, angle: 120, spread: 55, origin: { x: 1, y: 0.72 }, ticks: 160 }],
  ]);
}

/** 기기 신기록 — 더 길고 화려하게(색종이 + 별 모양 없이 기본 도형). */
export function celebrateRecord() {
  return sequence([
    [0, { particleCount: 120, spread: 90, startVelocity: 48, origin: { x: 0.5, y: 0.66 }, ticks: 220 }],
    [150, { particleCount: 70, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, ticks: 200 }],
    [260, { particleCount: 70, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, ticks: 200 }],
    [520, { particleCount: 90, spread: 110, startVelocity: 36, origin: { x: 0.5, y: 0.42 }, ticks: 240 }],
  ]);
}

/** 방탈출 탈출 성공 — 문이 열리며 위로 솟는 폭죽. */
export function celebrateEscape() {
  return sequence([
    [0, { particleCount: 90, spread: 75, startVelocity: 44, origin: { x: 0.5, y: 0.78 }, ticks: 200 }],
    [180, { particleCount: 55, angle: 60, spread: 60, origin: { x: 0.02, y: 0.82 }, ticks: 180 }],
    [300, { particleCount: 55, angle: 120, spread: 60, origin: { x: 0.98, y: 0.82 }, ticks: 180 }],
  ]);
}

/**
 * 🍚 미니룸 전용 축하 — 쌀알·반짝이·꽃가루 팡! (canvas-confetti · ISC 라이선스 · 추가 비용 ₩0)
 *  · 시트(모달) 위로 보이도록 잠깐 캔버스 층을 올린다.
 */
let miniroomShapes = null;
function miniroomShapesList() {
  if (miniroomShapes) return miniroomShapes;
  try {
    const rice = typeof confetti.shapeFromText === "function" ? confetti.shapeFromText({ text: "🍚", scalar: 2 }) : null;
    miniroomShapes = rice ? [rice, "circle", "square", "star"] : ["circle", "square", "star"];
  } catch {
    miniroomShapes = ["circle", "square", "star"];
  }
  return miniroomShapes;
}

function boostLayer(ms = 2600) {
  try {
    ensureCannon();
    const el = document.getElementById("kcf-confetti-canvas");
    if (!el) return;
    el.style.zIndex = "2147483300";
    window.setTimeout(() => {
      try {
        el.style.zIndex = String(Z_INDEX);
      } catch {
        /* noop */
      }
    }, ms);
  } catch {
    /* noop */
  }
}

/** ⚡ 오늘의 1문제 정답 — 쌀알 + 반짝이 팡! */
export function celebrateMiniroomQuiz() {
  boostLayer();
  return sequence([
    [0, { particleCount: 55, spread: 70, startVelocity: 36, origin: { x: 0.5, y: 0.58 }, ticks: 160, colors: ["#fbbf24", "#fde68a", "#34d399", "#60a5fa", "#f472b6"], shapes: miniroomShapesList() }],
    [140, { particleCount: 30, spread: 55, startVelocity: 30, origin: { x: 0.28, y: 0.66 }, ticks: 140, colors: ["#fbbf24", "#f9a8d4", "#a7f3d0"], shapes: miniroomShapesList() }],
    [240, { particleCount: 30, spread: 55, startVelocity: 30, origin: { x: 0.72, y: 0.66 }, ticks: 140, colors: ["#fde68a", "#93c5fd", "#fbcfe8"], shapes: miniroomShapesList() }],
  ]);
}

/** 🛍️ 소품 구매 — 쌀알이 톡톡 튀는 작은 축하. */
export function celebrateMiniroomBuy() {
  boostLayer(1800);
  return sequence([
    [0, { particleCount: 36, spread: 62, startVelocity: 32, origin: { x: 0.5, y: 0.62 }, ticks: 130, colors: ["#fbbf24", "#fde68a", "#f59e0b"], shapes: miniroomShapesList() }],
  ]);
}

/** 👏 응원 박수 — 분홍 꽃가루 짝짝!. */
export function celebrateMiniroomCheer() {
  boostLayer(1800);
  return sequence([
    [0, { particleCount: 34, spread: 80, startVelocity: 30, origin: { x: 0.5, y: 0.55 }, ticks: 130, colors: ["#fb7185", "#fbcfe8", "#fde68a", "#f9a8d4"], shapes: ["circle", "star"] }],
    [150, { particleCount: 22, angle: 60, spread: 50, origin: { x: 0, y: 0.66 }, ticks: 110, colors: ["#fb7185", "#fbcfe8"], shapes: ["circle", "star"] }],
    [220, { particleCount: 22, angle: 120, spread: 50, origin: { x: 1, y: 0.66 }, ticks: 110, colors: ["#fb7185", "#fde68a"], shapes: ["circle", "star"] }],
  ]);
}

/** 🎉 레벨 업 — 양쪽에서 쌀알·꽃가루가 크게 팡팡! */
export function celebrateMiniroomLevelUp() {
  boostLayer(3200);
  return sequence([
    [0, { particleCount: 80, spread: 78, startVelocity: 42, origin: { x: 0.5, y: 0.66 }, ticks: 190, colors: ["#fbbf24", "#fde68a", "#34d399", "#60a5fa"], shapes: miniroomShapesList() }],
    [140, { particleCount: 50, angle: 62, spread: 60, origin: { x: 0, y: 0.72 }, ticks: 170, colors: ["#fbbf24", "#f472b6", "#34d399"], shapes: miniroomShapesList() }],
    [220, { particleCount: 50, angle: 118, spread: 60, origin: { x: 1, y: 0.72 }, ticks: 170, colors: ["#fbbf24", "#60a5fa", "#a7f3d0"], shapes: miniroomShapesList() }],
    [420, { particleCount: 70, spread: 100, startVelocity: 36, origin: { x: 0.5, y: 0.44 }, ticks: 220, colors: ["#fde68a", "#fbcfe8", "#93c5fd"], shapes: miniroomShapesList() }],
  ]);
}

/** 테스트·검수용: 폭죽 캔버스가 실제로 붙었는지 확인한다. */
export function hasConfettiCanvas() {
  try {
    return typeof document !== "undefined" && Boolean(document.getElementById("kcf-confetti-canvas"));
  } catch {
    return false;
  }
}
