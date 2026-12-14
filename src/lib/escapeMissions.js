/**
 * escapeMissions.js — 말문클릭 한국어 미로 방탈출 '미니게임 미션' 공통 규칙
 *
 * 성헌님 지시(2026-12-14): "방탈출 미션을 다양하게 — 일반 문은 타이핑·문장 나열·객관식을 섞고,
 * 보스 문은 3~5개 연속으로 맞추는 미션으로. 전부 그렇게 넣어."
 *
 * · 일반 문: 객관식(choice) · 한국어 타이핑(typing) · 문장 나열(order) 을 한 판에 골고루 섞는다.
 * · 보스 문: 마지막 문(탈출구 바로 앞)은 **연속 맞추기 미션**이다. 진행도는 `2/5` 처럼 보여 준다.
 * · 채점은 이 파일 한 곳에서만 한다(화면·검사 스크립트가 같은 규칙을 쓴다).
 */

export const MISSION_CHOICE = 'choice';
export const MISSION_TYPING = 'typing';
export const MISSION_ORDER = 'order';
export const MISSION_BOSS = 'boss';

/** 채점용 정규화 — 앞뒤 공백·대소문자·문장부호·연속 공백 차이는 틀린 답으로 보지 않는다 */
export function normalizeAnswer(text) {
  return String(text == null ? '' : text)
    // 한글 자모(NFD: 'ㅋㅓㅆ습니다')와 완성형(NFC: '컸습니다')은 화면에 같게 보여도 다른 글자다.
    // 아이폰·갤럭시 기본 자판은 조합 중간 상태를 NFD 로 넘기는 경우가 있어,
    // 정상 입력이 오답 처리되던 문제(2026-12-14 '컸습니다')를 여기서 NFC 로 맞춘다.
    .normalize('NFC')
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // 보이지 않는 폭 없는 문자
    .replace(/[\u00A0\u3000]/g, ' ') // 줄바꿈 없는 공백·전각 공백
    .replace(/[’‘`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[.,!?;:。、]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** 타이핑 채점 — 정답(과 accept 에 적은 다른 표기) 중 하나와 같으면 정답 */
export function isTypingCorrect(item, typed) {
  if (!item) return false;
  const mine = normalizeAnswer(typed);
  if (!mine) return false;
  const allowed = [item.answer, ...(Array.isArray(item.accept) ? item.accept : [])];
  return allowed.some((text) => normalizeAnswer(text) === mine);
}

/** 문장 나열 채점 — 놓은 칩을 이어 붙인 문자열을 정답 문장과 비교한다 */
export function isOrderCorrect(item, placed) {
  if (!item) return false;
  const value = Array.isArray(placed) ? placed.join(' ') : placed;
  return normalizeAnswer(value) === normalizeAnswer(item.answer);
}

/** 문항 하나 채점 (객관식·타이핑·나열 공통) */
export function isMissionCorrect(item, response) {
  if (!item) return false;
  if (item.type === MISSION_TYPING) return isTypingCorrect(item, response);
  if (item.type === MISSION_ORDER) return isOrderCorrect(item, response);
  return String(response) === String(item.answer);
}

/**
 * 문 종류 배치 — 문 개수만큼 미션 종류를 정한다. 마지막 문은 언제나 보스.
 *  · 타이핑·나열은 문 사이에 고르게 퍼뜨리고, 남는 문은 객관식으로 채운다.
 *  · 문이 6개 이상이면 타이핑·나열을 두 번씩 넣어 한 판에 여러 번 만나게 한다.
 */
export function missionPlan(doorCount) {
  const n = Math.max(1, Math.floor(Number(doorCount) || 0));
  const normal = Math.max(0, n - 1);
  const kinds = new Array(normal).fill(MISSION_CHOICE);
  const specials = normal <= 0 ? [] : [MISSION_TYPING, MISSION_ORDER];
  if (normal >= 6) specials.push(MISSION_TYPING, MISSION_ORDER);
  specials.forEach((kind, i) => {
    const slot = Math.min(normal - 1, Math.max(0, Math.round((normal * (i + 1)) / (specials.length + 1)) - 1));
    let target = slot;
    let step = 0;
    // 이미 찬 자리면 옆으로 비켜 간다
    while (kinds[target] !== MISSION_CHOICE && step < normal) {
      step += 1;
      target = (slot + step) % normal;
    }
    kinds[target] = kind;
  });
  if (n >= 1) kinds.push(MISSION_BOSS);
  return kinds;
}

/** 보스 문 미션 개수 — 문이 적으면 3개, 많으면 5개 (3~5개 연속 맞추기) */
export function bossMissionSize(doorCount) {
  const n = Math.max(1, Math.floor(Number(doorCount) || 0));
  if (n <= 3) return 3;
  if (n <= 5) return 4;
  return 5;
}

/** 보스 미션 안의 문항 종류 — 타이핑·나열로 시작해 객관식과 섞는다 */
export function bossMissionTypes(size) {
  const pattern = [MISSION_TYPING, MISSION_ORDER, MISSION_CHOICE, MISSION_TYPING, MISSION_CHOICE];
  const out = [];
  for (let i = 0; i < Math.max(1, Math.floor(size)); i += 1) out.push(pattern[i % pattern.length]);
  return out;
}

/** 미션 종류별 제한 시간 — 타이핑·나열은 손이 더 가므로 넉넉하게 준다 */
export function missionSeconds(type, baseSeconds) {
  const base = Math.max(10, Number(baseSeconds) || 30);
  if (type === MISSION_TYPING) return base + 10;
  if (type === MISSION_ORDER) return base + 20;
  return base;
}

/** 단어 칩 섞기 — 정답과 똑같은 순서로 나오면 한 번 더 섞는다(정답이 그대로 보이지 않게) */
export function shuffleTokens(tokens, rand = Math.random) {
  const answer = tokens.join(' ');
  let out = [...tokens];
  for (let attempt = 0; attempt < 8; attempt += 1) {
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    if (out.join(' ') !== answer || out.length < 2) break;
    out = [...tokens];
  }
  return out;
}

/** 화면 배지 — ⌨️ 타이핑 / 🧩 문장 나열 / 👑 보스 미션 */
export function missionBadge(item) {
  if (!item) return { icon: '', label: '' };
  if (item.type === MISSION_TYPING) return { icon: '⌨️', label: '타이핑' };
  if (item.type === MISSION_ORDER) return { icon: '🧩', label: '문장 나열' };
  return { icon: '👑', label: '보스 미션' };
}

/** 보스 진행도 문구 — 2/5 */
export function bossProgress(streak, need) {
  const s = Math.max(0, Math.floor(Number(streak) || 0));
  const n = Math.max(1, Math.floor(Number(need) || 1));
  return `${Math.min(s, n)}/${n}`;
}
