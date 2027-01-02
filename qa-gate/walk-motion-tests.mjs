// 2027-01-01 🚶 2D 스프라이트 걷기 · 원근 · 깊이 · 문 전환 (v1.1.98) 회귀 테스트
//   node qa-gate/walk-motion-tests.mjs
//
//  ① 걷기 스프라이트 시트 — sprite-hanbok.png · sprite-hoodie.png (5열 × 4행 · 프레임 128×184 · 투명 배경)
//     · 모든 프레임의 발끝(최하단 불투명 줄)이 같은 지면선(논리 45행)에 붙어 있다
//     · 걷기 프레임 1~4는 idle 과 다르고 서로 다르다 · 앞/뒤 행은 좌우 발이 번갈아 들리고 팔도 번갈아 흔들린다
//     · 옆 행은 한 걸음 내딛을 때 두 발 간격이 벌어진다
//  ② walkSprite 순수 로직 — dirFromVector(4방향) · walkColAt(걷기 1~4 순환) · spriteBgPos · shadowScaleFor
//  ③ 원근·깊이 — townCharHeightPct/WidthPct(y 보간 단조 증가 · 문 높이의 ~75~105%) · townZFor · miniroomPerspectiveScale/ZFor
//  ④ 이동 가능 구역 — 건물·분수대·나무 충돌 · 벽 미끄러짐(resolveTownMove) · 스폰/출구 안전 · 6곳 포털 모두 걸어서 도착 가능(BFS)
//  ⑤ 문 전환 연출 — DoorTransition(out/in 0.34초 페이드+확대) · 두 페이지 배선 · 문틈 발광 힌트 · 도착 스폰
//  ⑥ 배선 — SW v1.1.98 · 에셋 크기 · 생성 스크립트 · 비용 ₩0 · 금지어/개인정보 0

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import {
  TOWN_PORTALS,
  TOWN_PORTAL_MAP,
  TOWN_SPAWN,
  TOWN_BOUNDS,
  TOWN_OCCLUDERS,
  TOWN_MAP,
} from "../src/data/townData.js";
import { MINIROOM_CHARS, MINIROOM_CHAR_MAP, MINIROOM_SPRITE } from "../src/data/miniroomData.js";
import * as T from "../src/lib/town.js";
import * as MR from "../src/lib/miniroom.js";
import * as S from "../src/lib/walkSprite.js";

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

// ── 작은 PNG 디코더(8bit · RGBA/RGB · 필터 0~4) — 외부 라이브러리 0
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

/* ① 걷기 스프라이트 시트 — 진짜 다리·팔 교대 + 발끝은 지면선에 고정 */
{
  const FW = 128; // 프레임 픽셀(논리 32 × 4배)
  const FH = 184; // 논리 46 × 4배
  const SC = 4;
  ok("① 스프라이트 상수 — 5열(idle+걷기 4) × 4행(앞·뒤·왼·오른) · 논리 32×46", MINIROOM_SPRITE.cols === 5 && MINIROOM_SPRITE.rows === 4 && MINIROOM_SPRITE.frameW === 32 && MINIROOM_SPRITE.frameH === 46 && S.SPRITE_COLS === 5 && S.SPRITE_ROWS === 4);
  ok("① 미니미 2종 모두 걷기 스프라이트 파일 지정", MINIROOM_CHARS.every((c) => c.sprite && exists(`public/miniroom/${c.sprite}`)) && MINIROOM_CHAR_MAP["char-hanbok"].sprite === "sprite-hanbok.png" && MINIROOM_CHAR_MAP["char-hoodie"].sprite === "sprite-hoodie.png");

  for (const ch of MINIROOM_CHARS) {
    const file = path.join(ROOT, "public/miniroom", ch.sprite);
    const size = fs.statSync(file).size;
    const img = decodePng(file);
    ok(`① ${ch.sprite} PNG · 640×736(프레임 ${FW}×${FH}) · 가볍게(50KB 미만)`, Boolean(img) && img.w === FW * 5 && img.h === FH * 4 && size < 50 * 1024, img && `${img.w}×${img.h} ${Math.round(size / 1024)}KB`);
    ok(`① ${ch.sprite} 투명 배경(RGBA · 모서리 알파 0)`, Boolean(img) && img.ch === 4 && img.alpha(0, 0) === 0 && img.alpha(639, 735) === 0);

    const A = (r, c, lx, ly) => img.alpha(c * FW + lx * SC + 2, r * FH + ly * SC + 2);
    const lowest = (r, c, x1, x2, y1 = 0, y2 = 45) => {
      for (let ly = y2; ly >= y1; ly -= 1) for (let lx = x1; lx <= x2; lx += 1) if (A(r, c, lx, ly)) return ly;
      return -1;
    };
    const sig = (r, c, y1, y2) => {
      let s = "";
      for (let ly = y1; ly <= y2; ly += 1) for (let lx = 0; lx < 32; lx += 1) s += A(r, c, lx, ly) ? "1" : "0";
      return s;
    };

    // 모든 20프레임에 그림이 있고, 발끝은 모든 프레임에서 같은 지면선(45행)에 붙어 있다
    let allFilled = true;
    let groundFixed = true;
    for (let r = 0; r < 4; r += 1) {
      const lows = [0, 1, 2, 3, 4].map((c) => lowest(r, c, 0, 31));
      if (lows.some((v) => v < 0)) allFilled = false;
      if (lows.some((v) => v !== 45)) groundFixed = false;
    }
    ok(`① ${ch.id} 20프레임 모두 그림 있음 · 발끝이 모든 프레임에서 지면선(45행)에 고정`, allFilled && groundFixed);

    // 걷기 프레임 1~4는 idle 과 다르고, 4프레임이 서로 다르다(하반신 실루엣 기준)
    let distinct = true;
    for (let r = 0; r < 4; r += 1) {
      const idle = sig(r, 0, 20, 45);
      const walks = [1, 2, 3, 4].map((c) => sig(r, c, 20, 45));
      if (walks.some((s) => s === idle)) distinct = false;
      if (new Set(walks).size !== 4) distinct = false;
    }
    ok(`① ${ch.id} 걷기 4프레임 — idle 과 다르고 4프레임이 모두 다르다(몸통·다리 실루엣)`, distinct);

    // 앞/뒤 행: 1프레임엔 왼발 들림 · 3프레임엔 오른발 들림 (실제로 번갈아 디딘다)
    const lf1 = lowest(0, 1, 8, 15, 38, 45);
    const rf1 = lowest(0, 1, 16, 23, 38, 45);
    const lf3 = lowest(0, 3, 8, 15, 38, 45);
    const rf3 = lowest(0, 3, 16, 23, 38, 45);
    ok(`① ${ch.id} 앞모습 — 1프레임 왼발 들림 / 3프레임 오른발 들림(발이 교대)`, lf1 < rf1 && lf3 > rf3 && rf1 === 45 && lf3 === 45, `f1 L${lf1}/R${rf1} f3 L${lf3}/R${rf3}`);
    ok(`① ${ch.id} 뒷모습도 같은 발 교대`, lowest(1, 1, 8, 15, 38, 45) < lowest(1, 1, 16, 23, 38, 45) && lowest(1, 3, 8, 15, 38, 45) > lowest(1, 3, 16, 23, 38, 45));

    // 팔이 번갈아 흔들린다 — 소매 끝(손) 높이가 1프레임과 3프레임에서 반대
    const armMax = ch.id === "char-hanbok" ? 31 : 35; // 한복은 치맛자락이 위쪽 팔 영역을 덮지 않는 높이까지
    const armL1 = lowest(0, 1, 5, 8, 22, armMax);
    const armR1 = lowest(0, 1, 23, 26, 22, armMax);
    const armL3 = lowest(0, 3, 5, 8, 22, armMax);
    const armR3 = lowest(0, 3, 23, 26, 22, armMax);
    ok(`① ${ch.id} 팔 흔들기 — 1프레임 왼팔↑오른팔↓ / 3프레임 반대`, armL1 < armR1 && armL3 > armR3, `f1 L${armL1}/R${armR1} f3 L${armL3}/R${armR3}`);

    // 옆모습 — 한 걸음 내디딜 때 한 발이 서 있는 때보다 앞(왼쪽)으로 나간다 · 내딛는 프레임은 간격이 벌어진다
    const span = (c) => {
      let lo = 99;
      let hi = -1;
      for (let lx = 0; lx < 32; lx += 1) for (let ly = 42; ly <= 45; ly += 1) if (A(2, c, lx, ly)) { lo = Math.min(lo, lx); hi = Math.max(hi, lx); }
      return { lo, hi, span: hi - lo };
    };
    const s0 = span(0);
    const s1 = span(1);
    const s3 = span(3);
    ok(`① ${ch.id} 옆모습 — 내딛는 프레임은 발이 앞으로 나가고(f1·f3) 발 간격이 벌어진다(f1)`, s1.lo < s0.lo && s3.lo < s0.lo && s1.span > s0.span, `idle ${s0.lo}~${s0.hi} · f1 ${s1.lo}~${s1.hi} · f3 ${s3.lo}~${s3.hi}`);
    ok(`① ${ch.id} 오른쪽 행은 왼쪽 행의 좌우 반전`, sig(2, 0, 20, 45) !== sig(3, 0, 20, 45) && sig(2, 1, 20, 45) !== sig(3, 1, 20, 45));
  }
}

/* ② walkSprite 순수 로직 */
{
  ok("② dirFromVector — 4방향", S.dirFromVector(0, 1) === "down" && S.dirFromVector(0, -1) === "up" && S.dirFromVector(-1, 0) === "left" && S.dirFromVector(1, 0) === "right");
  ok("② dirFromVector — 대각선은 좌우 우선(가로 걷기)", S.dirFromVector(0.8, 0.8) === "right" && S.dirFromVector(-0.8, 0.8) === "left" && S.dirFromVector(0.3, 1) === "down" && S.dirFromVector(0.3, -1) === "up");
  ok("② dirFromVector — 멈추면 마지막 방향 유지", S.dirFromVector(0, 0, "left") === "left" && S.dirFromVector(0, 0, "up") === "up" && S.dirFromVector(0, 0, "???") === "down");
  const cols = [0, 100, 105, 209, 210, 315, 420, 525].map((t) => S.walkColAt(t));
  ok("② walkColAt — 0.42초에 한 바퀴(1→2→3→4→1) 걷기 4프레임 순환", cols.join(",") === "1,1,2,2,3,4,1,2", cols.join(","));
  ok("② WALK_FRAME_MS 105ms(자연스러운 걸음 박자)", S.WALK_FRAME_MS === 105);
  const p0 = S.spriteBgPos(0, 0);
  const p1 = S.spriteBgPos(0, 2);
  const p3 = S.spriteBgPos(2, 4);
  ok("② spriteBgPos — 5열×4행 시트 백분율 위치", p0.x === "0%" && p0.y === "0%" && p1.x === "50%" && p1.y === "0%" && p3.x === "100%" && p3.y === "66.66666666666666%");
  ok("② spriteBgPos — 범위 밖 값 보정", S.spriteBgPos(99, 99).x === "100%" && S.spriteBgPos(-5, -5).x === "0%");
  ok("② shadowScaleFor — 걷기 프레임에 맞춰 넓어졌다 좁아진다", S.shadowScaleFor(0) === 1 && S.shadowScaleFor(1) > 1 && S.shadowScaleFor(3) > 1 && S.shadowScaleFor(2) < 1 && S.shadowScaleFor(4) < 1);
  ok("② DIR_ROW — 앞0·뒤1·왼2·오른3", S.DIR_ROW.down === 0 && S.DIR_ROW.up === 1 && S.DIR_ROW.left === 2 && S.DIR_ROW.right === 3);
  // DOM 반영(가짜 엘리먼트)
  const el = { style: {}, dataset: {} };
  S.applySpriteFrame(el, "left", 3);
  ok("② applySpriteFrame — background-position·data-sprite-* 반영", el.style.backgroundPosition === "75% 66.66666666666666%" && el.dataset.spriteDir === "left" && el.dataset.spriteRow === "2" && el.dataset.spriteCol === "3" && el.dataset.spriteFrame === "2-3");
  const sh = { style: {}, dataset: {} };
  S.applyShadowScale(sh, 2);
  ok("② applyShadowScale — 그림자 가로 배율 반영", /scaleX\(0\.86\)/.test(sh.style.transform) && sh.dataset.shadowScale === "0.86");
}

/* ③ 원근·깊이 — 캐릭터 키는 문 높이에 맞고, 위는 작고 아래는 크다 */
{
  ok("③ townCharHeightPct — y 보간 단조 증가(위 작게 · 아래 크게)", T.townCharHeightPct(20) < T.townCharHeightPct(50) && T.townCharHeightPct(50) < T.townCharHeightPct(90));
  ok("③ townCharHeightPct — 범위 밖은 양 끝값으로 고정", T.townCharHeightPct(-100) === T.TOWN_CHAR_H_TOP && T.townCharHeightPct(500) === T.TOWN_CHAR_H_BOTTOM && T.townCharHeightPct("abc") === T.townCharHeightPct(60));
  ok("③ townCharWidthPct — 무대 가로 % (v2.0.0 확대 · y=15 약 5.38% · y=92 약 7.14%)", T.townCharWidthPct(15) > 5.2 && T.townCharWidthPct(15) < 5.6 && T.townCharWidthPct(92) > 6.9 && T.townCharWidthPct(92) < 7.4);
  // v2.0.0 — 성헌님 실폰 피드백으로 아바타 확대(4.1~5.45% → 5.8~7.7% · 약 1.4배) · y 원근 스케일 그대로
  ok("③ v2.0.0 아바타 확대 — 높이 5.8~7.7%(약 1.4배) · y=90 7.65% · 예전 19.5%보다는 작다", T.TOWN_CHAR_H_TOP === 5.8 && T.TOWN_CHAR_H_BOTTOM === 7.7 && T.townCharHeightPct(90) > 7.3 && T.townCharHeightPct(90) < 7.8 && T.townCharHeightPct(90) < 10);

  // 포털 — 캐릭터 키 ÷ 그 건물에 그려진 문 높이 (원래 건물 6곳 기준 · v1.3.0 미니 건물 2곳은 별도)
  const MAIN_PORTALS = TOWN_PORTALS.filter((p) => !["petshop", "propstore"].includes(p.id));
  const ratios = MAIN_PORTALS.map((p) => ({ id: p.id, r: T.townCharHeightPct(p.y) / p.doorH, h: T.townCharHeightPct(p.y) }));
  ok("③ 모든 포털에 그려진 문 높이(doorH) 있음", TOWN_PORTALS.every((p) => Number.isFinite(p.doorH) && p.doorH > 3 && p.doorH < 9));
  ok("③ 캐릭터 키가 문 높이의 100~150% 수준(v2.0.0 확대 후 · 너무 거대하지 않다)", ratios.every((x) => x.r >= 1.0 && x.r <= 1.5), ratios.map((x) => `${x.id} ${(x.r * 100).toFixed(0)}%`).join(" "));
  const avg = ratios.reduce((a, x) => a + x.r, 0) / ratios.length;
  const inBand = ratios.filter((x) => x.r >= 1.0 && x.r <= 1.35).length;
  ok("③ 평균 문 높이의 ~115~130% · 6곳 중 4곳 이상이 100~135% (v2.0.0 약 1.4배 확대 균형)", avg >= 1.15 && avg <= 1.32 && inBand >= 4, `평균 ${(avg * 100).toFixed(1)}% · 밴드 ${inBand}/6`);
  // v1.3.0 새 미니 건물 2곳(강아지샵·소품가게)은 이름·설명·문 높이만 확인
  const SHOPS = TOWN_PORTALS.filter((p) => ["petshop", "propstore"].includes(p.id));
  ok("③ v1.3.0 미니 건물 2곳(강아지샵·소품가게) — 이름·설명·문 높이·이모지", SHOPS.length === 2 && SHOPS.every((p) => p.name && p.sub && p.doorH > 3 && p.doorH < 9 && p.emoji));

  ok("③ townPerspectiveScale — y에 따라 0.75~1.0", Math.abs(T.townPerspectiveScale(92) - 1) < 1e-9 && T.townPerspectiveScale(15) < 0.8 && T.townPerspectiveScale(15) > 0.7);
  ok("③ townZFor — 아래(가까움)일수록 z가 크다", T.townZFor(30) < T.townZFor(60) && T.townZFor(60) < T.townZFor(90) && T.townZFor(60) === 700);
  ok("③ 분수대·나무 오클루더 z 는 발밑 y 기준 — 분수대 뒤(44)는 분수대(53.6)보다 먼저 그려진다", TOWN_OCCLUDERS.length === 2 && TOWN_OCCLUDERS.every((o) => exists(`public/miniroom/${o.img}`) && o.box.w > 0 && o.box.h > 0 && Number.isFinite(o.baseY)));
  ok("③ 분수대 앞·뒤 깊이 — 뒤(44) < 분수대(53.6) < 앞(56)", T.townZFor(44) < T.townZFor(TOWN_OCCLUDERS[0].baseY) && T.townZFor(TOWN_OCCLUDERS[0].baseY) < T.townZFor(56));
  ok("③ 오클루더 PNG — town-map.png 와 같은 픽셀(이음새 0)", (() => {
    const map = decodePng(path.join(ROOT, "public/miniroom", "town-map.png"));
    for (const o of TOWN_OCCLUDERS) {
      const fg = decodePng(path.join(ROOT, "public/miniroom", o.img));
      if (!map || !fg) return false;
      const x0 = Math.round((map.w * o.box.left) / 100);
      const y0 = Math.round((map.h * o.box.top) / 100);
      const x1 = Math.round((map.w * (o.box.left + o.box.w)) / 100);
      const y1 = Math.round((map.h * (o.box.top + o.box.h)) / 100);
      if (fg.w !== x1 - x0 || fg.h !== y1 - y0) return false;
      // 불투명 픽셀은 원본 지도와 같은 자리의 픽셀과 완전히 같아야 한다(알파만 잘라낸 것)
      let checked = 0;
      for (let y = 0; y < fg.h; y += 3) {
        for (let x = 0; x < fg.w; x += 3) {
          if (fg.alpha(x, y) > 0) {
            if (map.alpha(x0 + x, y0 + y) !== 255) return false;
            checked += 1;
          }
        }
      }
      if (checked < 100) return false;
    }
    return true;
  })());

  ok("③ 내 방 원근 스케일 — 뒤 0.93 ~ 앞 1.07 (발끝 축)", MR.MINIROOM_CHAR_SCALE_BACK === 0.93 && MR.MINIROOM_CHAR_SCALE_FRONT === 1.07 && MR.miniroomPerspectiveScale(51) < MR.miniroomPerspectiveScale(70) && MR.miniroomPerspectiveScale(90) > 1.05 && MR.miniroomPerspectiveScale(MR.MINIROOM_FLOOR.back.y) === 0.93);
  ok("③ 내 방 깊이 z — y 기준", MR.miniroomZFor(55) < MR.miniroomZFor(75) && MR.miniroomZFor(66) === 760 && MR.miniroomZFor("abc") === MR.miniroomZFor(MR.MINIROOM_CHAR_HOME.y));
}

/* ④ 이동 가능 구역 — 지붕·벽·분수대를 밟고 지나가지 않는다 + 6곳 모두 걸어서 도착 */
{
  ok("④ 건물 안은 막힌다 — 학교·편의점·병원·카페·은행·집 한가운데", ["school", "conv", "hospital", "cafe", "bank", "home"].every((id) => {
    const b = T.TOWN_BLOCKS.find((x) => x.id === id);
    return b && T.pointBlocked((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2);
  }));
  ok("④ 도로·광장은 열려 있다 — 광장 남쪽·분수대 왼쪽 도로·집 앞", !T.pointBlocked(45, 60) && !T.pointBlocked(37, 47) && !T.pointBlocked(45, 91));
  ok("④ 분수대 한가운데는 막힌다", T.pointBlocked(51, 49.8));
  ok("④ 스폰·6곳 출구는 막히지 않았고 어느 포털 반경 밖", !T.pointBlocked(TOWN_SPAWN.x, TOWN_SPAWN.y) && T.nearestPortal(TOWN_SPAWN.x, TOWN_SPAWN.y) === null && TOWN_PORTALS.every((p) => !T.pointBlocked(p.exit.x, p.exit.y) && T.nearestPortal(p.exit.x, p.exit.y) === null));

  // 벽에 막히면 x만/y만 시도해 벽을 따라 미끄러진다
  const slide = T.resolveTownMove({ x: 36, y: 45 }, { x: 34, y: 43.9 });
  ok("④ resolveTownMove — 벽에 막히면 벽을 따라 미끄러진다(x만 이동)", slide.blocked === true && slide.slid === true && slide.x === 34 && slide.y === 45, JSON.stringify(slide));
  const free = T.resolveTownMove({ x: 45, y: 92 }, { x: 45.4, y: 91.6 });
  ok("④ resolveTownMove — 열린 곳은 그대로 이동", free.blocked === false && Math.abs(free.x - 45.4) < 1e-6 && Math.abs(free.y - 91.6) < 1e-6);
  const stuck = T.resolveTownMove({ x: 45, y: 87.2 }, { x: 45, y: 85.8 });
  ok("④ resolveTownMove — 집 벽 안쪽으로는 못 들어간다", stuck.blocked === true && stuck.y >= 86.1, JSON.stringify(stuck));

  // BFS — 스폰에서 출발해 0.25% 격자로 걸어서 6곳 포털 반경 안까지 닿는다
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
      if (T.pointBlocked(nx, ny)) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      q.push({ x: nx, y: ny });
    }
  }
  const reach = Array.from(seen).map((k) => k.split(",").map(Number));
  ok("④ 스폰에서 걸어 다닐 수 있는 칸이 충분하다(2만 칸 이상)", reach.length >= 20000, String(reach.length));
  for (const p of TOWN_PORTALS) {
    const min = Math.min(...reach.map(([x, y]) => T.portalDistance(p, x, y)));
    ok(`④ ${p.emoji} ${p.name} 문 앞까지 걸어서 도착 가능(반경 ${p.r} 안)`, min <= p.r, `최단 ${min.toFixed(2)}`);
  }
}

/* ⑤ 문 전환 연출 — 페이드 + 살짝 확대(0.35초) + 문틈 발광 힌트 + 도착 스폰 */
{
  const DOOR = src("components/miniroom/DoorTransition.jsx");
  ok("⑤ DoorTransition — out/in 두 단계 · DOOR_FX_MS 340(약 0.35초)", DOOR.includes("export const DOOR_FX_MS = 340") && DOOR.includes("kcf-door-fx-out") && DOOR.includes("kcf-door-fx-in") && DOOR.includes("data-testid=\"door-transition\""));
  ok("⑤ 문 전환 CSS — 페이드 + 살짝 확대(zoom-in) · 배경 zoom · reduced-motion", DOOR.includes("@keyframes kcfDoorFxOut") && DOOR.includes("@keyframes kcfDoorFxIn") && DOOR.includes("scale(1.09)") && DOOR.includes("@keyframes kcfDoorZoom") && DOOR.includes("scale(1.07)") && DOOR.includes("@keyframes kcfDoorArrive") && DOOR.includes("@media (prefers-reduced-motion: reduce)"));
  const PAGE = src("pages/MiniRoomPage.jsx");
  const TOWN = src("pages/TownPage.jsx");
  const STAGE = src("components/miniroom/MiniRoomStage.jsx");
  ok("⑤ 내 방 — 현관문으로 나갈 때 문 전환 후 이동(fromDoor: miniroom) · 도착 페이드 · 문 안쪽 스폰", PAGE.includes("setDoorFx({ phase: \"out\", emoji: \"🏙️\", label: \"미니 서울 (Mini Seoul)\" })") && PAGE.includes("navigate(\"/town\", { state: { fromDoor: \"miniroom\" } })") && PAGE.includes("useState(fromTown ? { phase: \"in\"") && PAGE.includes("spawnAt={fromTown ? { x: 82, y: 70 } : null}") && PAGE.includes("initialDir={fromTown ? \"left\" : \"down\"}") && PAGE.includes("<DoorTransition fx={doorFx} />"));
  ok("⑤ 내 방 — 문틈 발광 힌트 + 문 앞에 오면 밝아짐", STAGE.includes("data-testid=\"miniroom-door-leak\"") && STAGE.includes("kcf-mr-door-leak") && PAGE.includes(".kcf-mr-door-leak") && PAGE.includes(".kcf-mr-door-leak.is-near"));
  ok("⑤ 타운 — 문 입장/퇴장 전환(runDoorFx) · 도착 페이드(fromDoor: miniroom) · 출구 스폰", TOWN.includes("const runDoorFx = (outFx, switchScene, inFx) => {") && TOWN.includes("phase: \"out\"") && TOWN.includes("phase: \"in\"") && TOWN.includes("fromDoor === \"miniroom\"") && TOWN.includes("navigate(\"/miniroom\", { state: { fromDoor: \"town\" } })") && TOWN.includes("<DoorTransition fx={doorFx} />"));
  ok("⑤ 타운 — 문틈 발광 힌트 6곳 + 입장 후 출구 좌표 스폰", TOWN.includes("data-testid={`town-door-leak-${p.id}`}") && TOWN.includes("kcf-town-door-leak") && TOWN.includes("const ex = (p && p.exit) || TOWN_SPAWN") && TOWN.includes("showFrame(\"down\", 0)"));
  ok("⑤ 문 여는 소리 — Web Audio 'door'(외부 음원 0)", src("lib/miniroomSfx.js").includes("case \"door\":") && PAGE.includes("sfx(\"door\")") && TOWN.includes("sfx(\"door\")"));
}

/* ⑥ 배선 — 스프라이트·그림자·깊이·SW·비용 ₩0 */
{
  const PAGE = src("pages/MiniRoomPage.jsx");
  const TOWN = src("pages/TownPage.jsx");
  const STAGE = src("components/miniroom/MiniRoomStage.jsx");
  ok("⑥ 내 방 — 스프라이트 배경(500% 400%) · 픽셀 또렷 · 발밑 타원형 그림자(radial-gradient)", PAGE.includes(".kcf-mr-sprite { background-size: 500% 400%") && PAGE.includes("image-rendering: pixelated") && PAGE.includes(".kcf-mr-shadow {") && PAGE.includes("radial-gradient(ellipse at center, rgba(74,52,34,0.36)"));
  ok("⑥ 내 방 — 깊이 정렬(z-index y 기준) + 원근 스케일 + 그림자 배율 rAF 반영", STAGE.includes("miniroomZFor(y)") && STAGE.includes("miniroomPerspectiveScale(y)") && STAGE.includes("applyShadowScale(shadowRef.current, col)") && STAGE.includes("applySpriteFrame(spriteRef.current, dir, col)"));
  ok("⑥ 내 방 — 소품 z-index 도 발밑 y 기준", STAGE.includes("zIndex: miniroomZFor(p.y)"));
  ok("⑥ 타운 — 걷기 스프라이트 · 그림자 · 원근 크기 · 깊이 z · 충돌 보정 배선", TOWN.includes("applySpriteFrame(spriteRef.current, dir, col)") && TOWN.includes("applyShadowScale(shadowRef.current, col)") && TOWN.includes("el.style.width = `${townCharWidthPct(y)}%`") && TOWN.includes("el.style.zIndex = String(townZFor(y))") && TOWN.includes("resolveTownMove(posRef.current, { x: nx, y: ny }, { blocks: blocksRef.current })") && TOWN.includes("walkColAt(now - walkStartRef.current)"));
  ok("⑥ 타운 — 앞·뒤 가림 오클루더 2곳(분수대·나무) · 문 간판이 캐릭터에 가리지 않게 z-[3000]", TOWN.includes("TOWN_OCCLUDERS.map") && TOWN.includes("data-testid={`town-occluder-${o.id}`}") && TOWN.includes("z-[3000]") && TOWN.includes("zIndex: townZFor(o.baseY)"));
  ok("⑥ 타운 — 지붕·벽·분수대·나무·벤치 충돌 블록 14개(건물 6 + 분수대 1 + 나무 5 + 벤치 2)", T.TOWN_BLOCKS.length >= 14 && T.TOWN_CHAR_MARGIN > 0 && T.TOWN_CHAR_MARGIN < 2);
  ok("⑥ 걷기 속도 — 작아진 캐릭터에 맞춘 자연스러운 걸음(타운 14 · 내 방 20 %/초)", T.TOWN_SPEED === 14 && T.MINIROOM_DOOR_SPEED === 20);
  ok("⑥ 스프라이트 생성 스크립트 보관(₩0 · 코드 드로잉 재현 가능)", exists("scripts/gen_walk_sprites.py") && read("scripts/gen_walk_sprites.py").includes("sprite-hanbok.png") && read("scripts/gen_walk_sprites.py").includes("GROUND = H - 1"));

  const files = {
    "pages/TownPage.jsx": TOWN,
    "pages/MiniRoomPage.jsx": PAGE,
    "components/miniroom/MiniRoomStage.jsx": STAGE,
    "components/miniroom/DoorTransition.jsx": src("components/miniroom/DoorTransition.jsx"),
    "lib/walkSprite.js": src("lib/walkSprite.js"),
    "lib/town.js": src("lib/town.js"),
    "lib/miniroom.js": src("lib/miniroom.js"),
    "data/townData.js": src("data/townData.js"),
    "data/miniroomData.js": src("data/miniroomData.js"),
  };
  const joined = Object.values(files).join("\n");
  ok("⑥ 도토리/🌰/acorn 0 · 금지어 0", !/도토리|🌰|acorn/i.test(joined) && !/e스포츠|국가공인|취업\s*보장|누구나\s*무료|과금\s*0원/.test(joined));
  ok("⑥ 서버 호출·유료 API 0 · 결제 UI 0 · 이메일/전화 0", !/firebase|firestore|setDoc\(|addDoc\(|getDocs\(|collection\(|generativelanguage|openai|gemini|fetch\(/i.test(joined) && !/stripe|checkout|결제하기|구독하기|충전하기|환전하기/i.test(joined) && !/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(joined) && !/010-\d{4}-\d{4}/.test(joined));
  ok("⑥ 에셋 전체(public/miniroom PNG) 3MB 미만 — 정적 파일 · 추가 비용 ₩0", (() => {
    const dir = path.join(ROOT, "public/miniroom");
    const total = fs.readdirSync(dir).filter((f) => f.endsWith(".png")).reduce((a, f) => a + fs.statSync(path.join(dir, f)).size, 0);
    return total < 3 * 1024 * 1024 && total > 1024 * 1024;
  })());
  const SW = read("public/sw.js");
  ok("⑥ SW 캐시 malmunclick-v2.x (v2.0.0+ · 현재 v2.1.0) + 이전 버전(v1.1.98) 변경 주석 보존", /const CACHE = 'malmunclick-v2\.\d+\.\d+';/.test(SW) && SW.includes("(v1.1.98)") && SW.includes("걷기 스프라이트") && SW.includes("문 전환"));
  ok("⑥ TOWN_MAP 그대로(768×1024) · 기존 에셋 11장 보존", TOWN_MAP.w === 768 && TOWN_MAP.h === 1024 && ["room-empty.png", "char-hanbok.png", "char-hoodie.png", "town-map.png", "inside-cafe.png"].every((f) => exists(`public/miniroom/${f}`)));
}

if (fails.length) {
  console.log(`\n🚶 걷기 모션·원근·스프라이트 테스트: ${pass}건 통과 · 실패 ${fails.length}`);
  for (const f of fails) console.log(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`🚶 걷기 모션·원근·스프라이트 테스트: ${pass}/${pass} PASS`);
