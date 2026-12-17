/**
 * battleFlags.js — 말문클릭 실시간 대결방 학생 국적 국기 (#38135)
 *
 *  · 말문클릭에만 적용한다(플레이온·영고에는 넣지 않는다 — 성헌님 지시 "아니 말문클릭만 넣어줘").
 *  · 학생 입장 화면에서 국기를 고르면 참가자 데이터(players[pid].flag)에 이모지로 저장되고,
 *    중계화면의 순위표·미니 핸드폰·상단 LIVE 티커·CHAMPION 시상대가 이름 앞에 국기를 함께 보여 준다.
 *  · 기본값은 사이트 언어에 맞춘다 — ko→🇰🇷, en→🇺🇸, ja→🇯🇵, vi→🇻🇳, id→🇮🇩, zh→🇨🇳, es→🇪🇸,
 *    th→🇹🇭, hi→🇮🇳, my→🇲🇲, ar→🇸🇦.
 *  · 국기가 없는 옛 참가자(flag 필드 없음)는 이름만 그대로 보여 준다(fallback).
 */

/** 학생이 고를 수 있는 국기 — 라벨은 각 나라 말로 적어 언어와 상관없이 알아볼 수 있게 한다 */
export const BATTLE_FLAGS = [
  { code: 'kr', emoji: '🇰🇷', label: '한국' },
  { code: 'us', emoji: '🇺🇸', label: 'USA' },
  { code: 'jp', emoji: '🇯🇵', label: '日本' },
  { code: 'cn', emoji: '🇨🇳', label: '中国' },
  { code: 'vn', emoji: '🇻🇳', label: 'Việt Nam' },
  { code: 'id', emoji: '🇮🇩', label: 'Indonesia' },
  { code: 'th', emoji: '🇹🇭', label: 'ไทย' },
  { code: 'in', emoji: '🇮🇳', label: 'भारत' },
  { code: 'bd', emoji: '🇧🇩', label: 'বাংলাদেশ' },
  { code: 'np', emoji: '🇳🇵', label: 'नेपाल' },
  { code: 'mm', emoji: '🇲🇲', label: 'မြန်မာ' },
  { code: 'es', emoji: '🇪🇸', label: 'España' },
  { code: 'sa', emoji: '🇸🇦', label: 'السعودية' },
];

const FLAG_SET = new Set(BATTLE_FLAGS.map((f) => f.emoji));

/** 사이트 언어 → 기본 국기 */
const LANG_FLAG = {
  ko: '🇰🇷',
  en: '🇺🇸',
  ja: '🇯🇵',
  vi: '🇻🇳',
  id: '🇮🇩',
  zh: '🇨🇳',
  es: '🇪🇸',
  th: '🇹🇭',
  hi: '🇮🇳',
  my: '🇲🇲',
  ar: '🇸🇦',
};

export function flagForLang(lang) {
  return LANG_FLAG[String(lang || '').toLowerCase()] || '🇰🇷';
}

/** 아는 국기 이모지만 통과 — 그 밖의 값(빈 값·옛 데이터)은 '' */
export function normalizeBattleFlag(value) {
  const s = String(value || '').trim();
  return FLAG_SET.has(s) ? s : '';
}

/** 이름 앞에 국기 — 국기가 없으면 이름만(옛 참가자도 깨지지 않게) */
export function withFlag(flag, name) {
  const f = normalizeBattleFlag(flag);
  const n = String(name ?? '');
  return f ? `${f} ${n}` : n;
}
