// 🐶 따라다니는 강아지 — 순수 로직 (v1.3.0 · 2027-01-02)
//
// · 주인 캐릭터가 지나간 발자국(위치·방향·시각)을 길게 쌓아 두고, 약 0.35초 전 시점의 발자국을 보간해
//   강아지가 그 자리를 쫄랑쫄랑 따라오게 한다. (#/town · #/miniroom 공용)
// · 브라우저 전역은 쓰지 않는다 — Node 테스트에서 그대로 import 한다.
// · 추가 비용 ₩0 · 서버 호출 0 (기존 localStorage kcf_miniroom_v1 상태만 사용)

import { MINIROOM_PET_FOLLOW_DELAY_MS } from '../data/miniroomData.js';

export const PET_FOLLOW_DELAY_MS = MINIROOM_PET_FOLLOW_DELAY_MS; // 350ms
export const PET_TRAIL_KEEP_MS = 2000; // 발자국 기억 시간(ms)
export const PET_TRAIL_MAX = 160; // 최대 발자국 수
export const PET_FRAME_SCALE = 0.92; // 🐶 v2.0.0 강아지 살짝 확대 — 주인 프레임 너비 × 0.92 (주인 아바타 확대(약 1.4배)에 맞춰 비율도 자연스럽게)
export const PET_STEP_EPS = 0.04; // 이보다 적게 움직였으면 새 발자국을 찍지 않는다
// 이보다 멀리 한 번에 건너뛰면 순간이동으로 보고 발자국을 새로 시작 (문 밖 스폰·복귀 등)
export const PET_MAX_JUMP = 25;
// 주인이 멈추면 강아지는 주인 옆(살짝 옆·앞쪽)에 앉는다 — 주인과 정확히 겹쳐 안 보이지 않도록(무대 %)
export const PET_SETTLE_OFFSET = 5.5;

function behindVector(dir) {
  switch (dir) {
    case 'left': return { x: 1, y: 0.2 };
    case 'right': return { x: -1, y: 0.2 };
    case 'up': return { x: 1, y: 0 };
    default: return { x: -1, y: 0.2 };
  }
}

const round1 = (n) => Math.round(n * 10) / 10;

// 발자국 하나 — { x, y, dir, t }
export function seedTrail(x, y, dir = 'down', now = 0) {  const px = Number.isFinite(Number(x)) ? Number(x) : 50;
  const py = Number.isFinite(Number(y)) ? Number(y) : 50;
  const t = Number.isFinite(Number(now)) ? Number(now) : 0;
  return [{ x: px, y: py, dir: dir || 'down', t }];
}

// 발자국 추가 — 거의 같은 자리면 새로 찍지 않고, 오래된 것(keepMs 이전)은 버린다. 원본 배열은 건드리지 않는다.
//   · 순간이동(문 밖으로 나오기·스폰 등으로 maxJump 보다 멀리 건너뛰면)은 발자국을 새로 시작해 강아지가 벽을 뚫고 날아가지 않게 한다.
export function pushTrail(trail, x, y, dir, now, opts = {}) {
  const px = Number(x);
  const py = Number(y);
  const t = Number(now);
  if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(t)) return Array.isArray(trail) ? trail : [];
  const keepMs = Number.isFinite(Number(opts.keepMs)) ? Number(opts.keepMs) : PET_TRAIL_KEEP_MS;
  const max = Number.isFinite(Number(opts.max)) ? Number(opts.max) : PET_TRAIL_MAX;
  const maxJump = Number.isFinite(Number(opts.maxJump)) ? Number(opts.maxJump) : PET_MAX_JUMP;
  const list = Array.isArray(trail) ? trail : [];
  const last = list[list.length - 1];
  if (last && Math.hypot(px - last.x, py - last.y) > maxJump) {
    return seedTrail(px, py, dir || last.dir || 'down', t);
  }
  if (last && Math.hypot(px - last.x, py - last.y) < PET_STEP_EPS && (dir || last.dir) === last.dir) {
    return list;
  }
  const next = [...list, { x: px, y: py, dir: dir || (last && last.dir) || 'down', t }];
  // keepMs 보다 오래된 점은 지우되, 보간에 필요한 마지막 1개(가장 최근의 오래된 점)는 남긴다
  while (next.length > 2 && t - next[1].t > keepMs) next.shift();
  while (next.length > max) next.shift();
  return next;
}

// 지금(now)보다 delay(약 0.35초) 이전의 주인 발자국 위치를 선형 보간으로 돌려준다.
//   반환: { x, y, dir, moving, idx }
//   · moving = 아직 주인이 최근(delay 이후)에도 움직이고 있어 강아지가 따라 걷는 중
//   · 주인이 멈춰 있으면(moving false) 주인 뒤쪽으로 PET_SETTLE_OFFSET 만큼 떨어진 자리에 앉는다(캐릭터와 겹쳐 안 보이는 것 방지)
export function sampleTrail(trail, now, delay = PET_FOLLOW_DELAY_MS, opts = {}) {
  const list = Array.isArray(trail) ? trail.filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) && Number.isFinite(Number(p.t))) : [];
  if (!list.length) return null;
  const t = Number.isFinite(Number(now)) ? Number(now) : 0;
  const d = Number.isFinite(Number(delay)) ? Math.max(0, Number(delay)) : PET_FOLLOW_DELAY_MS;
  const settle = Number.isFinite(Number(opts.settle)) ? Number(opts.settle) : PET_SETTLE_OFFSET;
  const target = t - d;
  const first = list[0];
  const last = list[list.length - 1];
  const rest = (p, idx) => {
    const v = behindVector(p.dir || 'down');
    return { x: Math.round((p.x + v.x * settle) * 100) / 100, y: Math.round((p.y + v.y * settle) * 100) / 100, dir: p.dir || 'down', moving: false, idx };
  };
  if (target <= first.t) return rest(first, 0);
  if (target >= last.t) return rest(last, list.length - 1);
  for (let i = 1; i < list.length; i += 1) {
    const a = list[i - 1];
    const b = list[i];
    if (target <= b.t) {
      const span = b.t - a.t;
      const k = span > 0 ? Math.max(0, Math.min(1, (target - a.t) / span)) : 1;
      const x = a.x + (b.x - a.x) * k;
      const y = a.y + (b.y - a.y) * k;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dir = Math.hypot(dx, dy) > 0.001 ? b.dir : (b.dir || a.dir || 'down');
      return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, dir: dir || 'down', moving: true, idx: i };
    }
  }
  return { x: last.x, y: last.y, dir: last.dir || 'down', moving: false, idx: list.length - 1 };
}

// 강아지 프레임 너비(% of 무대 가로) — 주인 프레임 너비에 비례 (원근 스케일도 같은 비율로 따라간다)
export function petWidthPct(ownerWidthPct) {
  const w = Number(ownerWidthPct);
  if (!Number.isFinite(w) || w <= 0) return 0;
  return Math.round(w * PET_FRAME_SCALE * 100) / 100;
}

export default { PET_FOLLOW_DELAY_MS, PET_TRAIL_KEEP_MS, PET_TRAIL_MAX, PET_FRAME_SCALE, PET_SETTLE_OFFSET, seedTrail, pushTrail, sampleTrail, petWidthPct };
