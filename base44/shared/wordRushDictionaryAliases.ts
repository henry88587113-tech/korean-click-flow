import { normalizeWordRushWord } from "./wordRushUtils.ts";

// 표준국어대사전의 대표 표기와 실제 사용 표기가 다른 경우에만 사용하는
// 검증된 소수의 별칭 목록이다. 임의 오타 교정이나 일반적인 사이시옷
// 자동 변환은 하지 않는다.
const VERIFIED_ALIASES: Record<string, string[]> = {
  순대국: ["순댓국"],
};

export function getVerifiedDictionaryLookupCandidates(value: unknown): string[] {
  const normalized = normalizeWordRushWord(value);
  if (!normalized) return [];

  const aliases = VERIFIED_ALIASES[normalized] ?? [];
  return [...new Set([normalized, ...aliases.map(normalizeWordRushWord).filter(Boolean)])];
}

export function isVerifiedDictionaryAlias(input: unknown, candidate: unknown): boolean {
  const normalizedInput = normalizeWordRushWord(input);
  const normalizedCandidate = normalizeWordRushWord(candidate);
  if (!normalizedInput || !normalizedCandidate || normalizedInput === normalizedCandidate) return false;
  return (VERIFIED_ALIASES[normalizedInput] ?? []).some(
    (alias) => normalizeWordRushWord(alias) === normalizedCandidate
  );
}
