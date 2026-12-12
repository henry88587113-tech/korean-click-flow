/**
 * image_word_typing beginner 전용 STEP 2 typo/malformed 판정 (순수 함수, 클라이언트·서버 공통).
 *
 * - React, DOM, SDK, InvokeLLM에 의존하지 않는다.
 * - normalizeTextAnswer(textAnswerUtils)만 사용.
 * - beginner 판정 파이프라인에서 pool 매칭(STEP 1) 실패 후 Vision(STEP 3) 전에 호출하여
 *   명백한 오타/비정상 입력을 즉시 오답 처리한다(Vision 호출 절약).
 */
import { normalizeTextAnswer } from "./textAnswerUtils.ts";

const HANGUL_SYLLABLE = /[\uAC00-\uD7A3]/;
const STANDALONE_CONSONANT = /[ㄱ-ㅎ]/;

/**
 * 비정상 입력 판정.
 * - 빈 문자열
 * - 한글 음절이 하나도 없음(영어/숫자/기호만)
 * - 단독 자음(ㄱ-ㅎ) 포함 — 예: "공항ㅇ", "ㅇ비행기"
 */
export function isMalformedInput(typed: string): boolean {
  const s = String(typed ?? "").trim();
  if (!s) return true;
  if (!HANGUL_SYLLABLE.test(s)) return true;
  if (STANDALONE_CONSONANT.test(s)) return true;
  return false;
}

/**
 * 표준 Levenshtein 편집거리 (문자 단위, 한국어 음절 블록도 정상 동작).
 */
export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

// 한국어 조사(풀 단어 + 조사 결합 형태 거부용). 긴 것부터 시도하도록 정렬.
const PARTICLES = [
  "이라고", "이라고", "에서는", "에서도", "에게", "한테", "까지", "부터", "보다", "처럼", "으로", "이나", "마저", "조차", "라도",
  "의", "이", "가", "을", "를", "에", "와", "과", "도", "만", "은", "는", "로", "나", "께", "조",
].sort((a, b) => b.length - a.length);

/**
 * 입력이 "pool 단어 + 조사" 형태(예: 비행기이, 가방이, 사과를)인지 검사.
 * STEP 1(정확 pool 매칭) 통과 후에만 호출되므로 입력 자체는 pool에 없다.
 * 조사를 제거한 stem이 pool 단어/별칭이면 해당 pool 단어를 반환(→ 잘못된 형태 오답 처리).
 */
export function detectPoolWordWithParticle(
  typed: string,
  poolWords: string[],
  aliases: Record<string, string[]>
): string | null {
  const norm = normalizeTextAnswer(typed);
  if (!norm) return null;
  const candidates: string[] = [];
  for (const w of poolWords) {
    candidates.push(w);
    if (Array.isArray(aliases[w])) candidates.push(...aliases[w]);
  }
  for (const p of PARTICLES) {
    if (norm.length > p.length && norm.endsWith(p)) {
      const stem = norm.slice(0, norm.length - p.length);
      for (const c of candidates) {
        if (normalizeTextAnswer(c) === stem) return c;
      }
    }
  }
  return null;
}

/**
 * 입력이 pool 단어/별칭 중 하나와 편집거리 ≤1 이면서 정확 일치는 아닌 경우 → 오타로 판정.
 * pool에 없는 정상 단어(Vision 대상)와 구분하기 위해 사용.
 * 반환: 오타로 의심되는 pool 단어/별칭 문자열, 해당 없으면 null.
 */
export function isLikelyTypoOfPool(
  typed: string,
  poolWords: string[],
  aliases: Record<string, string[]>
): string | null {
  const norm = normalizeTextAnswer(typed);
  if (!norm) return null;
  const candidates: string[] = [];
  for (const w of poolWords) {
    candidates.push(w);
    if (Array.isArray(aliases[w])) candidates.push(...aliases[w]);
  }
  for (const c of candidates) {
    const cn = normalizeTextAnswer(c);
    if (!cn || cn === norm) continue;
    if (levenshtein(norm, cn) <= 1) return c;
  }
  return null;
}