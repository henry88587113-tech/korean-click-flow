// 👆 미니 서울 v2.3.1 — 바닥 터치 이동(Tap-to-Walk) 순수 로직 (2027-01-02)
//
// · 성헌님 실폰 요청: "바닥에 터치를 하면 터치한곳까지 움직이게 해줘 하지만 움직이지 않어"
//   → v2.3.0까지는 바닥을 톡 치면 직선(stepToward)으로만 걸어서, 집·분수대 같은 충돌 블록에 닿으면 그 자리에서 멈췄다.
//   → v2.3.1부터는 말로 이동(v2.1.0)과 같은 BFS 경로찾기(findTownPath)로 건물을 피해 꺾어서 목표까지 걷는다.
//
// · 100% 무료 · 서버 호출 0 · 유료 API 0 · localStorage 변경 0 (쌀알 보상 없음 — 말로 이동 보너스와 분리)
// · 브라우저 전역은 쓰지 않는다 — Node 회귀 테스트에서 그대로 import 한다.
//
//  1) townTapCandidates(raw, opts) — 톡 친 곳이 걸을 수 없으면(물·잔디·벽) 반경 TAP_SNAP_RADIUS 안에서
//     가장 가까운 '설 수 있는 칸'을 거리 순으로 찾는다(화면 비율 보정 · 가로 0.75).
//  2) snapTownTapTarget(raw, opts) — 그중 가장 가까운 한 곳(없으면 null).
//  3) planTownTapWalk(from, raw, opts) — 지금 서 있는 자리에서 목표까지 BFS 경로(꺾은선)를 만든다.
//     · 목표가 막힌 곳이면 가장 가까운 걸을 수 있는 칸으로 스냅(순간이동 0 · 건물 통과 0).
//     · 스냅한 칸이 건물 뒤 주머니처럼 갈 수 없는 곳이면 그다음 가까운 칸을 차례로 시도한다.
//     · 반경 안에 갈 수 있는 칸이 하나도 없으면 null → 화면에서 "거기에는 못 가요" 안내를 띄운다(조용히 무시하지 않는다).

import { TOWN_BOUNDS } from '../data/townData.js';
import { TOWN_ASPECT, TOWN_CHAR_MARGIN, clampTownPos, pointBlocked } from './town.js';
import { findTownPath } from './townVoiceNav.js';

export const TAP_SNAP_RADIUS = 7; // 지도 세로 % — 막힌 곳을 톡 쳤을 때 가장 가까운 걸을 수 있는 자리를 찾는 반경(짧은 반경)
export const TAP_SNAP_STEP = 0.5; // 후보 격자 간격(지도 %)
export const TAP_PATH_MAX_TRIES = 48; // BFS 시도 상한(가까운 후보부터)
export const TAP_ARRIVE_EPS = 0.2; // 이만큼 안에 들어오면 도착

const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;

// 발끝 좌표 (x, y) 가 이 구역에서 '설 수 있는 자리'인가 (지도 안 + 충돌 블록 밖)
export function townTapFree(x, y, opts = {}) {
  const bounds = opts.bounds || TOWN_BOUNDS;
  const blocks = opts.blocks || [];
  const margin = opts.margin == null ? TOWN_CHAR_MARGIN : Number(opts.margin) || 0;
  const px = Number(x);
  const py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  if (px < bounds.minX || px > bounds.maxX || py < bounds.minY || py > bounds.maxY) return false;
  return !pointBlocked(px, py, blocks, margin);
}

// 톡 친 곳 → 설 수 있는 후보들(가까운 순). 첫 후보가 톡 친 자리 그대로면 snapped:false
export function townTapCandidates(raw, opts = {}) {
  const bounds = opts.bounds || TOWN_BOUNDS;
  const maxR = opts.maxRadius == null ? TAP_SNAP_RADIUS : Math.max(0, Number(opts.maxRadius) || 0);
  const step = Math.max(0.25, Number(opts.step) || TAP_SNAP_STEP);
  const p = clampTownPos(Number(raw && raw.x), Number(raw && raw.y), bounds);
  const out = [];
  const span = Math.floor(maxR / step);
  for (let iy = -span; iy <= span; iy += 1) {
    for (let ix = -span; ix <= span; ix += 1) {
      const cx = r1(p.x + ix * step);
      const cy = r1(p.y + iy * step);
      const dist = Math.hypot((cx - p.x) * TOWN_ASPECT, cy - p.y);
      if (dist > maxR + 1e-9) continue;
      if (!townTapFree(cx, cy, opts)) continue;
      out.push({ x: cx, y: cy, dist: r2(dist), snapped: dist > 1e-9 });
    }
  }
  out.sort((a, b) => a.dist - b.dist || a.y - b.y || a.x - b.x);
  return out;
}

// 톡 친 곳(또는 가장 가까운 설 수 있는 자리) 한 곳 — 반경 안에 없으면 null
export function snapTownTapTarget(raw, opts = {}) {
  const list = townTapCandidates(raw, opts);
  if (!list.length) return null;
  return { x: list[0].x, y: list[0].y, dist: list[0].dist, snapped: list[0].snapped };
}

// 지금 자리(from) → 톡 친 곳(raw) 까지 걸어갈 BFS 경로
//   반환: { path: [{x,y}...], target: {x,y}, snapped, tries } | null
export function planTownTapWalk(from, raw, opts = {}) {
  const bounds = opts.bounds || TOWN_BOUNDS;
  const blocks = opts.blocks || [];
  const margin = opts.margin == null ? TOWN_CHAR_MARGIN : Number(opts.margin) || 0;
  const maxTries = opts.maxTries == null ? TAP_PATH_MAX_TRIES : Number(opts.maxTries) || 0;
  const fx = Number(from && from.x);
  const fy = Number(from && from.y);
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  const start = clampTownPos(fx, fy, bounds);
  const cands = townTapCandidates(raw, opts);
  let tries = 0;
  for (const c of cands) {
    if (tries >= maxTries) break;
    tries += 1;
    const path = findTownPath(start, { x: c.x, y: c.y }, { blocks, bounds, margin });
    if (Array.isArray(path) && path.length) {
      return { path, target: { x: c.x, y: c.y }, snapped: c.snapped, tries };
    }
  }
  return null;
}

// 바닥 터치 목표를 향해 이번 프레임에 걷는 한 걸음 — 도착 여부까지 알려 준다
//   · 말로 이동(voicePathRef)과 같은 규칙: 경유지를 하나씩 stepToward 로 밟고, 마지막 칸이면 도착
export function advanceTownTapPath(path, pos, step) {
  const list = Array.isArray(path) ? path : [];
  if (!list.length) return { path: null, x: pos.x, y: pos.y, arrived: true, done: true };
  const wp = list[0];
  const r = stepTowardPure(pos, wp, step);
  if (!r.arrived) return { path: list, x: r.x, y: r.y, arrived: false, done: false };
  const rest = list.slice(1);
  if (!rest.length) return { path: null, x: r.x, y: r.y, arrived: true, done: true };
  return { path: rest, x: r.x, y: r.y, arrived: true, done: false };
}

function stepTowardPure(from, to, step) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const s = Math.max(0, Number(step) || 0);
  if (dist <= Math.max(0.15, s)) return { x: to.x, y: to.y, arrived: true };
  const k = s / dist;
  return { x: Math.round((from.x + dx * k) * 10) / 10, y: Math.round((from.y + dy * k) * 10) / 10, arrived: false };
}
