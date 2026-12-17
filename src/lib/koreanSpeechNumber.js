/**
 * koreanSpeechNumber.js — 음성(TTS)으로 읽기 전에 숫자를 '한국어 발음'으로 바꾼다. (말문클릭)
 *
 * 왜 필요한가 (2026-12-17 성헌님 제보 #37532)
 *  · AI 선생님 답변에 `4,500원` 이 들어가면 Edge-TTS(성우 음성)·브라우저 음성이
 *    쉼표 앞의 `4` 를 고유어로 읽어 **"네 천오백 원이에요"** 처럼 어색하게 발음했다.
 *  · 화면 글자는 `4,500원` 그대로 두고, **읽는 텍스트만** `사천오백 원` 으로 바꾼다.
 *
 * 규칙
 *  · 화폐·번호·날짜·층·점수 → 한자어 읽기 (4,500원 → 사천오백 원, 15,000원 → 만 오천 원)
 *  · 사람·개수·나이·시간(시) → 고유어 읽기 (3명 → 세 명, 20살 → 스무 살, 2시간 → 두 시간)
 *  · `%` → 퍼센트, 소수 → `삼 점 오` 처럼 읽는다.
 *  · 영어 전용 문장(영문+숫자)은 건드리지 않는다.
 *  · URL·코드처럼 숫자 앞뒤에 기호/영문이 붙은 값(10:30, v1.2, a/b, 2026-12-17)은 건드리지 않는다.
 */

const SINO_DIGITS = ['영', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SINO_SMALL_UNITS = ['', '십', '백', '천'];
const SINO_BIG_UNITS = ['', '만', '억', '조', '경'];

const NATIVE_ONES = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'];
const NATIVE_TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
/** 20 은 뒤에 단위가 오면 '스무' 로 읽는다 (스무 살 · 스무 명) */
const NATIVE_TENS_ALONE = ['', '열', '스무', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];

/** 한자어 읽기 — 4500 → '사천오백', 15000 → '만 오천' */
export function readSino(value) {
  const raw = String(value ?? '').replace(/[,\s]/g, '');
  if (!/^\d+$/.test(raw)) return '';
  const digits = raw.replace(/^0+(?=\d)/, '');
  if (digits === '0') return '영';

  const groups = [];
  for (let end = digits.length; end > 0; end -= 4) groups.unshift(digits.slice(Math.max(0, end - 4), end));

  const parts = [];
  groups.forEach((group, gi) => {
    const bigIndex = groups.length - 1 - gi;
    const padded = group.padStart(4, '0');
    if (Number(padded) === 0) return;
    let text = '';
    for (let i = 0; i < 4; i += 1) {
      const d = Number(padded[i]);
      if (!d) continue;
      const unit = SINO_SMALL_UNITS[3 - i];
      // 십·백·천 앞의 '일'은 읽지 않는다 (100 → 백, 1,000 → 천)
      text += d === 1 && unit ? unit : SINO_DIGITS[d] + unit;
    }
    const big = SINO_BIG_UNITS[bigIndex] || '';
    // '1만'은 '일만'이 아니라 '만'으로 읽는다.
    if (big === '만' && Number(padded) === 1) parts.push('만');
    else parts.push(text + big);
  });
  return parts.join(' ').trim();
}

/** 고유어 읽기(1~99) — 3 → '세', 20 → '스무', 24 → '스물네' */
export function readNative(value) {
  const n = Number(String(value ?? '').replace(/[,\s]/g, ''));
  if (!Number.isInteger(n) || n <= 0 || n > 99) return '';
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  if (ones === 0) return NATIVE_TENS_ALONE[tens] || '';
  return `${NATIVE_TENS[tens]}${NATIVE_ONES[ones]}`;
}

/** 소수 읽기 — '4.5' → '사 점 오' */
function readDecimal(raw) {
  const [intPart, fracPart] = String(raw).split('.');
  const head = readSino(intPart) || '영';
  const tail = String(fracPart || '')
    .split('')
    .map((d) => (/[0-9]/.test(d) ? SINO_DIGITS[Number(d)] : d))
    .join('');
  return tail ? `${head} 점 ${tail}` : head;
}

/* ───────────────────────── 단위별 읽기 규칙 ───────────────────────── */

/** 고유어로 세는 단위 (사람·개수·나이 등) */
const NATIVE_UNITS = [
  '사람', '마리', '그릇', '켤레', '송이', '가지', '군데',
  '개', '명', '살', '잔', '병', '권', '장', '대', '채', '벌', '곳', '달', '해',
];

/** 한자어로 읽는 단위 (화폐·번호·날짜·점수 등) */
const SINO_UNITS = [
  '킬로미터', '킬로그램', '센티미터', '밀리리터', '퍼센트',
  '달러', '위안', '유로', '센트', '엔', '원',
  '킬로', '미터', '센티', '그램', '리터',
  '시간', '시', '년', '월', '일', '분', '초', '층', '호', '번지', '동', '점', '위', '등', '급', '회', '차', '주',
  '개월', '도', '배', '쪽', '페이지',
];

/** 기호 단위 — 기호는 화면에 그대로 남고, 읽을 때만 단어로 바꾼다 */
const SYMBOL_UNITS = { '%': '퍼센트' };

const ALL_UNITS = [...Object.keys(SYMBOL_UNITS), ...NATIVE_UNITS, ...SINO_UNITS, '번']
  .filter((u, i, arr) => arr.indexOf(u) === i)
  .sort((a, b) => b.length - a.length);
const UNIT_PATTERN = ALL_UNITS.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');

/** 이 단위를 어떤 방식으로 읽을지 */
function unitMode(unit, numberText) {
  if (!unit) return 'sino';
  const n = Number(String(numberText).replace(/,/g, ''));
  if (unit === '시간') return n >= 1 && n <= 10 ? 'native' : 'sino';
  if (unit === '시') return n >= 1 && n <= 12 ? 'native' : 'sino';
  if (unit === '번') return 'native'; // 대화에서는 '세 번'처럼 횟수로 읽는 쪽이 자연스럽다
  if (NATIVE_UNITS.includes(unit)) return n >= 1 && n <= 99 ? 'native' : 'sino';
  if (SINO_UNITS.includes(unit)) return 'sino';
  return 'sino';
}

/** 숫자만 읽기 (단위 없이) — 고유어/한자어 선택 포함 */
function readNumberOnly(numberText, unit) {
  const plain = String(numberText || '').trim().replace(/,/g, '');
  if (!plain) return '';
  if (plain.includes('.')) return readDecimal(plain);
  return unitMode(unit, plain) === 'native'
    ? (readNative(plain) || readSino(plain))
    : readSino(plain);
}

/** 숫자 + 단위 → 읽는 말 (4,500원 → 사천오백 원) */
export function readNumberWithUnit(numberText, unit) {
  const spoken = readNumberOnly(numberText, unit);
  if (!spoken) return '';
  return unit ? `${spoken} ${unit}` : spoken;
}

/* ───────────────────────── 문장 변환 ───────────────────────── */

/** 숫자 앞에 이런 글자가 붙어 있으면 코드·시각·주소로 보고 건드리지 않는다 */
const CODE_PREFIX = /[A-Za-z0-9:/@._\-+]/;
/** 숫자 바로 뒤에 이런 글자가 오면 표기(시각·날짜·경로·버전)로 보고 건드리지 않는다 */
const CODE_SUFFIX = /[:/\-._@+]/;

/** '3~4명' 같은 범위 → '세에서 네 명' */
function convertRanges(text) {
  const re = new RegExp(`(\\d[\\d,]*)\\s*[~∼]\\s*(\\d[\\d,]*)(\\s*)(${UNIT_PATTERN})?`, 'g');
  return text.replace(re, (match, a, b, gap, unit) => {
    const first = readNumberOnly(a, unit);
    const second = readNumberOnly(b, unit);
    if (!first || !second) return match;
    return `${first}에서 ${second}${unit ? ` ${unit}` : ''}`;
  });
}

/**
 * 화면 글자는 그대로 두고, 음성으로 읽을 텍스트만 한국어 발음으로 바꾼다.
 * @param {string} text 화면에 보이는 글자
 * @returns {string} 음성으로 읽을 글자
 */
export function toSpokenKorean(text) {
  const src = String(text || '');
  if (!src) return '';
  // 영어만 있는 문장(영문+숫자)은 그대로 — Jenny 성우가 영어로 읽는다.
  if (!/[가-힣]/.test(src) && /[A-Za-z]/.test(src)) return src;

  const ranged = convertRanges(src);
  const re = new RegExp(`(([₩$])\\s?)?(\\d[\\d,]*(?:\\.\\d+)?)(\\s*)(${UNIT_PATTERN})?`, 'g');

  return ranged.replace(re, (match, _prefix, currency, num, gap, unit, offset, whole) => {
    const before = offset > 0 ? whole[offset - 1] : '';
    if (before && CODE_PREFIX.test(before)) return match; // 10:30 · v1.2 · 1/3 같은 표기는 그대로
    const afterNumber = whole[offset + match.indexOf(num) + String(num).length] || '';
    if (CODE_SUFFIX.test(afterNumber)) return match; // 10:30 · 2026-12-17 같은 표기는 그대로

    const symbolUnit = unit && SYMBOL_UNITS[unit] ? SYMBOL_UNITS[unit] : unit;
    let spoken = readNumberWithUnit(num, symbolUnit);
    if (!spoken) return match;
    if (!symbolUnit && currency === '₩') spoken = `${spoken} 원`;
    if (!symbolUnit && currency === '$') spoken = `${spoken} 달러`;
    return spoken;
  });
}

/** 화면 글자와 읽는 글자를 함께 돌려준다 (검수·테스트용) */
export function speechPreview(text) {
  return { display: String(text || ''), speech: toSpokenKorean(text) };
}

export default toSpokenKorean;
