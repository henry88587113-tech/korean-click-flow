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

/**
 * 학생이 고를 수 있는 국기 — 라벨은 로마자 영문명으로 적는다.
 * 2027-01-01 뮤즈 검수 FAIL: 日本·中国·ไทย·भारत·বাংলাদেশ·नेपाल·မြန်မာ·السعودية 같은
 * 비라틴 문자 라벨이 한국어 글꼴만 있는 기기(리눅스·일부 모바일)에서 □ 박스로 깨졌다.
 * 국기 이모지(Twemoji 글꼴)는 그대로 두고, 라벨만 어느 기기에서나 그려지는 영문명으로 바꿔 깨짐을 없앤다.
 */
export const BATTLE_FLAGS = [
  { code: 'kr', emoji: '🇰🇷', label: 'Korea' },
  { code: 'us', emoji: '🇺🇸', label: 'USA' },
  { code: 'jp', emoji: '🇯🇵', label: 'Japan' },
  { code: 'cn', emoji: '🇨🇳', label: 'China' },
  { code: 'vn', emoji: '🇻🇳', label: 'Vietnam' },
  { code: 'id', emoji: '🇮🇩', label: 'Indonesia' },
  { code: 'th', emoji: '🇹🇭', label: 'Thailand' },
  { code: 'in', emoji: '🇮🇳', label: 'India' },
  { code: 'bd', emoji: '🇧🇩', label: 'Bangladesh' },
  { code: 'np', emoji: '🇳🇵', label: 'Nepal' },
  { code: 'mm', emoji: '🇲🇲', label: 'Myanmar' },
  { code: 'es', emoji: '🇪🇸', label: 'Spain' },
  { code: 'sa', emoji: '🇸🇦', label: 'Saudi Arabia' },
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
