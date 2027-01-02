// 🎤 미니 서울 v2.1.0 — 말로 이동하기(Voice Navigation) 순수 로직 (2027-01-02)
//
// · 100% 무료 · 서버 호출 0 · 유료 API 0 — 음성 인식은 브라우저 내장 Web Speech API(₩0)만 쓰고, 쌀알 보상은 기존 localStorage(kcf_miniroom_v1)에만 저장한다.
// · 공식 랭킹/점수(서버)는 건드리지 않는다 — 기존 🍚 쌀알 분리 원칙 그대로.
// · 브라우저 전역은 함수 안에서만 쓰고, 순수 함수는 Node 테스트에서 그대로 import 한다.
//
//  1) parseTownVoiceCommand(text) — 익선동 8곳 + 홍대 6곳 + 구역 전환(익선동/홍대)을 자연스러운 한국어 문장에서 찾아낸다.
//     · 조사·띄어쓰기·"가자/갈래/데려가 줘/어디야/들어가/먹자/보자" 같은 어미는 그냥 흡수한다(키워드 포함 검사).
//     · 이름/동의어가 길수록 우선하고, 건물(장소)이 구역보다 우선한다 — "홍대 옷가게" → 옷가게, "홍대" → 홍대 구역.
//     · 못 알아들으면 null — 화면에서 "잘 못 들었어요! 예: '서울 카페 가자'" 안내를 띄운다.
//  2) findTownPath(from, to, { blocks }) — 충돌 블록을 피해 걸어가는 BFS 경로(지도 % 좌표 목록). 순간이동 금지!
//  3) rewardVoiceNav(state, today, placeId, emoji, placeName, label) — 말로 처음 도착한 장소마다 +5🍚 (장소별 하루 1회).

import {
  TOWN_PORTALS,
  HONGDAE_PORTALS,
  NAMSAN_PORTALS,
  GYEONGBOK_PORTALS,
  TOWN_PORTAL_MAP,
  HONGDAE_PORTAL_MAP,
  NAMSAN_PORTAL_MAP,
  GYEONGBOK_PORTAL_MAP,
  TOWN_DISTRICT_MAP,
  TOWN_BOUNDS,
} from '../data/townData.js';
import { pointBlocked, TOWN_CHAR_MARGIN } from './town.js';
import { addTownLog } from './miniroom.js';

export const VOICE_REWARD_RICE = 5;
export const VOICE_GOT_MAX = 60;
export const VOICE_UNKNOWN_MESSAGE = "잘 못 들었어요! 예: '서울 카페 가자'";
export const VOICE_LISTEN_EXAMPLE = '서울 카페 가자!';

const portalOf = (id) => TOWN_PORTAL_MAP[id] || HONGDAE_PORTAL_MAP[id] || NAMSAN_PORTAL_MAP[id] || GYEONGBOK_PORTAL_MAP[id] || null;
const districtName = (id) => (TOWN_DISTRICT_MAP[id] && TOWN_DISTRICT_MAP[id].name) || id;
// 모든 구역의 포털을 한 곳에 모은 목록 — 말로 이동 대상
const ALL_PORTALS = [...TOWN_PORTALS, ...HONGDAE_PORTALS, ...NAMSAN_PORTALS, ...GYEONGBOK_PORTALS];

// ── 장소 26곳(익선동 8 + 홍대 6 + 남산 6 + 경복궁 6) — 이름·동의어 ──────
//   · aliases 는 짧은 것부터 길어도 된다 — 가장 긴 키워드가 이긴다.
//   · 한 글자 키워드("집" · "옷" · "역")는 낱말 첫 글자로만 맞춘다("집에 가자" ✓ · "지역" ✗).
const RAW_PLACES = [
  // 익선동 8곳
  { id: 'home', district: 'iksun', aliases: ['내 방', '내방', '미니룸', '집'] },
  { id: 'cafe', district: 'iksun', aliases: ['서울 카페', '카페', '커피'] },
  { id: 'conv', district: 'iksun', aliases: ['편의점', '마트'] },
  { id: 'bank', district: 'iksun', aliases: ['쌀알 은행', '은행'] },
  { id: 'hospital', district: 'iksun', aliases: ['병원', '의사'] },
  { id: 'school', district: 'iksun', aliases: ['학교', '교실'] },
  { id: 'petshop', district: 'iksun', aliases: ['강아지샵', '강아지', '펫샵', '멍멍이'] },
  { id: 'propstore', district: 'iksun', aliases: ['소품가게', '소품', '상점'] },
  // 홍대 6곳
  { id: 'hdclothes', district: 'hongdae', aliases: ['홍대 옷가게', '옷가게', '옷'] },
  { id: 'hdtteok', district: 'hongdae', aliases: ['떡볶이 식당', '떡볶이', '분식'] },
  { id: 'hdkpop', district: 'hongdae', aliases: ['K-팝 굿즈샵', 'K팝 굿즈샵', '케이팝', 'k-pop', 'kpop', 'k팝', '굿즈'] },
  { id: 'hdbusking', district: 'hongdae', aliases: ['버스킹 광장', '버스킹', '공연'] },
  { id: 'hdsalon', district: 'hongdae', aliases: ['미용실', '머리'] },
  { id: 'hdsubway', district: 'hongdae', aliases: ['홍대입구역', '홍대역', '지하철역', '지하철', '역'] },
  // 🗼 남산 6곳 (v2.2.0)
  { id: 'namsan_tower', district: 'namsan', aliases: ['N서울타워', 'N서울 타워', '남산타워', '남산 타워', '서울타워', '서울 타워', '타워', '전망대'] },
  { id: 'namsan_cablecar', district: 'namsan', aliases: ['케이블카', '남산 케이블카', '케이블 카'] },
  { id: 'namsan_lock', district: 'namsan', aliases: ['사랑의 자물쇠', '사랑의자물쇠', '자물쇠', '러브락'] },
  { id: 'namsan_dongas', district: 'namsan', aliases: ['남산 돈가스', '남산돈가스', '돈가스', '돈까스', '돈가스집'] },
  { id: 'namsan_pavilion', district: 'namsan', aliases: ['팔각정 전망대', '팔각정전망대', '팔각정', '정자'] },
  { id: 'namsan_gift', district: 'namsan', aliases: ['타워 기념품샵', '타워 기념품', '기념품샵', '기념품'] },
  // 🏯 경복궁 6곳 (v2.2.0)
  { id: 'gyeongbok_photo', district: 'gyeongbok', aliases: ['광화문 포토존', '광화문포토존', '광화문', '포토존'] },
  { id: 'gyeongbok_geunjeongjeon', district: 'gyeongbok', aliases: ['근정전', '근정전 왕좌'] },
  { id: 'gyeongbok_guard', district: 'gyeongbok', aliases: ['수문장 교대식', '수문장교대식', '수문장', '교대식'] },
  { id: 'gyeongbok_hanbok', district: 'gyeongbok', aliases: ['궁중 한복방', '궁중한복방', '한복방', '한복 대여', '한복대여', '한복'] },
  { id: 'gyeongbok_teahouse', district: 'gyeongbok', aliases: ['전통 찻집', '전통찻집', '찻집', '전통차', '다실'] },
  { id: 'gyeongbok_hangwa', district: 'gyeongbok', aliases: ['궁중 한과방', '궁중한과방', '한과방', '한과', '약과'] },
];

export const VOICE_PLACES = RAW_PLACES.map((p) => {
  const portal = portalOf(p.id);
  return {
    id: p.id,
    district: p.district,
    name: (portal && portal.name) || p.id,
    emoji: (portal && portal.emoji) || '📍',
    aliases: [...p.aliases],
  };
});

// ── 구역 전환(지하철) — "홍대 가자" → 홍대, "남산 가자" → 남산, "경복궁 가자" → 경복궁 ─────
const DISTRICT_EMOJI = { iksun: '🏘️', hongdae: '🎸', namsan: '🗼', gyeongbok: '🏯' };
export const VOICE_DISTRICTS = [
  { id: 'iksun', aliases: ['익선동', '익선'] },
  { id: 'hongdae', aliases: ['홍대', '홍대거리', '홍대앞'] },
  { id: 'namsan', aliases: ['남산', '남산동', '남산공원'] },
  { id: 'gyeongbok', aliases: ['경복궁', '경복궁역', '궁궐', '고궁'] },
].map((d) => ({
  id: d.id,
  name: districtName(d.id),
  emoji: DISTRICT_EMOJI[d.id] || '🚇',
  aliases: [...d.aliases],
}));

// 한글·영문·숫자만 남긴 압축형 — 띄어쓰기·문장부호·조사를 흡수한 포함 검사용
export function compactVoiceText(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^0-9a-z가-힣]/g, '');
}

function voiceTokens(text) {
  return String(text ?? '')
    .toLowerCase()
    .split(/[^0-9a-z가-힣]+/)
    .filter(Boolean);
}

function keywordHits(keyword, compact, tokens) {
  const k = compactVoiceText(keyword);
  if (!k) return false;
  if (k.length >= 2) return compact.includes(k);
  // 한 글자 키워드는 낱말 첫 글자로만 — "집에" ✓ · "지역"(역) ✗
  return tokens.some((t) => t.startsWith(k));
}

// 음성 명령 파서 — 매칭되면 { kind, district, placeId?, name, emoji, keyword }, 못 알아들으면 null
export function parseTownVoiceCommand(text) {
  const compact = compactVoiceText(text);
  if (!compact) return null;
  const tokens = voiceTokens(text);

  let bestPlace = null;
  for (const p of VOICE_PLACES) {
    for (const alias of p.aliases) {
      if (!keywordHits(alias, compact, tokens)) continue;
      const len = compactVoiceText(alias).length;
      if (!bestPlace || len > bestPlace.len) bestPlace = { len, place: p, keyword: alias };
    }
  }
  // 건물 이름이 하나라도 맞으면 구역보다 건물이 우선 — "홍대 옷가게" → 옷가게, "익선동 카페" → 카페
  if (bestPlace) {
    const p = bestPlace.place;
    return {
      kind: 'place',
      district: p.district,
      placeId: p.id,
      name: p.name,
      emoji: p.emoji,
      keyword: bestPlace.keyword,
    };
  }

  let bestDistrict = null;
  for (const d of VOICE_DISTRICTS) {
    for (const alias of d.aliases) {
      if (!keywordHits(alias, compact, tokens)) continue;
      const len = compactVoiceText(alias).length;
      if (!bestDistrict || len > bestDistrict.len) bestDistrict = { len, district: d, keyword: alias };
    }
  }
  if (bestDistrict) {
    const d = bestDistrict.district;
    if (!TOWN_DISTRICT_MAP[d.id] || TOWN_DISTRICT_MAP[d.id].status !== 'open') return null;
    return { kind: 'district', district: d.id, name: d.name, emoji: d.emoji, keyword: bestDistrict.keyword };
  }
  return null;
}

// ── BFS 경로 찾기 — 충돌 블록(건물·분수대·나무)을 피해 문 앞까지 걸어가는 지도 % 좌표 목록 ──
function nearestFreeCell(x, y, bounds, blocks, margin, step) {
  const free = (cx, cy) =>
    cx >= bounds.minX && cx <= bounds.maxX && cy >= bounds.minY && cy <= bounds.maxY && !pointBlocked(cx, cy, blocks, margin);
  if (free(x, y)) return { x, y };
  for (let r = 1; r <= 4; r += 1) {
    for (let dx = -r; dx <= r; dx += 1) {
      for (let dy = -r; dy <= r; dy += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const cx = Math.round((x + dx * step) / step) * step;
        const cy = Math.round((y + dy * step) / step) * step;
        if (free(cx, cy)) return { x: cx, y: cy };
      }
    }
  }
  return null;
}

// 시작(from) → 목표(to, 보통 포털 문 앞 front)까지 걸어갈 경유지 배열. 길이 없으면 null.
export function findTownPath(from, to, opts = {}) {
  const blocks = opts.blocks || [];
  const bounds = opts.bounds || TOWN_BOUNDS;
  const margin = opts.margin == null ? TOWN_CHAR_MARGIN : Number(opts.margin) || 0;
  const step = Math.max(0.5, Number(opts.step) || 1);
  const fx = Number(from && from.x);
  const fy = Number(from && from.y);
  const tx = Number(to && to.x);
  const ty = Number(to && to.y);
  if (![fx, fy, tx, ty].every(Number.isFinite)) return null;
  if (pointBlocked(tx, ty, blocks, margin)) return null;

  const sx = Math.round(Math.max(bounds.minX, Math.min(bounds.maxX, fx)) / step) * step;
  const sy = Math.round(Math.max(bounds.minY, Math.min(bounds.maxY, fy)) / step) * step;
  const start = nearestFreeCell(sx, sy, bounds, blocks, margin, step);
  const gx = Math.round(tx / step) * step;
  const gy = Math.round(ty / step) * step;
  const goal = nearestFreeCell(gx, gy, bounds, blocks, margin, step);
  if (!start || !goal) return null;

  const cols = Math.round((bounds.maxX - bounds.minX) / step) + 1;
  const rows = Math.round((bounds.maxY - bounds.minY) / step) + 1;
  const toIx = (x) => Math.round((x - bounds.minX) / step);
  const toIy = (y) => Math.round((y - bounds.minY) / step);
  const toXY = (ix, iy) => ({ x: Math.round((bounds.minX + ix * step) * 100) / 100, y: Math.round((bounds.minY + iy * step) * 100) / 100 });
  const keyOf = (ix, iy) => iy * cols + ix;
  const freeCache = new Map();
  const cellFree = (ix, iy) => {
    if (ix < 0 || iy < 0 || ix >= cols || iy >= rows) return false;
    const k = keyOf(ix, iy);
    if (freeCache.has(k)) return freeCache.get(k);
    const p = toXY(ix, iy);
    const ok = !pointBlocked(p.x, p.y, blocks, margin);
    freeCache.set(k, ok);
    return ok;
  };

  const sIx = toIx(start.x);
  const sIy = toIy(start.y);
  const gIx = toIx(goal.x);
  const gIy = toIy(goal.y);
  if (!cellFree(sIx, sIy) || !cellFree(gIx, gIy)) return null;

  const prev = new Map();
  const seen = new Set([keyOf(sIx, sIy)]);
  const queue = [[sIx, sIy]];
  let head = 0;
  let found = false;
  while (head < queue.length) {
    const [ix, iy] = queue[head];
    head += 1;
    if (ix === gIx && iy === gIy) {
      found = true;
      break;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx;
      const ny = iy + dy;
      const k = keyOf(nx, ny);
      if (seen.has(k) || !cellFree(nx, ny)) continue;
      seen.add(k);
      prev.set(k, keyOf(ix, iy));
      queue.push([nx, ny]);
    }
  }
  if (!found) return null;

  // 경로 복원(시작 칸 → 목표 칸) — 4방향 격자 칸을 이어 주고, 같은 방향으로 이어진 구간은 한 번에 걷는다.
  //   · 대각선 지름길(문자 그대로 smoothing)은 안 된다: 걷기 좌표가 0.1 단위로 반올림되며 옆으로 조금씩 흘러
  //     분수대·건물 모서리에 걸릴 수 있다. 축에 딱 맞춘 꺾은선(수평·수직)이면 흔들림 없이 그대로 걸어간다.
  const cells = [];
  let cur = keyOf(gIx, gIy);
  const startKey = keyOf(sIx, sIy);
  while (cur !== undefined) {
    const ix = cur % cols;
    const iy = Math.floor(cur / cols);
    cells.push(toXY(ix, iy));
    if (cur === startKey) break;
    cur = prev.get(cur);
  }
  cells.reverse();
  const dirOf = (a, b) => `${Math.sign(b.x - a.x)},${Math.sign(b.y - a.y)}`;
  const corners = [cells[0]];
  let lastDir = null;
  for (let k = 1; k < cells.length; k += 1) {
    const d = dirOf(cells[k - 1], cells[k]);
    if (lastDir === null) lastDir = d;
    else if (d !== lastDir) {
      corners.push(cells[k - 1]);
      lastDir = d;
    }
  }
  if (cells.length > 1) corners.push(cells[cells.length - 1]);
  const exactGoal = { x: Math.round(tx * 100) / 100, y: Math.round(ty * 100) / 100 };
  const last = corners[corners.length - 1];
  if (Math.hypot(last.x - exactGoal.x, last.y - exactGoal.y) > 0.01) corners.push(exactGoal);
  return corners;
}

// ── 🍚 말로 이동 보너스 — 장소별 하루 1회 +5 (localStorage kcf_miniroom_v1 의 voiceNav 에만 저장) ──
export function voiceKey(placeId) {
  return String(placeId || '');
}

export function voiceStatus(state, today) {
  const vn = state && state.voiceNav && typeof state.voiceNav === 'object' ? state.voiceNav : null;
  const day = today || '';
  const got = vn && vn.day === day && Array.isArray(vn.got) ? vn.got : [];
  return { day, got: [...got] };
}

export function voiceRewarded(state, today, placeId) {
  return voiceStatus(state, today).got.includes(voiceKey(placeId));
}

export function rewardVoiceNav(state, today, placeId, emoji, placeName, label) {
  const key = voiceKey(placeId);
  if (!key) return { ok: false, reason: 'nokey', amount: 0, state };
  const cur = voiceStatus(state, today);
  if (cur.got.includes(key)) return { ok: false, reason: 'done', amount: 0, state };
  if (!today) return { ok: false, reason: 'nodate', amount: 0, state };
  const add = VOICE_REWARD_RICE;
  const base = {
    ...state,
    rice: Math.max(0, Math.floor(Number(state.rice) || 0)) + add,
    lifetime: Math.max(0, Math.floor(Number(state.lifetime) || 0)) + add,
  };
  const got = [...cur.got, key].slice(-VOICE_GOT_MAX);
  const withLog = addTownLog(base, {
    kind: 'gain',
    amount: add,
    emoji: emoji || '🎤',
    place: placeName || '',
    label: label || '🎤 말로 이동',
  });
  return {
    ok: true,
    amount: add,
    state: { ...withLog, voiceNav: { day: today, got } },
  };
}

// 익선동·홍대·남산·경복궁 포털이 모두 말로 이동 대상인지 확인(테스트·문서용)
export const VOICE_PLACE_IDS = ALL_PORTALS.map((p) => p.id);
