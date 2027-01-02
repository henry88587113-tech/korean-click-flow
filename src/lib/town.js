// 🏙️ 미니 서울 (Mini Seoul) — 순수 로직(한국어 주문 채점 · 포털 판정 · 이동 보정 · 원근 스케일 · 충돌 · 마을 말하기)
//   v1.1.98 · 2027-01-01
//
// · 100% 무료 · 서버 호출 0 · 유료 API 0 — 모든 상태는 기존 localStorage(kcf_miniroom_v1)에만 저장된다.
// · 브라우저 전역은 함수 안에서만 쓰고, 순수 함수는 Node 테스트에서 그대로 import 한다.

import { TOWN_PORTALS, TOWN_BOUNDS, TOWN_OCCLUDERS } from '../data/townData.js';

export const TOWN_SPEED = 14; // 지도 % / 초 — v1.1.98 작아진 캐릭터(몸 길이 ~4.6%)에 맞춘 자연스러운 걸음(약 3몸 길이/초)
export const MINIROOM_DOOR_SPEED = 20; // 내 방 % / 초 — 조이스틱·방향키 걷기 속도(아장아박 자연스럽게)
export const TOWN_ASPECT = 768 / 1024; // 지도 가로/세로 비율 (가로 % 를 세로 % 와 같은 자로 재려고 곱한다)
export const TOWN_Z_BASE = 100; // 깊이 z-index 기준값 — z = TOWN_Z_BASE + y*10 (아래=가까울수록 위에 그려진다)

const fx2 = (n) => Math.round(n * 100) / 100;
const fx3 = (n) => Math.round(n * 1000) / 1000;
function round2(n) { return fx2(n); }
function round3(n) { return fx3(n); }

// ── 원근 스케일 — 위(학교)는 작고 아래(내 집)는 크다 ────────────────────
//   · 키 = 지도 높이 대비 % (v2.0.0 확대 5.8% ~ 7.7%) → 건물에 그려진 문 높이의 ~100~145% 수준(아기자기한 아바타)
//   · 너비(% of 무대 가로) = 키% × (지도 세로/가로) ÷ 스프라이트 비율(46/32)
export const TOWN_CHAR_TOP_Y = 15;
export const TOWN_CHAR_BOTTOM_Y = 92;
// 🧍 v2.0.0 아바타 확대 (성헌님 실폰 피드백 "아바타가 이쁘긴 이쁜데 조금 사이즈를 키우면 괜찮을 것 같은데")
//   · 기존 4.1%~5.45% → 5.8%~7.7% (약 1.4배) · y 원근 스케일·발밑 타원 그림자 scaleX·y 깊이 정렬은 그대로 연동
//   · 따라오는 강아지도 주인 너비에 비례해 함께 커진다(pet.js PET_FRAME_SCALE 0.86→0.92)
export const TOWN_CHAR_H_TOP = 5.8;
export const TOWN_CHAR_H_BOTTOM = 7.7;
export const TOWN_SPRITE_ASPECT = 46 / 32;

export function townCharHeightPct(y) {
  const yy = Number.isFinite(Number(y)) ? Number(y) : 60;
  const k = Math.max(0, Math.min(1, (yy - TOWN_CHAR_TOP_Y) / (TOWN_CHAR_BOTTOM_Y - TOWN_CHAR_TOP_Y)));
  return round2(TOWN_CHAR_H_TOP + (TOWN_CHAR_H_BOTTOM - TOWN_CHAR_H_TOP) * k);
}

export function townPerspectiveScale(y) {
  return round3(townCharHeightPct(y) / TOWN_CHAR_H_BOTTOM);
}

// 무대 가로 % 단위의 캐릭터 너비
export function townCharWidthPct(y) {
  return round2((townCharHeightPct(y) * (1 / TOWN_ASPECT)) / TOWN_SPRITE_ASPECT);
}

export function townZFor(y) {
  const yy = Number.isFinite(Number(y)) ? Number(y) : 60;
  return TOWN_Z_BASE + Math.round(yy * 10);
}

// ── 이동 가능 구역 — 건물 지붕·벽·분수대·나무 위를 둥둥 밟고 지나가지 않게 ──────
//   · rect   : x1,y1 ~ x2,y2 (지도 % · y1 < y2)
//   · circle : 중심 x,y 와 반지름 r (세로 % 자 · 가로는 TOWN_ASPECT 로 보정해 잰다)
//   · margin : 캐릭터 반폭 보정(세로 % 자) — 벽에 몸이 살짝 겹치지 않게 부풀린다
export const TOWN_CHAR_MARGIN = 0.6;

// 🛠️ v2.3.1 — 오클루더(분수대·나무) '가림 예약 칸'
//   · 아바타 스프라이트 프레임(128×184px) 중 실제 몸(불투명 픽셀)은 가로 16~111px(≈72% · 좌우 36%씩) · 세로 4~183px(≈98%)
//   · 발끝이 y 일 때 몸 상자 = x ± (0.36 × townCharWidthPct(y)) · y-0.98h ~ y
//   · 발끝 y < 오클루더 baseY 이면 오클루더(z = townZFor(baseY))가 아바타(z = townZFor(y))보다 위에 그려진다
//     → 그때 몸 상자가 solid 실루엣과 1픽션이라도 겹치면 몸이 가려진다(실폰 스크린샷: 분수대 옆에서 머리카락 꼭대기만 보임)
//     → 그래서 실루엣을 몸 크기만큼 부풀린 상자를 충돌 블록으로 넣어, 아바타가 가려지는 자리에는 아예 설 수 없게 한다
//   · 상자 범위 계산은 범위 안에서 가장 큰 몸(아래쪽일수록 크다) 기준 — 실제 가려지는 자리를 모두 덮는 보수적 상자다
export const TOWN_BODY_W_RATIO = 0.72; // 스프라이트 프레임 가로 중 몸(불투명 픽셀) 비율

export function townCharBodyBox(x, y) {
  const yy = Number.isFinite(Number(y)) ? Number(y) : 60;
  const half = (townCharWidthPct(yy) * TOWN_BODY_W_RATIO) / 2;
  const height = townCharHeightPct(yy) * 0.98;
  return { x1: round2(x - half), x2: round2(x + half), y1: round2(yy - height), y2: round2(yy) };
}

export function townOccluderReserve(occluders = TOWN_OCCLUDERS) {
  const out = [];
  for (const o of occluders || []) {
    if (!o || !Number.isFinite(Number(o.baseY))) continue;
    const baseY = Number(o.baseY);
    const rects = Array.isArray(o.solid) && o.solid.length
      ? o.solid
      : [o.box && { x1: o.box.left, y1: o.box.top, x2: o.box.left + o.box.w, y2: o.box.top + o.box.h }].filter(Boolean);
    rects.forEach((r, i) => {
      if (!r) return;
      const ry1 = Number(r.y1);
      const ry2 = Number(r.y2);
      const rx1 = Number(r.x1);
      const rx2 = Number(r.x2);
      if (![ry1, ry2, rx1, rx2].every(Number.isFinite) || ry1 >= baseY) return;
      // 이 실루엣에 몸이 닿을 수 있는 발끝 y 구간(ry1 ~ baseY)에서 가장 큰 몸 폭·키
      let half = 0;
      for (let yy = Math.max(0, ry1); yy <= baseY + 0.001; yy += 1) {
        half = Math.max(half, (townCharWidthPct(yy) * TOWN_BODY_W_RATIO) / 2);
      }
      const maxHeight = townCharHeightPct(Math.min(baseY, 92)) * 0.98;
      out.push({
        id: `occl-${o.id}-${i + 1}`,
        kind: 'rect',
        occluder: o.id,
        x1: round2(rx1 - half),
        y1: round2(ry1),
        x2: round2(rx2 + half),
        y2: round2(Math.min(baseY, ry2 + maxHeight)),
      });
    });
  }
  return out;
}

export const TOWN_OCCLUDER_BLOCKS = townOccluderReserve(TOWN_OCCLUDERS);

export const TOWN_BLOCKS = [
  // 건물 6곳 — 문 앞(트리거)까지는 다가갈 수 있고, 건물 안쪽(위)으로는 못 올라간다
  { id: 'school', kind: 'rect', x1: 26, y1: 0, x2: 62, y2: 33.2 },
  { id: 'conv', kind: 'rect', x1: 7, y1: 22, x2: 33.5, y2: 43.4 },
  { id: 'hospital', kind: 'rect', x1: 69, y1: 20, x2: 96, y2: 45.8 },
  { id: 'cafe', kind: 'rect', x1: 8, y1: 50.5, x2: 32, y2: 65.5 },
  { id: 'bank', kind: 'rect', x1: 68.2, y1: 49.5, x2: 96, y2: 68.8 },
  { id: 'home', kind: 'rect', x1: 33.5, y1: 69, x2: 65.5, y2: 85.5 },
  // 🐶🛍️ v1.3.0 강아지샵·소품가게 미니 건물 2곳(지도 위 오른쪽/왼쪽 빈 터) — 건물 안(위)으로는 못 올라간다
  { id: 'petshop', kind: 'rect', x1: 3.5, y1: 86.2, x2: 20.5, y2: 99.6 },
  { id: 'propstore', kind: 'rect', x1: 76.5, y1: 0, x2: 97.5, y2: 15.8 },
  // 광장 한가운데 분수대(둥근 물동이) — 뒤로 돌아갈 수는 있지만 통과는 못 한다
  { id: 'fountain', kind: 'ellipse', x: 51, y: 49.8, rx: 9.0, ry: 4.0 },
  // 큰 벚꽃 나무 · 벤치 (발밑 충돌)
  //   v1.3.1 — 나무는 둥치만 막는다(집 앞 나무 tree-home-trunk 와 같은 방식 · r 2.2).
  //   v1.3.0까지 r 4.6 으로 나무 꼭대기 전체를 막아, 학교 오른쪽 벽(블록 x2 62)과 나무 사이 통로가 0.3% 밖에 남지 않아
  //   소품가게(오른쪽 위)로 걸어 올라가는 길이 사실상 막혀 있었다 → 둥치 기준으로 줄여 학교 오른쪽 ~ 병원 왼쪽 사잇길(x 63~68)을 연다.
  { id: 'tree-school-r', kind: 'circle', x: 70, y: 22.5, r: 2.2 },
  { id: 'tree-conv-l', kind: 'circle', x: 5, y: 33, r: 4.6 },
  { id: 'tree-cafe-l', kind: 'circle', x: 4.5, y: 55, r: 4.2 },
  { id: 'tree-hospital-r', kind: 'circle', x: 92, y: 40.5, r: 4.2 },
  { id: 'tree-home-trunk', kind: 'circle', x: 78.5, y: 89.4, r: 1.5 },
  { id: 'bench-plaza', kind: 'rect', x1: 55.5, y1: 37.5, x2: 65, y2: 42.5 },
  { id: 'bench-bank', kind: 'rect', x1: 80.5, y1: 70, x2: 93, y2: 76.5 },
  // 🛠️ v2.3.1 오클루더(분수대·집 앞 벚꽃나무) 가림 예약 칸 — 아바타 몸이 오클루더 그림에 가려지는 자리 금지
  //   · 홍대·남산·경복궁에는 오클루더가 없다(각 구역 블록 HONGDAE_/NAMSAN_/GYEONGBOK_BLOCKS 는 그대로)
  ...TOWN_OCCLUDER_BLOCKS,
];

// 🚇 v2.0.0 홍대 동네 — 같은 지도(768×1024 · 3:4) 기준 충돌 블록
//   · 건물 5곳(옷가게·K-팝 굿샵·떡볶이 식당·미용실·홍대입구역) + 버스킹 무대(둥근 단상)
//   · 건물 앞 문(portal.front)은 모두 블록 밖 · 출구(portal.exit)도 블록 밖 · BFS 도달 검증
//   · 미용실 아래 ~ 지하철 위 사이(y 65~69)와 지하철 오른쪽(x 68~95)에 걸어 다니는 길을 남긴다
export const HONGDAE_BLOCKS = [
  { id: 'hdclothes', kind: 'rect', x1: 37.5, y1: 10, x2: 66.5, y2: 31.5 },
  { id: 'hdkpop', kind: 'rect', x1: 7, y1: 24.5, x2: 35, y2: 45.5 },
  { id: 'hdtteok', kind: 'rect', x1: 66, y1: 26, x2: 96.5, y2: 46 },
  { id: 'hdsalon', kind: 'rect', x1: 6, y1: 49.5, x2: 35, y2: 64.5 },
  { id: 'hdsubway', kind: 'rect', x1: 28, y1: 69.5, x2: 66, y2: 86.5 },
  { id: 'hdbusking-stage', kind: 'ellipse', x: 85.5, y: 59.5, rx: 10, ry: 4.5 },
  // 🚇 v2.2.0 홍대 랜드마크 — 왼쪽 아래 9번출구 스타일 아치(빨간 벽돌 기둥) 안으로는 못 걸어 들어간다
  { id: 'hongdae-arch', kind: 'rect', x1: 8, y1: 80.5, x2: 39.5, y2: 99.9 },
];

// 🗼 v2.2.0 남산 동네 — 같은 지도(768×1024 · 3:4) 기준 충돌 블록
//   · 건물 5곳(타워·팔각정·돈가스·기념품샵·케이블카) + 광장 화단·벤치·나무 둥치
//   · 문 앞(front)은 모두 블록 밖 · 출구(exit)는 포털 반경 밖 · BFS 도달 검증(qa-gate/mini-seoul-v220-tests.mjs)
export const NAMSAN_BLOCKS = [
  { id: 'namsan-tower', kind: 'rect', x1: 33, y1: 30, x2: 52, y2: 39.5 },
  { id: 'namsan-pavilion', kind: 'rect', x1: 58, y1: 26, x2: 75.5, y2: 44 },
  { id: 'namsan-dongas', kind: 'rect', x1: 62, y1: 52, x2: 95, y2: 69.5 },
  { id: 'namsan-gift', kind: 'rect', x1: 43, y1: 53.5, x2: 59.5, y2: 66.5 },
  { id: 'namsan-cablecar', kind: 'rect', x1: 3, y1: 59, x2: 24.5, y2: 71.5 },
  { id: 'ns-flowerbed', kind: 'ellipse', x: 50, y: 80, rx: 5.5, ry: 2.6 },
  { id: 'ns-bench-plaza', kind: 'rect', x1: 53.5, y1: 83.5, x2: 62, y2: 87.5 },
  { id: 'ns-tree-maple', kind: 'circle', x: 8, y: 48.5, r: 2.4 },
  { id: 'ns-tree-mid', kind: 'circle', x: 38.5, y: 56.5, r: 2.2 },
  { id: 'ns-tree-hill-l', kind: 'circle', x: 26, y: 37, r: 2.5 },
  { id: 'ns-tree-hill-r', kind: 'circle', x: 54, y: 32.5, r: 2.3 },
];

// 🏯 v2.2.0 경복궁 동네 — 같은 지도(768×1024 · 3:4) 기준 충돌 블록
//   · 궁궐 5곳(근정전·한복방·찻집·한과방·광화문) + 수문장 초소·연못·나무
//   · 문 앞(front)은 모두 블록 밖 · 출구(exit)는 포털 반경 밖 · BFS 도달 검증
export const GYEONGBOK_BLOCKS = [
  { id: 'gb-geunjeongjeon', kind: 'rect', x1: 30, y1: 7, x2: 68, y2: 38 },
  { id: 'gb-hanbok', kind: 'rect', x1: 3, y1: 31, x2: 24.5, y2: 47.5 },
  { id: 'gb-teahouse', kind: 'rect', x1: 24, y1: 45, x2: 42, y2: 58.5 },
  { id: 'gb-hangwa', kind: 'rect', x1: 2, y1: 51, x2: 27, y2: 67.5 },
  { id: 'gb-photo-gate', kind: 'rect', x1: 45, y1: 56, x2: 80.5, y2: 91 },
  { id: 'gb-guardpost', kind: 'rect', x1: 40.5, y1: 87, x2: 47, y2: 94.5 },
  { id: 'gb-guard-figure', kind: 'circle', x: 48.5, y: 91.8, r: 1.5 },
  { id: 'gb-pond', kind: 'ellipse', x: 79, y: 42, rx: 19, ry: 8.5 },
  { id: 'gb-pine-r', kind: 'circle', x: 78, y: 24.5, r: 2.4 },
  { id: 'gb-tree-right', kind: 'circle', x: 92, y: 27, r: 2.6 },
  { id: 'gb-tree-hall-l', kind: 'circle', x: 27, y: 17, r: 2.6 },
  { id: 'gb-tree-bottom-l', kind: 'circle', x: 5, y: 79, r: 3.2 },
  { id: 'gb-pine-bottom-l', kind: 'circle', x: 14, y: 87, r: 2.2 },
];

export function pointBlocked(x, y, blocks = TOWN_BLOCKS, margin = 0) {
  const px = Number(x);
  const py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return true;
  const m = Math.max(0, Number(margin) || 0);
  const mx = m / TOWN_ASPECT; // 세로 % 자 보정을 가로 % 로
  for (const b of blocks) {
    if (!b) continue;
    if (b.kind === 'circle') {
      if (Math.hypot((px - b.x) * TOWN_ASPECT, py - b.y) <= b.r + m) return true;
    } else if (b.kind === 'ellipse') {
      const dx = ((px - b.x) * TOWN_ASPECT) / (b.rx * TOWN_ASPECT + m);
      const dy = (py - b.y) / (b.ry + m);
      if (dx * dx + dy * dy <= 1) return true;
    } else if (px >= b.x1 - mx && px <= b.x2 + mx && py >= b.y1 - m && py <= b.y2 + m) {
      return true;
    }
  }
  return false;
}

// 이번 프레임에 to 로 가려 할 때 — 막히면 벽을 따라 미끄러지도록 x만 / y만 순서로 시도한다
export function resolveTownMove(from, to, opts = {}) {
  const bounds = opts.bounds || TOWN_BOUNDS;
  const blocks = opts.blocks || TOWN_BLOCKS;
  const margin = opts.margin == null ? TOWN_CHAR_MARGIN : Number(opts.margin) || 0;
  const fx = Number(from && from.x);
  const fy = Number(from && from.y);
  const start = clampTownPos(fx, fy, bounds);
  const tx = Number(to && to.x);
  const ty = Number(to && to.y);
  const full = clampTownPos(tx, ty, bounds);
  if (!pointBlocked(full.x, full.y, blocks, margin)) return { ...full, blocked: false, slid: false };
  const onlyX = clampTownPos(tx, start.y, bounds);
  if (!pointBlocked(onlyX.x, onlyX.y, blocks, margin)) return { ...onlyX, blocked: true, slid: true };
  const onlyY = clampTownPos(start.x, ty, bounds);
  if (!pointBlocked(onlyY.x, onlyY.y, blocks, margin)) return { ...onlyY, blocked: true, slid: true };
  return { ...start, blocked: true, slid: false };
}

const round1 = (n) => Math.round(n * 10) / 10;

// 말한/쓴 한국어를 비교하기 좋게 정리 — 소문자, 공백·문장부호 제거
export function normalizeKorean(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[\s.,!?~'"“”‘’·…\-_/\\()[\]{}:;]/g, '')
    .trim();
}

// v1.2.1 — 깐깐한 채점 기준 (₩0 · 무료 · 서버 0)
//   · 모범 문장과의 글자 일치율이 이 값 이상이어야 통과 (+15🍚)
//   · 마이크 인식 신뢰도(Web Speech API confidence · 0~1)가 실제 숫자(> 0)로 들어온 경우에만 이 값 이상이어야 통과
//     (미지원 기기·텍스트 입력은 신뢰도 검사를 건너뛴다)
export const TOWN_PASS_SCORE = 75;
export const TOWN_MIN_CONFIDENCE = 0.55;

// 글자 편집거리(Levenshtein) — 두 문자열을 같게 만드는 최소 편집(넣기·빼기·바꾸기) 횟수
export function levenshtein(a, b) {
  const s = String(a ?? '');
  const t = String(b ?? '');
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  let prev = new Array(t.length + 1);
  for (let j = 0; j <= t.length; j += 1) prev[j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    const cur = new Array(t.length + 1);
    cur[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[t.length];
}

// 정리한(공백·문장부호 제거) 두 말의 글자 일치율 0~100 정수 %
export function textSimilarity(a, b) {
  const x = normalizeKorean(a);
  const y = normalizeKorean(b);
  const maxLen = Math.max(x.length, y.length);
  if (!maxLen) return 0;
  const d = levenshtein(x, y);
  return Math.max(0, Math.min(100, Math.round((1 - d / maxLen) * 100)));
}

// 롤플레잉 채점 (v1.2.1 깐깐 개편) — scenario.rules = [ 규칙, 규칙, ... ] · 규칙 = [ 키워드그룹, ... ]
//   · 통과(ok: true, +15🍚)는 아래를 모두 만족해야 한다:
//       1) rules 핵심 표현 충족 — 규칙 하나의 모든 키워드그룹이 (그룹 안 아무 낱말이나) 말한 문장에 들어 있을 것
//       2) 모범 문장(scenario.model)과의 글자 일치율 >= TOWN_PASS_SCORE(75%)
//          단, 포장·매장처럼 정반대 정상 표현이 있는 상황은 choices 의 정답 문장·scenario.altModels 도 비교해 최고 일치율을 쓴다
//       3) opts.confidence(Web Speech API 인식 신뢰도 · 0~1)가 실제 숫자(> 0)면 >= TOWN_MIN_CONFIDENCE(0.55)
//   · reason: 'empty'(빈 말) · 'wrong'(오답·낮은 일치율 → -5🍚) · 'unclear'(신뢰도만 낮음 → -0🍚 재도전) · 'ok'(정답)
//   · 반환값: { ok, reason, matched, total, said, score(0~100 정수 %), rulesOk, confidencePct(있을 때만) }
export function judgeReply(scenario, text, opts) {
  const said = normalizeKorean(text);
  const rules = scenario && Array.isArray(scenario.rules) ? scenario.rules : [];
  // confidence — 숫자로 바로 넘기거나 { confidence } 객체로 넘길 수 있다
  const rawConf = typeof opts === 'number' ? opts : opts && typeof opts === 'object' ? opts.confidence : undefined;
  const conf = Number(rawConf);
  const hasConf = rawConf !== null && rawConf !== undefined && rawConf !== '' && Number.isFinite(conf) && conf > 0;
  const confidencePct = hasConf ? Math.round(Math.max(0, Math.min(1, conf)) * 100) : undefined;
  const withConf = hasConf ? { confidencePct } : {};

  if (!said) return { ok: false, reason: 'empty', matched: 0, total: 1, said, score: 0, rulesOk: false, ...withConf };

  // 비교할 정상 문장들 — 모범 문장 + 대체 정상 문장(altModels) + 보기 중 정답 문장
  const candidates = [];
  const addCand = (s) => {
    const v = normalizeKorean(s);
    if (v && !candidates.includes(v)) candidates.push(v);
  };
  if (scenario && scenario.model) addCand(scenario.model);
  if (scenario && Array.isArray(scenario.altModels)) scenario.altModels.forEach(addCand);
  if (scenario && Array.isArray(scenario.choices)) scenario.choices.forEach((c) => c && c.ok && addCand(c.text));
  let score = 0;
  for (const cand of candidates) {
    const d = levenshtein(said, cand);
    const pct = Math.round((1 - d / Math.max(said.length, cand.length)) * 100);
    if (pct > score) score = pct;
    if (score >= 100) break;
  }
  score = Math.max(0, Math.min(100, score));

  // rules 핵심 표현 검사 — 규칙 하나를 모두 채우면 충족
  let best = { matched: 0, total: 1 };
  let rulesOk = false;
  for (const rule of rules) {
    const groups = Array.isArray(rule) ? rule.filter((g) => Array.isArray(g) && g.length) : [];
    if (!groups.length) continue;
    const total = groups.length;
    let matched = 0;
    for (const group of groups) {
      if (group.some((k) => { const key = normalizeKorean(k); return key && said.includes(key); })) matched += 1;
    }
    if (matched === total) {
      rulesOk = true;
      best = { matched, total };
      break;
    }
    if (matched / total > best.matched / best.total) best = { matched, total };
  }

  const base = { matched: best.matched, total: best.total, said, score, rulesOk, ...withConf };
  if (!rulesOk || score < TOWN_PASS_SCORE) return { ...base, ok: false, reason: 'wrong' };
  if (hasConf && conf < TOWN_MIN_CONFIDENCE) return { ...base, ok: false, reason: 'unclear' };
  return { ...base, ok: true, reason: 'ok' };
}

// 마을 지도 안으로 보정 (가장자리 밖으로 못 나간다)
export function clampTownPos(x, y, bounds = TOWN_BOUNDS) {
  const nx = Number.isFinite(Number(x)) ? Number(x) : 50;
  const ny = Number.isFinite(Number(y)) ? Number(y) : 90;
  return {
    x: round1(Math.max(bounds.minX, Math.min(bounds.maxX, nx))),
    y: round1(Math.max(bounds.minY, Math.min(bounds.maxY, ny))),
  };
}

// 포털 문 앞까지의 거리 (지도 % · 가로를 세로 자로 보정)
export function portalDistance(portal, x, y) {
  if (!portal) return Infinity;
  return Math.hypot((Number(x) - portal.x) * TOWN_ASPECT, Number(y) - portal.y);
}

// 반경 안에 있는 가장 가까운 포털 (없으면 null)
export function nearestPortal(x, y, portals = TOWN_PORTALS) {
  let best = null;
  let bestD = Infinity;
  for (const p of portals) {
    const d = portalDistance(p, x, y);
    if (d <= p.r && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// 바닥을 톡 쳤을 때 — 목표 지점까지 이번 프레임에 걷는 거리(step)만큼 다가간다
export function stepToward(from, to, step) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const s = Math.max(0, Number(step) || 0);
  if (dist <= Math.max(0.15, s)) return { x: round1(to.x), y: round1(to.y), arrived: true };
  const k = s / dist;
  return { x: round1(from.x + dx * k), y: round1(from.y + dy * k), arrived: false };
}

// 조이스틱·방향키 한쪽이라도 눌렸는지 → 화면 기준 방향 벡터(길이 0~1)
export function combineVector(joy, key) {
  const jx = Number(joy?.x) || 0;
  const jy = Number(joy?.y) || 0;
  if (Math.hypot(jx, jy) > 0.01) return { x: jx, y: jy };
  const kx = Number(key?.x) || 0;
  const ky = Number(key?.y) || 0;
  const len = Math.hypot(kx, ky);
  if (len < 0.01) return { x: 0, y: 0 };
  return { x: kx / len, y: ky / len };
}

// 한국어 음성(ko-KR) 고르기 — 기기에 설치된 한국어 음성을 우선 선택한다
//   · ko-KR/ko_KR 정확 일치 + 로컬 음성(localService) → Google 한국 음성 → 아무 ko-KR → ko
//   · 음성 목록이 비어 있으면 null (호출한 쪽이 voiceschanged 를 잠깐 기다린다)
export function pickKoreanVoice(voices) {
  const list = Array.isArray(voices) ? voices.filter(Boolean) : [];
  if (!list.length) return null;
  const ko = list.filter((v) => /^ko([-_]|$)/i.test(String(v.lang || '')));
  if (!ko.length) return null;
  const exact = ko.filter((v) => /^ko[-_]KR/i.test(String(v.lang || '')));
  return (
    exact.find((v) => v.localService && /google|yuna|sunhi|heami/i.test(String(v.name || ''))) ||
    exact.find((v) => /google/i.test(String(v.name || ''))) ||
    exact.find((v) => v.localService) ||
    exact[0] ||
    ko.find((v) => v.localService) ||
    ko[0]
  );
}

// 📱 v2.3.3 iOS Safari·WKWebView(WhatsApp 인앱 포함) 듣기(TTS) 묵음 수리
//   · iOS WebKit(Safari·Chrome·Firefox·인앱 전부 같은 엔진)은 '사용자 탭(제스처) 안, 같은 틱'에 speak() 를 불러야 소리를 낸다
//     — setTimeout(70ms) 이나 voiceschanged 대기(최대 400ms) 뒤에 부르면 제스처가 끊겨 에러도 없이 조용히 묵음
//     (2027-01-02 23:58 KST iPhone iOS 18.7 Safari 제보: "미니 서울에서 듣기를 눌러도 소리가 안 나요")
//   · v2.2.0 의 70ms 지연이 안드로이드 크롬 묵음을 살린 대신 iOS 를 묵음으로 만든 회귀 — iOS 는 지연 0 · voiceschanged 대기 0 으로 그 자리에서 말한다
//   · Android Chrome·PC 는 v2.2.0 수리 그대로(cancel 직후 같은 틱 speak 은 바로 취소되므로 70ms 뒤 발화 · voiceschanged 대기)
export function isIosSpeechBrowser(win) {
  try {
    const nav = win && win.navigator ? win.navigator : null;
    if (!nav) return false;
    const ua = String(nav.userAgent || '');
    if (/iP(hone|ad|od)/i.test(ua)) return true; // iPhone·iPad·iPod — iOS 의 모든 브라우저·인앱은 같은 WebKit
    if (/Macintosh/i.test(ua) && Number(nav.maxTouchPoints) > 1) return true; // iPadOS 13+ (데스크톱 UA + 터치)
    return false;
  } catch {
    return false;
  }
}

// 🔊 v2.2.0 듣기(TTS) 수리 — 안드로이드 크롬·웹뷰에서 NPC·직원 말이 묵음이 되던 문제
//   · mp3 유료/서버 TTS 없이 브라우저 내장 speechSynthesis 만 사용(₩0 · 서버 0)
//   · ① cancel() 직후 같은 틱에 speak() 하면 안드로이드 크롬이 새 발화를 바로 취소해 묵음 → 70ms 뒤에 말한다 (iOS 는 제외 · v2.3.3)
//   · ② ko-KR/ko_KR 음성을 골라 u.voice 에 꽂는다 (getVoices 가 비면 voiceschanged 1회 + 400ms 대기 — iOS 는 대기하지 않는다)
//   · ③ speechSynthesis.paused 면 resume() · 발화 참조를 window.__townLastUtterance 에 붙들어 GC 로 끊기지 않게
//   · ④ 음성이 아예 없거나 오류면 조용히 삼키지 않고 "기기 한국어 음성(TTS)이 꺼져 있어요" 안내를 보낸다
//     (window 이벤트 kcf-tts-notice → TownPage 토스트 · opts.onNotice 로도 받을 수 있다)
export const TOWN_TTS_NOTICE = '기기 한국어 음성(TTS)이 꺼져 있어요';
const TOWN_TTS_DELAY_MS = 70;
const TOWN_TTS_IOS_RETRY_MS = 450;
let townTtsSeq = 0;

function townTtsNotify(opts, msg) {
  try {
    if (opts && typeof opts.onNotice === 'function') {
      opts.onNotice(msg);
      return;
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof window.CustomEvent === 'function') {
      window.dispatchEvent(new window.CustomEvent('kcf-tts-notice', { detail: msg }));
    }
  } catch {
    /* noop */
  }
}

export function speakKorean(text, rate = 1, opts = {}) {
  try {
    if (typeof window === 'undefined') return false;
    const value = String(text ?? '').trim();
    if (!value) return false;
    const synth = window.speechSynthesis;
    const Ctor = window.SpeechSynthesisUtterance || (typeof SpeechSynthesisUtterance !== 'undefined' ? SpeechSynthesisUtterance : null);
    if (!synth || typeof synth.speak !== 'function' || !Ctor) {
      townTtsNotify(opts, TOWN_TTS_NOTICE);
      return false;
    }
    const seq = (townTtsSeq += 1);
    const safeRate = Math.max(0.5, Math.min(1.5, Number(rate) || 1));
    const ios = isIosSpeechBrowser(window);
    // ③ 멈춰(paused) 있으면 먼저 깨운다
    try {
      if (synth.paused && typeof synth.resume === 'function') synth.resume();
    } catch {
      /* noop */
    }
    // 이전에 말하던 것을 끊는다 — 새 발화는 잠깐 뒤에 말한다(안드로이드 크롬 묵음 방지)
    //   · iOS: 말하고 있었을 때만 cancel — 쉬고 있을 때 cancel+speak 을 겹치면 새 발화가 버려지는 WebKit 버그(191745)를 피한다
    try {
      if (ios) {
        if ((synth.speaking || synth.pending) && typeof synth.cancel === 'function') synth.cancel();
      } else if (typeof synth.cancel === 'function') {
        synth.cancel();
      }
    } catch {
      /* noop */
    }

    const buildAndSpeak = () => {
      if (seq !== townTtsSeq) return;
      try {
        const u = new Ctor(value);
        u.lang = 'ko-KR';
        u.rate = safeRate;
        const voices = typeof synth.getVoices === 'function' ? synth.getVoices() || [] : [];
        const voice = pickKoreanVoice(voices);
        if (voice) {
          try {
            u.voice = voice;
          } catch {
            /* noop */
          }
        }
        let spoke = false;
        let failed = false;
        u.onstart = () => {
          spoke = true;
        };
        u.onerror = (ev) => {
          const code = ev && ev.error ? String(ev.error) : '';
          if (code === 'canceled' || code === 'interrupted') return; // 다음 발화로 바꿀 때 나는 정상 신호
          failed = true;
          if (seq === townTtsSeq && !voice) townTtsNotify(opts, TOWN_TTS_NOTICE);
        };
        // ③ 크롬이 발화 객체를 GC 로 끊지 않게 전역에 참조를 붙들어 둔다
        window.__townLastUtterance = u;
        try {
          if (synth.paused && typeof synth.resume === 'function') synth.resume();
        } catch {
          /* noop */
        }
        synth.speak(u);
        // 📱 iOS: 제스처 안에서 부른 첫 발화가 조용히 버려졌으면(제스처 세션은 이미 열림) 450ms 뒤 한 번만 다시 말해 본다
        if (ios && typeof setTimeout === 'function') {
          setTimeout(() => {
            if (seq !== townTtsSeq || spoke || failed) return;
            try {
              synth.speak(u);
            } catch {
              /* noop */
            }
          }, TOWN_TTS_IOS_RETRY_MS);
        }
        // ④ 음성 목록이 비어 있고(기기에 한국어 음성 없음 의심) 시작 신호도 없으면 안내를 띄운다
        if (!voice && !voices.length && typeof setTimeout === 'function') {
          setTimeout(() => {
            if (seq === townTtsSeq && !spoke && !failed) townTtsNotify(opts, TOWN_TTS_NOTICE);
          }, 1500);
        }
      } catch {
        townTtsNotify(opts, TOWN_TTS_NOTICE);
      }
    };

    // 📱 iOS 는 지연 0(제스처 안 같은 틱에 speak) · 그 외는 cancel 직후 묵음 방지 70ms
    const delay = ios ? 0 : (opts && opts.delay != null ? Math.max(0, Number(opts.delay) || 0) : TOWN_TTS_DELAY_MS);
    const start = () => {
      const voices = typeof synth.getVoices === 'function' ? synth.getVoices() || [] : [];
      // ② (비-iOS) 음성 목록이 아직 안 실렸으면 voiceschanged 한 번만 기다린다(최대 400ms)
      //    iOS 는 기다리면 제스처가 끊겨 묵음 → 목록이 비어 있어도 u.lang='ko-KR' 로 그 자리에서 말한다
      if (!ios && !voices.length && typeof synth.addEventListener === 'function') {
        let done = false;
        const go = () => {
          if (done) return;
          done = true;
          try {
            synth.removeEventListener('voiceschanged', go);
          } catch {
            /* noop */
          }
          buildAndSpeak();
        };
        try {
          synth.addEventListener('voiceschanged', go);
        } catch {
          /* noop */
        }
        setTimeout(go, 400);
      } else {
        buildAndSpeak();
      }
    };
    if (delay === 0) start();
    else setTimeout(start, delay);
    return true;
  } catch {
    townTtsNotify(opts, TOWN_TTS_NOTICE);
    return false;
  }
}

// 음성 인식 지원 여부 (Web Speech API · 무료)
export function micSupported() {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}
