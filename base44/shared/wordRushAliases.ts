// 단어 폭주 표준 표기 허용 별칭(검증된 쌍만).
//
// 원칙:
// - 임의로 사이시옷을 추가/제거하지 않는다.
// - 오타 자동 교정을 하지 않는다(김취→김치 금지, 김치찌게→김치찌개 금지).
// - 실제 표준국어대사전에서 표준 표기가 확인되고 음식 뜻이 존재하는 경우만 수동 등록한다.
//
// 등록 쌍:
// - 순대국 → 순댓국 : 순대국은 사전 미등재, 순댓국은 사전 등재(돼지를 삶은 국물에 순대를 넣고 끓인 국).

export const STANDARD_NOTATION_ALIASES: Record<string, string> = {
  순대국: "순댓국",
};

export function getStandardAlias(normalizedWord: string): string | null {
  const w = String(normalizedWord || "").trim();
  if (!w) return null;
  return STANDARD_NOTATION_ALIASES[w] || null;
}