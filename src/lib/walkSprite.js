// 🚶 걷기 스프라이트 공통 로직 (v1.1.98 · 순수 함수 + DOM 한 줄 반영)
//
// · public/miniroom/sprite-hanbok.png · sprite-hoodie.png — 5열(0=idle, 1~4=걷기 4프레임) × 4행(앞·뒤·왼·오른)
// · 스크립트(scripts/gen_walk_sprites.py)로 그린 정적 PNG · 외부 호출 0 · 추가 비용 ₩0
// · 브라우저 전역은 함수 안에서만 쓰고, 판정 함수는 Node 테스트에서 그대로 import 한다.

export const SPRITE_COLS = 5; // 0 = 서 있기, 1~4 = 걷기 4프레임(다리·팔 교대)
export const SPRITE_ROWS = 4; // 0 down(앞) · 1 up(뒤) · 2 left(왼쪽) · 3 right(오른쪽)
export const SPRITE_ASPECT = 46 / 32; // 스프라이트 높이 / 너비 (논리 픽셀 32×46)
export const WALK_FRAME_MS = 105; // 프레임 하나 = 105ms → 한 걸음 주기 4프레임 ≈ 0.42초 (자연스러운 걸음 박자)

export const SPRITE_DIRS = ["down", "up", "left", "right"];
export const DIR_ROW = { down: 0, up: 1, left: 2, right: 3 };

// 이동 벡터로 4방향 중 하나를 고른다 — 좌우가 살짝 더 우선(가로 걷는 느낌), 멈추면 마지막 방향 유지
export function dirFromVector(vx, vy, prev = "down") {
  const x = Number(vx) || 0;
  const y = Number(vy) || 0;
  if (Math.hypot(x, y) < 0.01) return SPRITE_DIRS.includes(prev) ? prev : "down";
  if (Math.abs(x) >= Math.abs(y) * 0.9) return x < 0 ? "left" : "right";
  return y < 0 ? "up" : "down";
}

// 걷기 시작한 뒤 흐른 시간(ms) → 걷기 프레임 1~4 (0.54초마다 한 바퀴, 다리가 실제로 번갈아 디딘다)
export function walkColAt(elapsedMs) {
  const t = Math.max(0, Number(elapsedMs) || 0);
  return 1 + (Math.floor(t / WALK_FRAME_MS) % 4);
}

// (행, 열) → 스프라이트 시트 background-position %
export function spriteBgPos(row, col) {
  const r = Math.max(0, Math.min(SPRITE_ROWS - 1, Math.round(Number(row) || 0)));
  const c = Math.max(0, Math.min(SPRITE_COLS - 1, Math.round(Number(col) || 0)));
  return { x: `${(c / (SPRITE_COLS - 1)) * 100}%`, y: `${(r / (SPRITE_ROWS - 1)) * 100}%` };
}

// 걷기 프레임별 접지 그림자 가로 배율 — 발이 활짝 벌어진 순간(1·3)은 넓게, 다리가 모이는 순간(2·4)은 살짝 좁게
export function shadowScaleFor(col) {
  if (col === 1 || col === 3) return 1.06;
  if (col === 2 || col === 4) return 0.86;
  return 1;
}

// 스프라이트 DOM에 프레임을 바로 반영(리렌더 없이 rAF 안에서 호출)
export function applySpriteFrame(el, dir, col) {
  if (!el) return;
  const d = SPRITE_DIRS.includes(dir) ? dir : "down";
  const c = Math.max(0, Math.min(SPRITE_COLS - 1, Math.round(Number(col) || 0)));
  const row = DIR_ROW[d];
  const p = spriteBgPos(row, c);
  el.style.backgroundPosition = `${p.x} ${p.y}`;
  el.dataset.spriteDir = d;
  el.dataset.spriteRow = String(row);
  el.dataset.spriteCol = String(c);
  el.dataset.spriteFrame = `${row}-${c}`;
}

// 접지 그림자 DOM에 가로 배율 반영
export function applyShadowScale(el, col) {
  if (!el) return;
  el.style.transform = `translateX(-50%) scaleX(${shadowScaleFor(col)})`;
  el.dataset.shadowScale = String(shadowScaleFor(col));
}
