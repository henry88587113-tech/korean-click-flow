/**
 * image_word_typing beginner 전용 결정론적 판정 (서버 전용, Vision/LLM 미사용).
 *
 * BEGINNER 판정 파이프라인:
 * - STEP 0: 이미 찾은 단어와 정확 일치 → duplicate
 * - STEP 1: pool / 문제 aliases / Dictionary 동의어 exact match → correct|duplicate
 * - STEP 2: 그 외 입력 → wrong. V5 보조 어휘집이 DB pool을 사전 확장하므로 런타임 AI를 호출하지 않는다.
 *
 * - beginner 전용. intermediate/advanced(imageSceneSemanticJudge)와 완전 독립.
 * - 실시간(judgeImageWordBeginner)·재채점(saveGameResult beginner 분기) 동일 계약 사용.
 * - 런타임 AI(Vision) 호출 0회.
 */
import { normalizeTextAnswer } from "./textAnswerUtils.ts";
import { findDictionaryEntry } from "./imageWordDictionary.ts";
import { isMalformedInput, detectPoolWordWithParticle } from "./beginnerWordTypoCheck.ts";

export type BeginnerJudgeResultName = "correct" | "duplicate" | "wrong";
export type BeginnerJudgeSource = "pool" | "dictionary" | "typo" | "malformed" | "empty" | "not_in_pool";

export interface BeginnerJudgeResult {
  result: BeginnerJudgeResultName;
  target: string | null;
  reason: string;
  source: BeginnerJudgeSource;
}

/**
 * 매칭 전용 키: NFKC 정규화 + 공백 제거 + 소문자.
 * 클라이언트 resolveImageWordTarget(toMatchKey)과 동일한 규칙이다.
 */
function toMatchKey(value: unknown): string {
  return normalizeTextAnswer(value).replace(/\s+/gu, "").toLowerCase();
}

/**
 * STEP 1 풀/aliases/Dictionary 매칭 (클라이언트 resolveImageWordTarget과 동일 논리).
 * 반환: { target, reason } — target이 null이면 STEP 1 미매칭.
 */
function resolveBeginnerPoolMatch(
  typed: string,
  poolWords: string[],
  aliases: Record<string, string[]>,
  foundSet: Set<string>
): { target: string | null; reason: "correct" | "duplicate" | "wrong"; source: "pool" | "dictionary" } {
  const norm = toMatchKey(typed);
  if (!norm) return { target: null, reason: "wrong", source: "pool" };

  // 1) 직접 일치 / 문제 aliases
  for (const w of poolWords) {
    const aliasList = [w, ...(Array.isArray(aliases[w]) ? aliases[w] : [])];
    if (aliasList.some((a) => toMatchKey(a) === norm)) {
      return { target: w, reason: foundSet.has(toMatchKey(w)) ? "duplicate" : "correct", source: "pool" };
    }
  }
  // 2) Dictionary: 입력 별칭 → canonical → 대상 단어
  const entry = findDictionaryEntry(typed);
  if (entry) {
    const canon = toMatchKey(entry.canonical_word);
    for (const w of poolWords) {
      if (toMatchKey(w) === canon) {
        return { target: w, reason: foundSet.has(toMatchKey(w)) ? "duplicate" : "correct", source: "dictionary" };
      }
    }
  }
  // 3) Dictionary: 대상 단어의 별칭에 입력이 포함
  for (const w of poolWords) {
    const e = findDictionaryEntry(w);
    if (e && (e.aliases || []).some((a) => toMatchKey(a) === norm)) {
      return { target: w, reason: foundSet.has(toMatchKey(w)) ? "duplicate" : "correct", source: "dictionary" };
    }
  }
  return { target: null, reason: "wrong", source: "pool" };
}

/**
 * beginner 단어 1개 판정.
 * - base44: Backend Function 컨텍스트의 클라이언트(createClientFromRequest 결과).
 * - imageUrl: QuestionBank public_payload.image_url.
 * - poolWords/aliases: QuestionBank public_payload.words/aliases.
 * - typed: 학생 입력.
 * - alreadyFound: 현재 이미지에서 이미 찾은 정답(정규화 전 원본 target 배열).
 */
export async function judgeBeginnerWord(opts: {
  base44: any;
  imageUrl: string;
  poolWords: string[];
  aliases: Record<string, string[]>;
  typed: string;
  alreadyFound: string[];
}): Promise<BeginnerJudgeResult> {
  const { poolWords, aliases, typed } = opts;
  const norm = toMatchKey(typed);
  if (!norm) return { result: "wrong", target: null, reason: "empty", source: "empty" };

  const foundSet = new Set((opts.alreadyFound || []).map((w) => toMatchKey(w)));

  // STEP 0: 이미 찾은 단어와 정확 일치 → duplicate
  if (foundSet.has(norm)) {
    return { result: "duplicate", target: norm, reason: "duplicate", source: "pool" };
  }

  // STEP 1: pool / aliases / Dictionary exact match
  const s1 = resolveBeginnerPoolMatch(typed, poolWords, aliases, foundSet);
  if (s1.target) {
    return { result: s1.reason === "duplicate" ? "duplicate" : "correct", target: s1.target, reason: s1.reason, source: s1.source };
  }

  // STEP 2: pool에 없는 입력은 즉시 오답.
  // V5 source-controlled lexicon + DB words/aliases가 런타임 정답 원본이며, Vision/LLM은 호출하지 않는다.
  if (isMalformedInput(typed)) {
    return { result: "wrong", target: null, reason: "malformed", source: "malformed" };
  }
  if (detectPoolWordWithParticle(typed, poolWords, aliases)) {
    return { result: "wrong", target: null, reason: "particle_attached", source: "malformed" };
  }
  return { result: "wrong", target: null, reason: "not_in_pool", source: "not_in_pool" };

}