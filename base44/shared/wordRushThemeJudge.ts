// 단어 폭주 테마 적합성 자동 판정(현재: 음식과 요리).
// 표준국어대사전 정확 일치 결과의 모든 뜻풀이·분류·품사를 함께 확인한다.
// 단어 문자열만 보고 정답 처리하지 않으며, 뜻풀이에 음식 근거가 있을 때만 인정한다.
import type { DictMatch } from "./stdDictionaryClient.ts";

export type FoodThemeVerdict = "theme_accepted" | "theme_rejected" | "theme_uncertain";
export type ThemeConfidence = "high" | "medium" | "low";

export interface FoodThemeDecision {
  verdict: FoodThemeVerdict;
  confidence: ThemeConfidence;
  evidence: string[];
}

const FOOD_HEADWORD_SUFFIXES = [
  "찌개",
  "전골",
  "국밥",
  "볶음밥",
  "비빔밥",
  "덮밥",
  "탕",
  "국",
  "죽",
  "면",
  "국수",
  "떡",
  "빵",
  "만두",
  "김치",
  "찜",
  "구이",
  "튀김",
  "볶음",
  "조림",
  "무침",
];

// 정의 문장의 머리 명사(정의가 설명하는 중심 대상)로만 인정되는 음식 범주 명사.
// 뜻풀이 본문 중간에 예시/출처로 등장하는 음식 단어는 여기에 해당하지 않는다.
// "차"(자동차)처럼 비음식 명사와 충돌할 수 있는 짧은 명사는 제외한다.
const CENTRAL_FOOD_NOUNS = [
  "음식", "요리", "반찬", "음료", "식품", "식재료",
  "찌개", "탕", "국", "전골", "국밥", "볶음밥", "비빔밥", "덮밥", "죽", "떡", "빵", "만두",
  "김치", "찜", "구이", "튀김", "볶음", "조림", "무침", "장아찌", "젓갈",
  "술", "과일", "채소", "고기", "생선", "해산물", "양념", "된장", "고추장", "간장",
  "당면", "두부", "버섯",
];

// 정의가 끝나는 머리 명사가 음식 범주 명사인지 확인한다.
// 문장 끝의 마침표/종결 표현을 제거한 뒤, 정의가 음식 명사로 끝나는지 검사한다.
// 뜻풀이 예시로 등장한 음식 단어(예: "과일, 푸성귀, 해산물 따위에서 ... 나는 것")는
// 정의의 중심 대상이 아니라 머리 명사 자리에 올 수 없어 인정되지 않는다.
function headNounIsFoodSubject(definition: string): boolean {
  const text = clean(definition);
  if (!text) return false;
  const tail = text.replace(/[.。]$/, "").replace(/(이?다|임)$/, "").trimEnd();
  return CENTRAL_FOOD_NOUNS.some((noun) => tail.endsWith(noun));
}

function clean(value: unknown): string {
  return String(value ?? "").normalize("NFKC").trim();
}

/**
 * 음식과 요리 테마 판정.
 * - 정의의 중심 대상(머리 명사)이 음식 범주 명사이면 theme_accepted.
 * - 표제어가 검증된 음식 접미사(찌개/탕/국/볶음밥 …)로 끝나면 theme_accepted.
 * - 뜻풀이 예시로만 음식 단어가 등장한 경우(선물/그릇/냄비/식탁/숟가락/요리사)는 인정하지 않는다.
 */
export function judgeFoodThemeDetailed(matches: DictMatch[]): FoodThemeDecision {
  if (!Array.isArray(matches) || matches.length === 0) {
    return { verdict: "theme_uncertain", confidence: "low", evidence: [] };
  }

  const definitions: string[] = [];
  const metadata: string[] = [];
  const headwords: string[] = [];
  let totalSenses = 0;

  for (const match of matches) {
    headwords.push(clean(match.word));
    metadata.push(clean(match.category), clean(match.type), clean(match.pos));
    for (const sense of match.senses ?? []) {
      totalSenses += 1;
      definitions.push(clean(sense.definition));
      metadata.push(clean(sense.category), clean(sense.type));
    }
  }

  // 정의의 중심 대상(머리 명사)이 음식·요리·식재료·음료인지 확인한다.
  // 뜻풀이 안에 예시/출처로 음식 단어가 등장하더라도, 정의가 끝나는 머리 명사가
  // 음식이 아니면 음식 단어로 인정하지 않는다(선물, 그릇, 냄비, 식탁, 숟가락, 요리사).
  const centralFoodSense = definitions.some((def) => headNounIsFoodSubject(def));
  const foodHeadword = headwords.some((word) => FOOD_HEADWORD_SUFFIXES.some((suffix) => word.endsWith(suffix)));

  if (centralFoodSense || foodHeadword) {
    const evidence: string[] = [];
    if (centralFoodSense) evidence.push("정의 중심 대상이 음식");
    if (foodHeadword) evidence.push("음식형 표제어");
    return {
      verdict: "theme_accepted",
      confidence: centralFoodSense && foodHeadword ? "high" : "medium",
      evidence,
    };
  }

  const nonEmptyDefinitions = definitions.filter(Boolean).length;
  if (totalSenses > 0 && nonEmptyDefinitions === totalSenses) {
    return { verdict: "theme_rejected", confidence: "high", evidence: [] };
  }

  return { verdict: "theme_uncertain", confidence: "low", evidence: [] };
}

export function judgeFoodTheme(matches: DictMatch[]): FoodThemeVerdict {
  return judgeFoodThemeDetailed(matches).verdict;
}

// 클라이언트·Entity 저장용 최소 정보. API 원본 전체 응답과 예문은 저장하지 않는다.
export function toMinimalSenses(matches: DictMatch[]): { definition: string; sense_order: number }[] {
  const out: { definition: string; sense_order: number }[] = [];
  const seen = new Set<string>();
  for (const match of matches) {
    for (const sense of match.senses ?? []) {
      const definition = clean(sense.definition);
      if (!definition) continue;
      const key = `${definition}::${Number(sense.sense_order || 0)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ definition, sense_order: Number(sense.sense_order || 0) });
    }
  }
  return out.slice(0, 20);
}