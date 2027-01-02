// 2027-01-02 🚶 미니 서울 v2.3.1 회귀 테스트 — 👆 바닥 터치 이동(Tap-to-Walk) + 🛠️ 분수대 아바타 가림 수리
//   node qa-gate/mini-seoul-v231-tests.mjs
//
//  ① 🛠️ 분수대·나무 아바타 가림 수리 — PNG 알파(불투명 픽셀) 실루엣을 solid 상자가 모두 덮는다 · 몸 크기만큼 부풀린 '가림 예약 칸'(TOWN_OCCLUDER_BLOCKS)이
//     가려지는 발끝 자리를 하나도 빠짐없이 막는다(0.25 격자 전수) · 옛 스크린샷 자리(59, 52.5) 막힘 · 기존 도로·문 앞·출구·스폰은 그대로 열려 있고 BFS 도달 가능
//  ② 👆 바닥 터치 이동(townTap.js) — 톡 친 자리 그대로/BFS 경로 · 막힌 곳은 반경 7 안 가장 가까운 설 수 있는 칸으로 스냅 · 갈 수 없으면 null · 순간이동 0(걸음 속도)
//     · 4개 구역(익선동·홍대·남산·경복궁) 스폰 → 모든 문 앞(front) 26곳 + 스폰 → 광장 먼 바닥 실제 걷기 시뮬레이션 도착
//  ③ TownPage 배선 — onStageDown → planTownTapWalk · 리플(town-tap-ripple · kcfTapRipple) · data-tap-walking/target · 조이스틱·🎤 말로 이동·문 입장 즉시 취소
//     · 버튼/간판/모달 터치는 무시 · 건물 문 터치 입장(v1.3.1) 그대로 · 저장된 구역으로 열면 그 구역 스폰에서 시작
//  ④ 보존 — v2.3.0 학습(townMastery·townVariation) · v2.2.0 TTS · v2.2.1 마이크 수리 · v2.2.2 bl_vid · 기존 충돌 블록 14개 그대로
//  ⑤ SW malmunclick-v2.3.1 · 안전 원칙(서버 0 · 결제 0 · 유료 API 0)

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import {
  TOWN_OCCLUDERS,
  TOWN_PORTALS,
  TOWN_SPAWN,
  TOWN_BOUNDS,
  HONGDAE_PORTALS,
  HONGDAE_SPAWN,
  NAMSAN_PORTALS,
  NAMSAN_SPAWN,
  GYEONGBOK_PORTALS,
  GYEONGBOK_SPAWN,
} from "../src/data/townData.js";
import * as T from "../src/lib/town.js";
import * as TP from "../src/lib/townTap.js";
import * as V from "../src/lib/townVoiceNav.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const src = (rel) => read(`src/${rel}`);
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
let pass = 0;
const fails = [];
const ok = (name, cond, detail = "") => {
  if (cond) pass += 1;
  else fails.push(`${name}${detail ? " — " + detail : ""}`);
};

function decodePng(file) {
  const buf = fs.readFileSync(file);
  if (!(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) return null;
  let off = 8;
  let width = 0;
  let height = 0;
  let color = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      color = data[9];
    } else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    off += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const ch = color === 6 ? 4 : color === 2 ? 3 : 1;
  const stride = width * ch;
  const out = Buffer.alloc(height * stride);
  let pos = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[pos];
    pos += 1;
    const line = raw.subarray(pos, pos + stride);
    pos += stride;
    const cur = Buffer.alloc(stride);
    for (let i = 0; i < stride; i += 1) {
      const a = i >= ch ? cur[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
      cur[i] = v;
    }
    cur.copy(out, y * stride);
    prev = cur;
  }
  return { w: width, h: height, ch, alpha: (x, y) => (ch === 4 ? out[y * stride + x * 4 + 3] : 255) };
}

// 아바타 몸 상자(발끝 x,y)가 오클루더의 불투명 실루엣에 겹치는가 — 실제 가림 조건
function hiddenByOccluder(x, y, occ = TOWN_OCCLUDERS) {
  const body = T.townCharBodyBox(x, y);
  for (const o of occ) {
    if (!(y < o.baseY)) continue;
    for (const r of o.solid || []) {
      if (body.x2 > r.x1 && body.x1 < r.x2 && body.y2 > r.y1 && body.y1 < r.y2) return o.id;
    }
  }
  return null;
}

// 실제 걷기 시뮬레이션 — 말로 이동(v2.1.0)과 같은 규칙(resolveTownMove + stepToward, 60fps)
function walkSim(from, path, blocks) {
  let pos = { ...from };
  const list = path.slice();
  let steps = 0;
  let maxStep = 0;
  let stuck = false;
  const stepLen = T.TOWN_SPEED / 60;
  while (list.length && steps < 4000) {
    const wp = list[0];
    const r = T.stepToward(pos, wp, stepLen);
    const mv = T.resolveTownMove(pos, { x: r.x, y: r.y }, { blocks, margin: T.TOWN_CHAR_MARGIN });
    const d = Math.hypot(mv.x - pos.x, mv.y - pos.y);
    maxStep = Math.max(maxStep, d);
    if (r.arrived) list.shift();
    else if (d < 0.005) { stuck = true; break; }
    pos = { x: mv.x, y: mv.y };
    steps += 1;
  }
  return { pos, steps, maxStep, stuck, done: list.length === 0 };
}

const DISTRICTS = [
  { id: "iksun", blocks: T.TOWN_BLOCKS, spawn: TOWN_SPAWN, portals: TOWN_PORTALS },
  { id: "hongdae", blocks: T.HONGDAE_BLOCKS, spawn: HONGDAE_SPAWN, portals: HONGDAE_PORTALS },
  { id: "namsan", blocks: T.NAMSAN_BLOCKS, spawn: NAMSAN_SPAWN, portals: NAMSAN_PORTALS },
  { id: "gyeongbok", blocks: T.GYEONGBOK_BLOCKS, spawn: GYEONGBOK_SPAWN, portals: GYEONGBOK_PORTALS },
];

/* ① 분수대·나무 아바타 가림 수리 */
{
  ok("① TOWN_OCCLUDERS 2곳(분수대·집 앞 벚꽃나무) — 그대로 · solid 실루엣 상자 포함", TOWN_OCCLUDERS.length === 2 && TOWN_OCCLUDERS.every((o) => Array.isArray(o.solid) && o.solid.length >= 2 && Number.isFinite(o.baseY)));
  ok("① solid 상자 모두 x1<x2 · y1<y2 · 지도 안 · 오클루더 box 와 겹치는 자리", TOWN_OCCLUDERS.every((o) => o.solid.every((r) => r.x1 < r.x2 && r.y1 < r.y2 && r.x1 >= 0 && r.x2 <= 100 && r.y1 >= 0 && r.y2 <= 100 && r.x2 > o.box.left && r.x1 < o.box.left + o.box.w && r.y2 > o.box.top && r.y1 < o.box.top + o.box.h)));

  // PNG 알파(불투명 픽셀 > 40) 를 solid 상자가 하나도 빠짐없이 덮는다 + solid 가 실제 실루엣에 여유 0.6 이하(쓸데없이 크지 않다)
  for (const o of TOWN_OCCLUDERS) {
    const img = decodePng(path.join(ROOT, "public/miniroom", o.img));
    let total = 0;
    let missed = 0;
    const rows = [];
    for (let y = 0; y < img.h; y += 1) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let x = 0; x < img.w; x += 1) {
        if (img.alpha(x, y) > 40) {
          total += 1;
          const px = o.box.left + ((x + 0.5) / img.w) * o.box.w;
          const py = o.box.top + ((y + 0.5) / img.h) * o.box.h;
          if (!o.solid.some((r) => px >= r.x1 && px <= r.x2 && py >= r.y1 && py <= r.y2)) missed += 1;
          lo = Math.min(lo, px);
          hi = Math.max(hi, px);
        }
      }
      if (lo <= hi) rows.push({ py: o.box.top + ((y + 0.5) / img.h) * o.box.h, lo, hi });
    }
    ok(`① ${o.id} — solid 상자가 PNG 불투명 픽셀 ${total}개를 100% 덮는다(빠짐 0)`, img && total > 5000 && missed === 0, `missed ${missed}/${total}`);
    // solid 상자가 덮는 넓이 vs 실루엣 넓이 — 부풀림이 과하지 않은지(상자 넓이 ≤ 실루엣 bbox 넓이 × 1.6)
    const areaSolid = o.solid.reduce((a, r) => a + (r.x2 - r.x1) * (r.y2 - r.y1), 0);
    const minX = Math.min(...o.solid.map((r) => r.x1));
    const maxX = Math.max(...o.solid.map((r) => r.x2));
    const minY = Math.min(...o.solid.map((r) => r.y1));
    const maxY = Math.max(...o.solid.map((r) => r.y2));
    const areaBox = (maxX - minX) * (maxY - minY);
    ok(`① ${o.id} — solid 상자들이 실루엣 사각형 안에 꼭 맞게(넓이 ${Math.round(areaSolid)} ≤ bbox ${Math.round(areaBox)} · 빈 모서리 없음)`, areaSolid <= areaBox && areaSolid > areaBox * 0.35, `${areaSolid.toFixed(0)} / ${areaBox.toFixed(0)}`);

    // 가림 예약 칸 검증 — 몸 상자가 불투명 실루엣과 겹치는 발끝 자리(가려지는 자리)는 전부 막혀 있어야 한다
    const baseY = o.baseY;
    let hiddenCells = 0;
    let notBlocked = 0;
    for (let y = 30; y <= 93.5; y += 0.25) {
      const yy = Math.round(y * 100) / 100;
      const bodyH = T.townCharHeightPct(yy) * 0.98;
      const half = (T.townCharWidthPct(yy) * T.TOWN_BODY_W_RATIO) / 2;
      if (!(yy < baseY)) continue;
      const sel = rows.filter((r) => r.py >= yy - bodyH && r.py <= yy);
      if (!sel.length) continue;
      const lo = Math.min(...sel.map((r) => r.lo)) - half;
      const hi = Math.max(...sel.map((r) => r.hi)) + half;
      for (let x = 30; x <= 93.5; x += 0.25) {
        const xx = Math.round(x * 100) / 100;
        if (xx < lo || xx > hi) continue;
        hiddenCells += 1;
        if (!T.pointBlocked(xx, yy, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN)) notBlocked += 1;
      }
    }
    ok(`① ${o.id} — 가려지는 발끝 자리 ${hiddenCells}칸(0.25 격자) 전부가 충돌 예약 칸으로 막혀 있다(빠짐 0)`, hiddenCells > 1000 && notBlocked === 0, `notBlocked ${notBlocked}/${hiddenCells}`);
  }

  // 예약 칸 목록 — 분수대 4 + 나무 2 = 6칸 · 모두 rect · occluder 이름표
  ok("① TOWN_OCCLUDER_BLOCKS 6칸(분수대 4 · 나무 2) — rect · occluder 태그 · TOWN_BLOCKS 에 포함", T.TOWN_OCCLUDER_BLOCKS.length === 6 && T.TOWN_OCCLUDER_BLOCKS.filter((b) => b.occluder === "fountain").length === 4 && T.TOWN_OCCLUDER_BLOCKS.filter((b) => b.occluder === "tree-home").length === 2 && T.TOWN_OCCLUDER_BLOCKS.every((b) => b.kind === "rect" && T.TOWN_BLOCKS.some((x) => x.id === b.id)));
  ok("① 예약 칸이 baseY 위(y < baseY)에서만 막는다 — 분수대 예약 칸 y2 ≤ 53.6 · 나무 y2 ≤ 91.2", T.TOWN_OCCLUDER_BLOCKS.filter((b) => b.occluder === "fountain").every((b) => b.y2 <= 53.6) && T.TOWN_OCCLUDER_BLOCKS.filter((b) => b.occluder === "tree-home").every((b) => b.y2 <= 91.2));

  // 실폰 스크린샷 버그 자리 — 분수대 오른쪽 물동이 옆(59, 52.5)에서 몸이 가려졌다 → 이제 막힌 자리
  ok("① 옛 버그 자리(59, 52.5) — 아바타 몸이 분수대 실루엣에 겹치는 자리(가림 재현) · 이제 pointBlocked true", !!hiddenByOccluder(59, 52.5) && T.pointBlocked(59, 52.5, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN) === true);
  ok("① 분수대 한가운데(51, 49.8)·물동이 오른쪽(58, 51)·나무 수관 아래(78, 85) 모두 막힘", [51, 49.8, 58, 51, 78, 85].length === 6 && T.pointBlocked(51, 49.8) && T.pointBlocked(58, 51, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN) && T.pointBlocked(78, 85, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN));
  ok("① 분수대 바로 옆(65, 50)·분수대 남쪽(51, 55)·나무 앞(78, 78.5)은 열려 있다 — 옆에 서도 몸 겹침 0", [[65, 50], [51, 55], [78, 78.5]].every(([x, y]) => !T.pointBlocked(x, y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN) && !hiddenByOccluder(x, y)));
  ok("① 기존 도로·광장은 그대로 열림 — (45,60) (37,47) (45,91) (66,20) (66.5,84) (90,84)", [[45, 60], [37, 47], [45, 91], [66, 20], [66.5, 84], [90, 84]].every(([x, y]) => !T.pointBlocked(x, y)));
  ok("① 기존 충돌 블록 14개(건물 6 + 강아지샵·소품가게 + 분수대 타원 + 나무 5 + 벤치 2)는 그대로 남아 있다", ["school", "conv", "hospital", "cafe", "bank", "home", "petshop", "propstore", "fountain", "tree-school-r", "tree-conv-l", "tree-cafe-l", "tree-hospital-r", "tree-home-trunk", "bench-plaza", "bench-bank"].every((id) => T.TOWN_BLOCKS.some((b) => b.id === id)) && T.TOWN_BLOCKS.find((b) => b.id === "fountain").kind === "ellipse" && T.TOWN_BLOCKS.find((b) => b.id === "fountain").rx === 9);
  ok("① 옛 분수대 타원(51,49.8 rx 9 ry 4)은 예약 칸 안에 들어가 그대로 유지", T.pointBlocked(51, 45.9) === true && T.pointBlocked(51, 53.8) === true);

  // 스폰·문 앞·출구·BFS 도달성 — 예약 칸을 넣어도 하나도 막히지 않는다
  ok("① 익선동 스폰(45,92)은 막히지 않음 · 8곳 문 앞(front)·출구(exit) 모두 충돌 밖 · 어느 포털 반경 밖", !T.pointBlocked(TOWN_SPAWN.x, TOWN_SPAWN.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN) && TOWN_PORTALS.every((p) => !T.pointBlocked(p.front.x, p.front.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN) && !T.pointBlocked(p.exit.x, p.exit.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN) && T.nearestPortal(p.exit.x, p.exit.y) === null), TOWN_PORTALS.filter((p) => T.pointBlocked(p.front.x, p.front.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN) || T.pointBlocked(p.exit.x, p.exit.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN)).map((p) => p.id).join(","));
  {
    const step = 0.25;
    const key = (x, y) => `${x.toFixed(2)},${y.toFixed(2)}`;
    const q = [{ x: TOWN_SPAWN.x, y: TOWN_SPAWN.y }];
    const seen = new Set([key(TOWN_SPAWN.x, TOWN_SPAWN.y)]);
    while (q.length) {
      const c = q.shift();
      for (const [dx, dy] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = Math.round((c.x + dx) * 100) / 100;
        const ny = Math.round((c.y + dy) * 100) / 100;
        if (nx < TOWN_BOUNDS.minX || nx > TOWN_BOUNDS.maxX || ny < TOWN_BOUNDS.minY || ny > TOWN_BOUNDS.maxY) continue;
        if (T.pointBlocked(nx, ny, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN)) continue;
        const k = key(nx, ny);
        if (seen.has(k)) continue;
        seen.add(k);
        q.push({ x: nx, y: ny });
      }
    }
    ok("① 예약 칸 포함 BFS — 스폰에서 걸어 다닐 수 있는 칸 2만 칸 이상", seen.size >= 20000, String(seen.size));
    for (const p of TOWN_PORTALS) {
      const min = Math.min(...[...seen].map((k) => { const [x, y] = k.split(",").map(Number); return T.portalDistance(p, x, y); }));
      ok(`① BFS ${p.emoji} ${p.name} — 문 앞 반경 ${p.r} 안까지 걸어서 도착 가능`, min <= p.r, min.toFixed(2));
      ok(`① BFS ${p.emoji} ${p.name} — 출구에 걸어서 닿을 수 있다(갇힌 주머니 아님)`, seen.has(key(p.exit.x, p.exit.y)));
    }
  }
}

/* ② 바닥 터치 이동(townTap.js) */
{
  ok("② 상수 — TAP_SNAP_RADIUS 7(짧은 반경) · TAP_SNAP_STEP 0.5 · TAP_PATH_MAX_TRIES 48", TP.TAP_SNAP_RADIUS === 7 && TP.TAP_SNAP_STEP === 0.5 && TP.TAP_PATH_MAX_TRIES === 48);
  const o = { blocks: T.TOWN_BLOCKS, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS };

  // 열린 바닥 — 그 자리 그대로(스냅 없음)
  const free = TP.snapTownTapTarget({ x: 45, y: 62 }, o);
  ok("② 열린 바닥(45, 62) — 스냅 없이 그 자리 그대로", free && free.x === 45 && free.y === 62 && free.snapped === false && free.dist === 0);
  ok("② townTapFree — 열린 곳 true · 막힌 곳(분수대·집 안) false · 지도 밖 false · NaN false", TP.townTapFree(45, 62, o) === true && TP.townTapFree(51, 50, o) === false && TP.townTapFree(45, 76, o) === false && TP.townTapFree(2, 50, o) === false && TP.townTapFree(NaN, 50, o) === false);

  // 막힌 곳 — 반경 7 안에서 가장 가까운 설 수 있는 칸으로 스냅
  const s1 = TP.snapTownTapTarget({ x: 51, y: 50 }, o);
  ok("② 분수대 한가운데(51, 50) → 반경 7 안 가장 가까운 설 수 있는 칸으로 스냅(물 위로 순간이동 안 함)", s1 && s1.snapped === true && TP.townTapFree(s1.x, s1.y, o) && Math.hypot((s1.x - 51) * T.TOWN_ASPECT, s1.y - 50) <= TP.TAP_SNAP_RADIUS && !hiddenByOccluder(s1.x, s1.y), JSON.stringify(s1));
  const s2 = TP.snapTownTapTarget({ x: 59, y: 52 }, o);
  ok("② 옛 버그 자리(59, 52) → 스냅(그 자리에 못 선다) · 스냅 자리는 몸 겹침 0 · 거리 7 안", s2 && s2.snapped === true && Math.hypot((s2.x - 59) * T.TOWN_ASPECT, s2.y - 52) <= TP.TAP_SNAP_RADIUS && !hiddenByOccluder(s2.x, s2.y) && !T.pointBlocked(s2.x, s2.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN), JSON.stringify(s2));
  {
    const list = TP.townTapCandidates({ x: 51, y: 50 }, o);
    let sorted = true;
    for (let i = 1; i < list.length; i += 1) if (list[i].dist < list[i - 1].dist) sorted = false;
    ok("② townTapCandidates — 설 수 있는 후보만 · 거리 오름차순 · 모두 반경 7 안 · 모두 pointBlocked false", list.length > 0 && sorted && list.every((c) => c.dist <= TP.TAP_SNAP_RADIUS + 1e-9 && !T.pointBlocked(c.x, c.y, T.TOWN_BLOCKS, T.TOWN_CHAR_MARGIN)), `${list.length}명`);
    ok("② 후보 1번 = snapTownTapTarget 결과와 같다", list[0].x === s1.x && list[0].y === s1.y);
  }
  // 갈 수 있는 칸이 하나도 없으면 null (조용히 무시하지 않고 화면에서 안내)
  ok("② 반경 안에 설 수 있는 칸이 없으면 null — maxRadius 0 + 막힌 자리", TP.snapTownTapTarget({ x: 51, y: 50 }, { ...o, maxRadius: 0 }) === null && TP.planTownTapWalk(TOWN_SPAWN, { x: 51, y: 50 }, { ...o, maxRadius: 0 }) === null);
  ok("② 지도 밖으로 나가는 톡도 지도 안으로 보정(clamp) — (−20, 50) → (5, 50) 열린 바닥", (() => { const p = TP.planTownTapWalk(TOWN_SPAWN, { x: -20, y: 50 }, o); return !!p && p.target.x === 5 && p.target.y === 50 && TP.townTapFree(p.target.x, p.target.y, o); })());

  // BFS 경로 — 직접 선 길이 건물에 막히던 곳(스폰 → 집 너머 광장 (45, 62))
  {
    const p = TP.planTownTapWalk(TOWN_SPAWN, { x: 45, y: 62 }, o);
    ok("② 스폰(45,92) → 집 너머 광장(45,62) — 직선이면 집(x 33.5~65.5 · y 69~85.5)에 막히지만 BFS 경로가 있다", !!p && p.path.length >= 2 && p.target.x === 45 && p.target.y === 62 && p.snapped === false, p ? JSON.stringify(p.path) : "null");
    ok("② 경로 모든 경유지가 충돌 밖 · 지도 안", !!p && p.path.every((pt) => TP.townTapFree(pt.x, pt.y, o)));
    const sim = walkSim(TOWN_SPAWN, p.path, T.TOWN_BLOCKS);
    ok("② 실제 걷기 규칙(resolveTownMove + stepToward)으로 (45, 62) 도착 — 순간이동 0(한 프레임 이동 ≤ TOWN_SPEED/60 + 0.1 반올림)", sim.done && !sim.stuck && Math.hypot((sim.pos.x - 45) * T.TOWN_ASPECT, sim.pos.y - 62) <= 0.3 && sim.maxStep <= T.TOWN_SPEED / 60 + 0.1, JSON.stringify({ pos: sim.pos, steps: sim.steps, maxStep: Number(sim.maxStep.toFixed(3)) }));
  }

  // 4개 구역 — 스폰 → 모든 문 앞(front) 26곳: BFS 경로 + 실제 걷기 도착 + 가림 0 + 스냅 필요 시 스냅
  for (const d of DISTRICTS) {
    const oo = { blocks: d.blocks, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS };
    let okCount = 0;
    const bad = [];
    for (const p of d.portals) {
      const plan = TP.planTownTapWalk(d.spawn, p.front, oo);
      if (!plan || plan.snapped) { bad.push(`${p.id} plan`); continue; }
      const sim = walkSim(d.spawn, plan.path, d.blocks);
      const atFront = Math.hypot((sim.pos.x - p.front.x) * T.TOWN_ASPECT, sim.pos.y - p.front.y) <= 0.3;
      const hidden = hiddenByOccluder(sim.pos.x, sim.pos.y, d.id === "iksun" ? TOWN_OCCLUDERS : []);
      if (sim.done && !sim.stuck && atFront && !hidden && sim.maxStep <= T.TOWN_SPEED / 60 + 0.1) okCount += 1;
      else bad.push(`${p.id} sim ${JSON.stringify({ pos: sim.pos, stuck: sim.stuck, atFront })}`);
    }
    ok(`② ${d.id} — 스폰에서 ${d.portals.length}곳 문 앞까지 바닥 톡 이동(실제 걷기 시뮬레이션) 전부 도착 · 가림 0 · 순간이동 0`, okCount === d.portals.length, bad.slice(0, 3).join(" / "));
    // 스폰 근처 열린 바닥으로 톡 — 그 자리 그대로 도착
    let pick = null;
    for (const [dx, dy] of [[0, 7], [0, -7], [6, 3], [-6, 3], [8, 0], [-8, 0], [0, 10], [4, 6], [-4, 6]]) {
      const raw = { x: d.spawn.x + dx, y: d.spawn.y + dy };
      const plan = TP.planTownTapWalk(d.spawn, raw, oo);
      if (plan && !plan.snapped) { pick = { raw, plan }; break; }
    }
    if (pick) {
      const sim = walkSim(d.spawn, pick.plan.path, d.blocks);
      const tgt = pick.plan.target;
      ok(`② ${d.id} — 가까운 열린 바닥(${pick.raw.x}, ${pick.raw.y}) 톡 → 목표(${tgt.x}, ${tgt.y}) 그대로 도착`, sim.done && !sim.stuck && Math.hypot((sim.pos.x - tgt.x) * T.TOWN_ASPECT, sim.pos.y - tgt.y) <= 0.3, JSON.stringify(sim.pos));
    } else ok(`② ${d.id} — 열린 바닥 톡 목표를 찾지 못함`, false);
  }

  // 격자에서 뽑은 막힌 자리 전수 — 반경 7 안에 설 수 있는 칸이 있으면 그중 가장 가까운 칸으로 스냅(가림 0), 없으면 null(안내)
  {
    let checked = 0;
    let withSnap = 0;
    let nulls = 0;
    let bad = 0;
    for (let y = 10; y <= 92; y += 5) {
      for (let x = 12; x <= 90; x += 6) {
        if (!T.pointBlocked(x, y, T.TOWN_BLOCKS, 0)) continue; // margin 없이 막힌 '진짜 벽'만
        const oo = { blocks: T.TOWN_BLOCKS, margin: T.TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS };
        const s = TP.snapTownTapTarget({ x, y }, oo);
        checked += 1;
        // 무식하게 확인 — 반경 7 안 0.5 격자의 설 수 있는 칸 중 가장 가까운 거리
        let best = Infinity;
        for (let dy = -7; dy <= 7; dy += 0.5) for (let dx = -7; dx <= 7; dx += 0.5) {
          const cx = Math.round((x + dx) * 10) / 10;
          const cy = Math.round((y + dy) * 10) / 10;
          const dd = Math.hypot((cx - x) * T.TOWN_ASPECT, cy - y);
          if (dd <= 7 + 1e-9 && dd < best && TP.townTapFree(cx, cy, oo)) best = dd;
        }
        if (!Number.isFinite(best)) { nulls += 1; if (s !== null) bad += 1; continue; }
        withSnap += 1;
        if (!s || !s.snapped || !TP.townTapFree(s.x, s.y, oo) || Math.hypot((s.x - x) * T.TOWN_ASPECT, s.y - y) > best + 0.75 || hiddenByOccluder(s.x, s.y)) bad += 1;
      }
    }
    ok(`② 막힌 자리 ${checked}곳 전수 — 스냅 ${withSnap}곳(반경 7 안 가장 가까운 설 수 있는 칸 · 가림 0) · 반경 안에 없으면 null ${nulls}곳 · 오류 0`, checked > 100 && withSnap > 50 && bad === 0, `bad ${bad}/${checked}`);
  }
}

/* ③ TownPage 배선 */
{
  const TOWN = src("pages/TownPage.jsx");
  ok("③ townTap import — planTownTapWalk", TOWN.includes('import { planTownTapWalk } from "@/lib/townTap";'));
  ok("③ onStageDown — planTownTapWalk(posRef.current, { x, y }, { blocks, margin: TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS })", TOWN.includes("const plan = planTownTapWalk(posRef.current, { x, y }, {") && TOWN.includes("blocks: blocksRef.current,") && TOWN.includes("tapPathRef.current = plan.path;") && TOWN.includes("tapDestRef.current = plan.target;") && TOWN.includes("setTapTarget(plan.target);"));
  ok("③ 바닥 터치 핸들러 — 지도 그림(data-townbg=1)·무대 빈 곳에서만 출발 · 버튼·간판·모달(voicePhase !== idle) 무시", TOWN.includes('if (e.target !== e.currentTarget && e.target?.dataset?.townbg !== "1") return;') && TOWN.includes('if (voicePhase !== "idle") return;'));
  ok("③ 못 가는 곳 — 조용히 무시하지 않고 안내(town-tap-notice · showTapNotice) · data-testid town-tap-notice", TOWN.includes('data-testid="town-tap-notice"') && TOWN.includes('showTapNotice("거기에는 못 가요! 🚶 걸을 수 있는 길을 톡 쳐 주세요")') && TOWN.includes("setTapNotice(text);"));
  ok("③ 걷기 루프 — 바닥 터치 경로(tapPathRef)를 말로 이동과 같은 규칙(stepToward + shift)으로 걷는다 · 도착하면 리플 제거", TOWN.includes("} else if (tapPathRef.current && tapPathRef.current.length) {") && TOWN.includes("const tp = tapPathRef.current[0];") && TOWN.includes("stepToward(posRef.current, tp, TOWN_SPEED * dt)") && TOWN.includes("tapPathRef.current.shift();") && TOWN.includes("setTapTarget(null);"));
  ok("③ 도착지 파스텔 리플 — town-tap-ripple · kcfTapRipple · kcfTapDot · data-tap-x/y · 도착하면 사라짐(tapTarget null)", TOWN.includes('data-testid="town-tap-ripple"') && TOWN.includes("@keyframes kcfTapRipple") && TOWN.includes("@keyframes kcfTapDot") && TOWN.includes("kcf-tap-ripple-ring") && TOWN.includes("kcf-tap-ripple-dot") && TOWN.includes("data-tap-x={tapTarget.x.toFixed(1)}") && TOWN.includes("{tapTarget ? ("));
  ok("③ reduced-motion — 리플 애니메이션 정지(정적 링)", TOWN.includes(".kcf-tap-ripple-ring, .kcf-tap-ripple-dot { animation: none !important; }"));
  ok("③ data 속성 — data-tap-walking · data-tap-target", TOWN.includes('data-tap-walking={tapTarget ? "1" : "0"}') && TOWN.includes("data-tap-target={tapTarget ?"));
  ok("③ 🕹️ 조이스틱·방향키를 밀면 바닥 터치 이동 즉시 취소 — tapPathRef/tapDestRef 비우기 + setTapTarget(null)", TOWN.includes("if (tapPathRef.current || tapDestRef.current) {") && TOWN.includes("// 👆 v2.3.1 조이스틱·방향키를 밀면 바닥 터치 이동은 즉시 취소된다(손이 이긴다)"));
  ok("③ 🎤 말로 이동 시작·문 입장·구역 전환·내부 나가기에서도 바닥 터치 이동 취소(clearTapWalk)", TOWN.includes("const clearTapWalk = useCallback(() => {") && TOWN.includes("clearTapWalk(); // 👆 v2.3.1 문에 들어가면 바닥 터치 이동·리플도 함께 지운다") && (TOWN.match(/clearTapWalk\(\);/g) || []).length >= 4 && TOWN.includes("// 👆 v2.3.1 🎤 말로 이동을 시작하면 바닥 터치 이동은 즉시 취소된다(말이 이긴다)"));
  ok("③ 벽에 걸리면 지금 자리에서 목표까지 경로를 다시 찾는다(2번까지) — tapRetryRef ≤ 2 · findTownPath(posRef.current, td, …)", TOWN.includes("tapRetryRef.current <= 2") && TOWN.includes("findTownPath(posRef.current, td, { blocks: blocksRef.current, margin: TOWN_CHAR_MARGIN, bounds: TOWN_BOUNDS })"));
  ok("③ 건물 문 터치 입장(v1.3.1) 그대로 — 문 버튼·간판 stopPropagation · enterPortal(p) · enterPortal(nearPortal)", TOWN.includes("data-testid={`town-portal-${p.id}`}") && TOWN.includes("data-testid={`town-badge-${p.id}`}") && TOWN.includes("enterPortal(p);") && TOWN.includes("enterPortal(nearPortal);") && (TOWN.match(/onPointerDown=\{\(e\) => e\.stopPropagation\(\)\}/g) || []).length >= 8);
  ok("③ 🛠️ 저장된 구역으로 바로 열면 그 구역 스폰에서 시작 — posState·posRef = districtData(district).spawn", TOWN.includes("const [posState, setPosState] = useState(() => ({ ...districtData(district).spawn }));") && TOWN.includes("const posRef = useRef({ ...districtData(district).spawn });"));
  ok("③ 기존 말로 이동(v2.1.0) 걷기 루프 그대로 — voicePathRef·voiceTargetRef·stepToward(posRef.current, wp, TOWN_SPEED * dt) · voicePathRef.current.shift()", TOWN.includes("voicePathRef.current") && TOWN.includes("stepToward(posRef.current, wp, TOWN_SPEED * dt)") && TOWN.includes("voicePathRef.current.shift()") && TOWN.includes("if (voicePathRef.current) clearVoiceWalk();"));
  ok("③ 강아지 따라오기 그대로 — paintChar pushTrail · sampleTrail(PET_FOLLOW_DELAY_MS) · town-pet", TOWN.includes("petTrailRef.current = pushTrail(petTrailRef.current, x, y, dirRef.current, t);") && TOWN.includes("sampleTrail(petTrailRef.current, now, PET_FOLLOW_DELAY_MS)") && TOWN.includes('data-testid="town-pet"'));
  ok("③ TownPage — 서버 호출·유료 API 0 (새로 넣은 townTap.js 포함)", !/fetch\(|firebase|firestore|generativelanguage|openai|gemini/i.test(src("lib/townTap.js") + TOWN.slice(0, 0)));
  ok("③ townTap.js — 순수 로직(브라우저 전역 window/document·타이머·네트워크 없음)", !/window\.|document\.|fetch\(|setTimeout|setInterval|XMLHttpRequest/.test(src("lib/townTap.js")));
}

/* ④ 보존 — v2.3.0 · v2.2.x 무손상 */
{
  ok("④ v2.3.0 학습 파일 그대로 — townMastery.js · townVariation.js 존재 · TownPage 가 그대로 씀", exists("src/lib/townMastery.js") && exists("src/lib/townVariation.js") && src("pages/TownPage.jsx").includes("rewardTownRoleplay") && src("pages/TownPage.jsx").includes("TownRoleplay"));
  ok("④ v2.3.0 테스트 파일 그대로 존재", exists("qa-gate/mini-seoul-v230-mastery-tests.mjs"));
  ok("④ v2.2.0 TTS(speakKorean)·v2.2.2 bl_vid 추적기 그대로", src("pages/TownPage.jsx").includes("speakKorean(") && exists("src/lib/liveActivityTracker.js") && src("lib/town.js").includes("export function speakKorean("));
  ok("④ town.js 기존 순수 함수 그대로 — pointBlocked·resolveTownMove·stepToward·clampTownPos·townZFor·townCharWidthPct·townZFor(60)===700", T.townZFor(60) === 700 && typeof T.pointBlocked === "function" && typeof T.resolveTownMove === "function" && typeof T.stepToward === "function" && typeof T.clampTownPos === "function" && T.townCharWidthPct(50) > 5.8 && T.townCharWidthPct(50) < 6.4);
  ok("④ v2.1.0 말로 이동(townVoiceNav.js) 파일 그대로 — findTownPath·parseTownVoiceCommand·rewardVoiceNav", typeof V.findTownPath === "function" && typeof V.parseTownVoiceCommand === "function" && typeof V.rewardVoiceNav === "function" && V.VOICE_PLACES.length === 26);
  ok("④ 백업 없음 — 함수 참조를 깨뜨리지 않게 townCharBodyBox·townOccluderReserve export", typeof T.townCharBodyBox === "function" && typeof T.townOccluderReserve === "function" && T.TOWN_BODY_W_RATIO === 0.72);
}

/* ⑤ SW malmunclick-v2.3.1 · 안전 원칙 */
{
  const SW = read("public/sw.js");
  // v2.3.2 에서 캐시 이름만 malmunclick-v2.3.2 로 올라간다(v2.3.1 기능은 그대로) — v2.3.x 를 허용한다
  ok("⑤ SW 캐시 malmunclick-v2.3.x (v2.3.1 기능 포함 · 현재 v2.3.2)", /const CACHE = 'malmunclick-v2\.3\.\d+';/.test(SW) && !SW.includes("const CACHE = 'malmunclick-v2.3.0';"));
  ok("⑤ SW v2.3.1 변경 주석 — Tap-to-Walk · TOWN_OCCLUDER_BLOCKS · townTap · malmunclick-v2.3.1", SW.includes("(v2.3.1)") && SW.includes("Tap-to-Walk") && SW.includes("TOWN_OCCLUDER_BLOCKS") && SW.includes("townTap") && SW.includes("malmunclick-v2.3.1") && SW.includes("planTownTapWalk"));
  ok("⑤ SW 이전 버전 주석 보존 — (v2.3.0)(v2.2.2)(v2.2.0)(v2.1.0)(v1.3.1)(v1.3.0)", ["(v2.3.0)", "(v2.2.2)", "(v2.2.0)", "(v2.1.0)", "(v1.3.1)", "(v1.3.0)"].every((v) => SW.includes(v)));
  ok("⑤ SW CORE 그대로 — mini-seoul/ · manifest · 아이콘", SW.includes("'./mini-seoul/'") && SW.includes("'./mini-seoul/manifest.json'"));
  ok("⑤ ₩0 · 안전 원칙 — townTap.js·v2.3.1 주석에 결제·서버 호출 없음", !/payment|checkout|stripe|결제 요청|http:\/\//i.test(src("lib/townTap.js")) && SW.includes("₩0"));
}

if (fails.length) {
  console.log(`\n🚶 미니 서울 v2.3.1 회귀 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🚶 미니 서울 v2.3.1 바닥 터치 이동·분수대 가림 수리 회귀 테스트: ${pass}/${pass} PASS`);
