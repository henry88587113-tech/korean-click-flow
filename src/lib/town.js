// 🏘️ 코리언클릭 타운 — 순수 로직(한국어 주문 채점 · 포털 판정 · 이동 보정 · 마을 말하기)
//   v1.1.97 · 2027-01-01
//
// · 100% 무료 · 서버 호출 0 · 유료 API 0 — 모든 상태는 기존 localStorage(kcf_miniroom_v1)에만 저장된다.
// · 브라우저 전역은 함수 안에서만 쓰고, 순수 함수는 Node 테스트에서 그대로 import 한다.

import { TOWN_PORTALS, TOWN_BOUNDS } from '../data/townData.js';

export const TOWN_SPEED = 42; // 지도 % / 초 — 걷기 속도
export const MINIROOM_DOOR_SPEED = 34; // 내 방 % / 초 — 조이스틱·방향키 걷기 속도
export const TOWN_ASPECT = 768 / 1024; // 지도 가로/세로 비율 (가로 % 를 세로 % 와 같은 자로 재려고 곱한다)

const round1 = (n) => Math.round(n * 10) / 10;

// 말한/쓴 한국어를 비교하기 좋게 정리 — 소문자, 공백·문장부호 제거
export function normalizeKorean(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[\s.,!?~'"“”‘’·…\-_/\\()[\]{}:;]/g, '')
    .trim();
}

// 롤플레잉 채점 — scenario.rules = [ 규칙, 규칙, ... ] · 규칙 = [ 키워드그룹, ... ]
//   · 규칙 하나의 모든 키워드그룹이 (그룹 안 아무 낱말이나) 말한 문장에 들어 있으면 성공!
//   · 규칙이 여러 개면 그중 하나만 맞으면 성공(예: "포장해 주세요" 또는 "여기서 마실게요").
export function judgeReply(scenario, text) {
  const said = normalizeKorean(text);
  const rules = scenario && Array.isArray(scenario.rules) ? scenario.rules : [];
  if (!said) return { ok: false, reason: 'empty', matched: 0, total: 1, said };
  let best = { matched: 0, total: 1 };
  for (const rule of rules) {
    const groups = Array.isArray(rule) ? rule.filter((g) => Array.isArray(g) && g.length) : [];
    if (!groups.length) continue;
    const total = groups.length;
    let matched = 0;
    for (const group of groups) {
      if (group.some((k) => said.includes(normalizeKorean(k)))) matched += 1;
    }
    if (matched === total) return { ok: true, reason: 'ok', matched, total, said };
    if (matched / total > best.matched / best.total) best = { matched, total };
  }
  return { ok: false, reason: 'wrong', matched: best.matched, total: best.total, said };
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

// 한국어 읽어 주기 — 브라우저 내장 음성(speechSynthesis)만 사용 · 서버·유료 API 0
export function speakKorean(text, rate = 1) {
  try {
    if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance !== 'function') return false;
    const value = String(text ?? '').trim();
    if (!value) return false;
    window.speechSynthesis.cancel();
    const u = new window.SpeechSynthesisUtterance(value);
    u.lang = 'ko-KR';
    u.rate = Math.max(0.5, Math.min(1.5, Number(rate) || 1));
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

// 음성 인식 지원 여부 (Web Speech API · 무료)
export function micSupported() {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}
