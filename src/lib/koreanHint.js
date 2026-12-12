// 단어 폭주 힌트(초성) 자동 생성 규칙.
// 완성형 한글 음절(U+AC00–U+D7A3)에서 초성 인덱스만 추출해
// Hangul Compatibility Jamo(U+3131–U+314E)로 변환한다.
// 모음·종성·음절 분해 문자열은 포함하지 않고 공백·문장부호는 제외한다.

export const CHOSEONG_COMPAT = [
  "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ",
  "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ",
  "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ",
  "ㅋ", "ㅌ", "ㅍ", "ㅎ",
];

const SYLLABLE_BASE = 0xac00;
const SYLLABLE_END = 0xd7a3;
const SYLLABLE_BLOCK = 588; // 21 * 28

/**
 * 한국어 단어에서 초성 힌트를 생성한다.
 * - 완성형 음절만 처리하고 그 외 문자(공백·문장부호·라틴 등)는 무시한다.
 * - 빈 문자열이나 비문자열 입력은 빈 문자열을 반환한다.
 */
export function generateChoseongHint(word) {
  if (typeof word !== "string") return "";
  let out = "";
  for (const ch of word) {
    const cp = ch.codePointAt(0);
    if (cp >= SYLLABLE_BASE && cp <= SYLLABLE_END) {
      const index = Math.floor((cp - SYLLABLE_BASE) / SYLLABLE_BLOCK);
      out += CHOSEONG_COMPAT[index] ?? "";
    }
  }
  return out;
}

export default generateChoseongHint;