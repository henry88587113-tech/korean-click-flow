/**
 * FAQ 검색 공통 정규화·점수 계산 유틸.
 * searchFaqKnowledge Backend와 프론트엔드 메모리 검색이 공유한다.
 * Unicode 안전: 아랍어·미얀마어·힌디어·태국어 글자를 삭제하지 않는다.
 */

export type MatchLevel =
  | "question_exact"
  | "keyword"
  | "synonym"
  | "multi_token"
  | "single_token"
  | "question_partial"
  | "none";

/**
 * 한국어 검색 불용어.
 * 대상 명사 없이 일반 표현만 있는 검색어를 차단한다.
 */
export const KOREAN_STOPWORDS = new Set([
  "뭐", "무엇", "왜", "어디", "언제", "어떻게", "해요", "되나요",
  "알려줘", "사용", "사용해요", "어떤", "알려주세요", "가르쳐",
  "가르쳐주세요", "말해", "말해줘", "주세요", "어떤것", "뭔가",
  "뭐가", "뭐야", "뭐지", "어떡해", "어떡하지", "해줘", "해주세요",
]);

/**
 * 토큰 목록에서 한국어 불용어를 제거한다.
 */
export function removeKoreanStopwords(tokens: string[]): string[] {
  return tokens.filter((t) => !KOREAN_STOPWORDS.has(t));
}

/**
 * keywords/synonyms 구분자 분리.
 * | 파이프, 쉼표, 세미콜론을 모두 지원한다.
 * 원본 Unicode 보존, 중복 제거.
 */
export function splitFaqTerms(value: unknown): string[] {
  if (!value) return [];
  return Array.from(new Set(
    String(value)
      .split(/[|,;]/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0)
  ));
}

/**
 * 검색 정규화.
 * Unicode 보존, 영문 소문자화, 공백 축소, 일반 문장부호 제거.
 * 언어 문자와 숫자는 보존. 임의 번역/오타 생성 금지.
 */
export function normalizeFaqText(value: unknown): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[`~!@#$%^&*()_+=\[\]{}|\\;:'",.<>/?\u3000\u3001\u3002\uff0c\uff01\uff1f\uff1a\uff1b\uff08\uff09\u3008-\u3011]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 질문을 토큰 배열로 변환. 2자 이상만 유지.
 */
export function tokenizeFaqQuery(value: unknown): string[] {
  const n = normalizeFaqText(value);
  if (!n) return [];
  return n.split(" ").filter((t) => t.length >= 2);
}

/**
 * 한국어 조사(는, 가, 이, 을 등)를 고려한 토큰 접두사 매칭.
 * query 토큰이 question 토큰의 접두사이거나 그 반대인 경우 일치로 본다.
 * 길이 차이가 1~2일 때만 허용하여 무분별한 부분 일치를 차단한다.
 * "회의" vs "대회" → 접두사 관계 아님 → 불일치 (오탐 차단)
 * "결제" vs "결제가" → "결제가"가 "결제"로 시작 → 일치 (조사 처리)
 */
function tokenMatchQuestion(t: string, qTokens: string[]): boolean {
  if (t.length < 2) return false;
  for (const qt of qTokens) {
    if (qt.length < 2) continue;
    if (qt === t) return true;
    const diff = Math.abs(qt.length - t.length);
    if (diff >= 1 && diff <= 2) {
      if (qt.startsWith(t) || t.startsWith(qt)) return true;
    }
  }
  return false;
}

/**
 * 단일 FAQ 항목 점수 계산.
 *
 * 점수 기준:
 * - question 완전 일치: +120 (high 가능)
 * - keyword 완전 일치: +55 (high 가능)
 * - synonym 완전 일치: +45 (high 가능)
 * - 토큰 2개+ 완전/접두사 일치: +40 (high 가능, multi_token)
 * - 토큰 1개 완전/접두사 일치: +20 (medium, single_token)
 * - question 부분 포함(다어구, 4자+): +30 (medium, question_partial)
 *
 * 보너스 (콘텐츠 일치 시에만):
 * - category 일치: +15
 * - subcategory 일치: +10
 * - priority: 최대 +10
 *
 * 콘텐츠 일치가 없으면 보너스 점수를 부여하지 않는다.
 * keyword/synonym은 완전 토큰 일치만 허용 (부분 문자열 금지).
 */
export function scoreFaqItem(
  faq: any,
  queryNorm: string,
  queryTokens: string[],
  category: string
): { score: number; matchLevel: MatchLevel; contentMatched: boolean } {
  let score = 0;
  let matchLevel: MatchLevel = "none";
  let contentMatched = false;

  const q = normalizeFaqText(faq.question || "");
  const kwTokens = splitFaqTerms(faq.keywords || "").map((t) => normalizeFaqText(t)).filter(Boolean);
  const synTokens = splitFaqTerms(faq.synonyms || "").map((t) => normalizeFaqText(t)).filter(Boolean);
  const sub = normalizeFaqText(faq.subcategory || "");
  const cat = faq.category || "";
  const qTokens = q.split(" ").filter((t) => t.length > 0);

  // 1. question exact match → high 가능
  if (q && q === queryNorm) {
    score += 120;
    matchLevel = "question_exact";
    contentMatched = true;
  }

  // 2. keyword exact match (완전 일치만) → high 가능
  if (!contentMatched) {
    for (const kw of kwTokens) {
      if (kw === queryNorm) {
        score += 55;
        matchLevel = "keyword";
        contentMatched = true;
        break;
      }
    }
  }

  // 3. synonym exact match (완전 일치만) → high 가능
  if (!contentMatched) {
    for (const syn of synTokens) {
      if (syn === queryNorm) {
        score += 45;
        matchLevel = "synonym";
        contentMatched = true;
        break;
      }
    }
  }

  // 4. 토큰 일치 (keyword/synonym 완전 일치, question 접두사 일치)
  let tokenMatchCount = 0;
  for (const t of queryTokens) {
    if (t.length < 2) continue;
    let matched = false;
    if (kwTokens.includes(t)) matched = true;
    if (!matched && synTokens.includes(t)) matched = true;
    if (!matched && tokenMatchQuestion(t, qTokens)) matched = true;
    if (matched) tokenMatchCount++;
  }

  if (!contentMatched) {
    if (tokenMatchCount >= 2) {
      score += 40;
      matchLevel = "multi_token";
      contentMatched = true;
    } else if (tokenMatchCount === 1) {
      score += 20;
      matchLevel = "single_token";
      contentMatched = true;
    }
  }

  // 5. question partial (다어구, 4자 이상만) → medium
  if (!contentMatched && q && queryNorm.length >= 4 && queryNorm.includes(" ") && q.includes(queryNorm)) {
    score += 30;
    matchLevel = "question_partial";
    contentMatched = true;
  }

  // 6. 보너스 (콘텐츠 일치 시에만)
  if (contentMatched) {
    if (category && cat === category) score += 15;

    if (sub && queryNorm.length >= 2) {
      const subTokens = sub.split(" ").filter((t) => t.length > 0);
      const subHit = subTokens.some((st) => {
        if (st === queryNorm) return true;
        if (st.length >= 2 && queryNorm.length >= 2) {
          const d = Math.abs(st.length - queryNorm.length);
          return d >= 1 && d <= 2 && (st.startsWith(queryNorm) || queryNorm.startsWith(st));
        }
        return false;
      });
      if (subHit) score += 10;
    }

    const pr = Number(faq.priority || 100);
    if (pr >= 1 && pr <= 100) score += Math.round((pr / 100) * 10);
  }

  return { score, matchLevel, contentMatched };
}

/**
 * confidence 계산.
 * - 콘텐츠 일치 없음 (category/priority만) → low
 * - 2+ 콘텐츠 일치 → medium (자동 답변 금지, 후보 표시)
 * - 1 일치 + question/keyword/synonym/multi_token → high (자동 답변)
 * - 1 일치 + single_token/question_partial → medium
 */
export function computeConfidence(
  bestScore: number,
  secondScore: number,
  bestMatchLevel: MatchLevel,
  contentMatchCount: number
): "high" | "medium" | "low" {
  if (bestScore <= 0) return "low";

  // 콘텐츠 일치 없음 → low (category/priority만으로는 high/medium 금지)
  if (bestMatchLevel === "none") return "low";

  // 2+ 콘텐츠 일치 → medium
  if (contentMatchCount > 1) return "medium";

  // 1 콘텐츠 일치 + high 가능 매치
  if (
    bestMatchLevel === "question_exact" ||
    bestMatchLevel === "keyword" ||
    bestMatchLevel === "synonym" ||
    bestMatchLevel === "multi_token"
  ) {
    return "high";
  }

  // single_token, question_partial → medium
  return "medium";
}