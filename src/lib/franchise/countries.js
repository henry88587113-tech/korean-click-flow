/**
 * countries.js — 학생 국적 선택용 목록 (한국어 이름 + 국기)
 */
export const COUNTRIES = [
  { name: '베트남', flag: '🇻🇳' },
  { name: '중국', flag: '🇨🇳' },
  { name: '일본', flag: '🇯🇵' },
  { name: '태국', flag: '🇹🇭' },
  { name: '인도네시아', flag: '🇮🇩' },
  { name: '필리핀', flag: '🇵🇭' },
  { name: '말레이시아', flag: '🇲🇾' },
  { name: '미얀마', flag: '🇲🇲' },
  { name: '캄보디아', flag: '🇰🇭' },
  { name: '네팔', flag: '🇳🇵' },
  { name: '인도', flag: '🇮🇳' },
  { name: '방글라데시', flag: '🇧🇩' },
  { name: '파키스탄', flag: '🇵🇰' },
  { name: '몽골', flag: '🇲🇳' },
  { name: '우즈베키스탄', flag: '🇺🇿' },
  { name: '카자흐스탄', flag: '🇰🇿' },
  { name: '키르기스스탄', flag: '🇰🇬' },
  { name: '러시아', flag: '🇷🇺' },
  { name: '우크라이나', flag: '🇺🇦' },
  { name: '터키', flag: '🇹🇷' },
  { name: '미국', flag: '🇺🇸' },
  { name: '캐나다', flag: '🇨🇦' },
  { name: '영국', flag: '🇬🇧' },
  { name: '호주', flag: '🇦🇺' },
  { name: '프랑스', flag: '🇫🇷' },
  { name: '독일', flag: '🇩🇪' },
  { name: '브라질', flag: '🇧🇷' },
  { name: '멕시코', flag: '🇲🇽' },
  { name: '이집트', flag: '🇪🇬' },
  { name: '모로코', flag: '🇲🇦' },
  { name: '튀니지', flag: '🇹🇳' },
  { name: '남아프리카공화국', flag: '🇿🇦' },
  { name: '사우디아라비아', flag: '🇸🇦' },
  { name: '아랍에미리트', flag: '🇦🇪' },
  { name: '한국', flag: '🇰🇷' },
  { name: '기타', flag: '🌍' },
];

const MAP = new Map(COUNTRIES.map((c) => [c.name, c.flag]));

export function flagOf(country) {
  const key = String(country || '').replace(/\s*\(.*\)\s*/g, '').trim();
  return MAP.get(key) || '🌍';
}

export const COUNTRY_NAMES = COUNTRIES.map((c) => c.name);
