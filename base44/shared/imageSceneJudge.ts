/**
 * 이미지 장면 문장 입력(image_word_typing intermediate/advanced) 판정 공유 단일 원본.
 *
 * - React/DOM/SDK에 의존하지 않는 순수 TypeScript 함수.
 * - 클라이언트(src/lib/imageSceneTypingUtils.js)와 Backend(judgeImageSceneAnswer)가
 *   동일한 정규화·매칭 로직을 사용한다.
 * - runtime AI 호출 없음. 사전 저장된 accepted_patterns / meaning_groups / concept_slots 기반 deterministic 판정.
 * - 기존 beginner imageWordTypingUtils.js / imageWordDictionary.ts 에 영향을 주지 않는다.
 */

/** 한국어 문장부호 정규화 (전각→반각, 연속 정리). 원문은 별도 보존한다. */
export function normalizePunctuation(text: string): string {
  let s = String(text ?? "");
  s = s.replace(/\uFF0E/g, ".");
  s = s.replace(/\uFF0C/g, ",");
  s = s.replace(/\uFF01/g, "!");
  s = s.replace(/\uFF1F/g, "?");
  s = s.replace(/\u3001/g, ",");
  s = s.replace(/\u3002/g, ".");
  s = s.replace(/\.+/g, ".");
  s = s.replace(/,+/g, ",");
  s = s.replace(/!+/g, "!");
  s = s.replace(/\?+/g, "?");
  return s;
}

/** 한국어 텍스트 정규화: NFKC + 문장부호 + 공백 단일화. */
export function normalizeKoreanText(text: string): string {
  let s = String(text ?? "").normalize("NFKC");
  s = normalizePunctuation(s);
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

/** 비교용 강정규화: 공백·문장부호 완전 제거 (의미 비교용). */
export function normalizeForCompare(text: string): string {
  let s = normalizeKoreanText(text);
  s = s.replace(/[\s.,!?'"\-()]/g, "");
  return s;
}

/** 입력이 하나의 accepted pattern(정문 + 별칭)에 해당하는지 확인. */
export function matchPattern(
  input: string,
  sentence: string,
  aliases: string[] = []
): boolean {
  const inputN = normalizeForCompare(input);
  if (!inputN) return false;
  const candidates = [sentence, ...aliases].map((v) => normalizeForCompare(v)).filter((v) => v.length > 0);
  return candidates.includes(inputN);
}

export type ReasonCode =
  | "matched"
  | "no_match"
  | "empty"
  | "duplicate_group"
  | "invalid_difficulty"
  | "no_accepted_patterns";

export interface SceneJudgment {
  valid: boolean;
  meaningGroup: string | null;
  detailScore: number;
  reasonCode: ReasonCode;
  matchedPattern: string | null;
}

/** Intermediate 판정: 입력이 accepted_sentences 중 하나에 매칭되면 valid + 의미 그룹 반환. */
export function judgeSceneSentence(
  input: string,
  acceptedSentences: Array<{ sentence: string; aliases?: string[]; group: string }>
): SceneJudgment {
  if (!input || !String(input).trim()) {
    return { valid: false, meaningGroup: null, detailScore: 0, reasonCode: "empty", matchedPattern: null };
  }
  if (!Array.isArray(acceptedSentences) || acceptedSentences.length === 0) {
    return { valid: false, meaningGroup: null, detailScore: 0, reasonCode: "no_accepted_patterns", matchedPattern: null };
  }
  for (const item of acceptedSentences) {
    if (!item || !item.sentence) continue;
    const aliases = Array.isArray(item.aliases) ? item.aliases : [];
    if (matchPattern(input, item.sentence, aliases)) {
      return {
        valid: true,
        meaningGroup: String(item.group || ""),
        detailScore: 1,
        reasonCode: "matched",
        matchedPattern: item.sentence,
      };
    }
  }
  return { valid: false, meaningGroup: null, detailScore: 0, reasonCode: "no_match", matchedPattern: null };
}

/** Advanced 판정: 입력이 accepted_expressions 중 하나에 매칭되면 valid + 사전 지정 detail_score 반환. */
export function judgeSceneExpression(
  input: string,
  acceptedExpressions: Array<{ sentence: string; aliases?: string[]; group: string; detail_score?: number }>
): SceneJudgment {
  if (!input || !String(input).trim()) {
    return { valid: false, meaningGroup: null, detailScore: 0, reasonCode: "empty", matchedPattern: null };
  }
  if (!Array.isArray(acceptedExpressions) || acceptedExpressions.length === 0) {
    return { valid: false, meaningGroup: null, detailScore: 0, reasonCode: "no_accepted_patterns", matchedPattern: null };
  }
  for (const item of acceptedExpressions) {
    if (!item || !item.sentence) continue;
    const aliases = Array.isArray(item.aliases) ? item.aliases : [];
    if (matchPattern(input, item.sentence, aliases)) {
      return {
        valid: true,
        meaningGroup: String(item.group || ""),
        detailScore: Number(item.detail_score) || 1,
        reasonCode: "matched",
        matchedPattern: item.sentence,
      };
    }
  }
  return { valid: false, meaningGroup: null, detailScore: 0, reasonCode: "no_match", matchedPattern: null };
}

/** Concept slot 종류 (detail score 계산용 구조). */
export const CONCEPT_SLOTS = ["person", "place", "action", "object", "state", "extra"] as const;
export type ConceptSlot = (typeof CONCEPT_SLOTS)[number];

export interface ConceptSlots {
  person: boolean;
  place: boolean;
  action: boolean;
  object: boolean;
  state: boolean;
  extra: boolean;
}

const PERSON_KEYWORDS = ["아이", "여자", "남자", "사람", "할머니", "할아버지", "학생", "선생님", "손님", "요리사", "청년", "아저씨", "아주머니", "아이들", "사람들"];

/**
 * 한국어 조사/어미 기반 concept slot 추출 (deterministic heuristic).
 * 실제 detail score는 사전 저장된 accepted_expression.detail_score가 권위값이며,
 * 이 함수는 보조 검증/표시용으로 독립적으로 slot 개수를 센다.
 */
export function extractConceptSlots(sentence: string): ConceptSlots {
  const s = normalizeKoreanText(sentence);
  const slots: ConceptSlots = {
    person: false,
    place: false,
    action: false,
    object: false,
    state: false,
    extra: false,
  };
  if (!s) return slots;

  // person: 인물 키워드 + 주격 조사
  if (PERSON_KEYWORDS.some((kw) => s.includes(kw))) slots.person = true;

  // place: 장소 부사 조사 (에/에서) — 단, 방향/시간 에와 구분은 heuristic
  if (/(에서|에\s)/.test(s) || /(?:공원|부엌|방|거실|학교|시장|길|바깥|안|밖)\s?(에|에서)/.test(s)) slots.place = true;

  // action: 한국어 종결 어미 (~아요/~어요/~해요/~타요/~있어요/~고 있어요)
  if (/(아요|어요|해요| 타요| 탑니다| 있어요| 하고 있어요| 고 있어요| 타고 있어요)$/.test(s) || /요\.$/.test(s)) slots.action = true;

  // object: 목적격 조사 (을/를)
  if (/(을|를)\s/.test(s) || /(을|를)$/.test(s)) slots.object = true;

  // state: 연결/상태 (고/며/앉아/서서/입고)
  if (/(고|며| 앉아| 서서| 입고| 쓰고)/.test(s)) slots.state = true;

  // extra: 도구/방법/추가 정보 (으로/로 + 명사). 문장 길이만으로 가산하지 않는다.
  if (/(으로|로\s)/.test(s) && /(볶|만들|자르|썰)/.test(s)) slots.extra = true;

  return slots;
}

/** Concept slot 개수 → detail score (1~3). 사전 저장값이 권위지만 보조용으로 제공. */
export function computeDetailScore(sentence: string): number {
  const slots = extractConceptSlots(sentence);
  const count = CONCEPT_SLOTS.filter((k) => slots[k]).length;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  return 3;
}

/** 두 판정 결과가 같은 의미 그룹인지 확인 (중복 답변 방지). */
export function isSameMeaningGroup(a: SceneJudgment, b: SceneJudgment): boolean {
  if (!a || !b) return false;
  if (!a.meaningGroup || !b.meaningGroup) return false;
  return a.meaningGroup === b.meaningGroup;
}