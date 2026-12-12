/**
 * FAQ 검색 공통 정규화·점수 계산 유틸 (프론트엔드 JS 버전).
 * base44/shared/faqTextUtils.ts와 동일 로직.
 * Unicode 안전: 아랍어·미얀마어·힌디어·태국어 글자를 삭제하지 않는다.
 */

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
export function removeKoreanStopwords(tokens) {
  return tokens.filter((t) => !KOREAN_STOPWORDS.has(t));
}

/**
 * keywords/synonyms 구분자 분리.
 * | 파이프, 쉼표, 세미콜론을 모두 지원한다.
 * 원본 Unicode 보존, 중복 제거.
 */
export function splitFaqTerms(value) {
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
export function normalizeFaqText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[`~!@#$%^&*()_+=\[\]{}|\\;:'",.<>/?\u3000\u3001\u3002\uff0c\uff01\uff1f\uff1a\uff1b\uff08\uff09\u3008-\u3011]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 질문을 토큰 배열로 변환. 2자 이상만 유지.
 */
export function tokenizeFaqQuery(value) {
  const n = normalizeFaqText(value);
  if (!n) return [];
  return n.split(" ").filter((t) => t.length >= 2);
}

/**
 * 한국어 조사(는, 가, 이, 을 등)를 고려한 토큰 접두사 매칭.
 * 길이 차이 1~2일 때만 접두사 일치를 허용한다.
 * "회의" vs "대회" → 접두사 관계 아님 → 불일치
 * "결제" vs "결제가" → 접두사 일치 → 일치
 */
function tokenMatchQuestion(t, qTokens) {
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
 * keyword/synonym은 완전 토큰 일치만, question은 접두사 일치 허용.
 * 콘텐츠 일치가 없으면 보너스 점수를 부여하지 않는다.
 */
export function scoreFaqItem(faq, queryNorm, queryTokens, category) {
  let score = 0;
  let matchLevel = "none";
  let contentMatched = false;

  const q = normalizeFaqText(faq.question || "");
  const kwTokens = splitFaqTerms(faq.keywords || "").map((t) => normalizeFaqText(t)).filter(Boolean);
  const synTokens = splitFaqTerms(faq.synonyms || "").map((t) => normalizeFaqText(t)).filter(Boolean);
  const sub = normalizeFaqText(faq.subcategory || "");
  const cat = faq.category || "";
  const qTokens = q.split(" ").filter((t) => t.length > 0);

  // 1. question exact match
  if (q && q === queryNorm) {
    score += 120;
    matchLevel = "question_exact";
    contentMatched = true;
  }

  // 2. keyword exact match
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

  // 3. synonym exact match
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

  // 4. 토큰 일치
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

  // 5. question partial (다어구, 4자+)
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
 * 콘텐츠 일치 없음 → low, 2+ 일치 → medium,
 * 1 일치 + exact/multi_token → high, 1 일치 + single/partial → medium
 */
export function computeConfidence(bestScore, secondScore, bestMatchLevel, contentMatchCount) {
  if (bestScore <= 0) return "low";
  if (bestMatchLevel === "none") return "low";
  if (contentMatchCount > 1) return "medium";
  if (
    bestMatchLevel === "question_exact" ||
    bestMatchLevel === "keyword" ||
    bestMatchLevel === "synonym" ||
    bestMatchLevel === "multi_token"
  ) {
    return "high";
  }
  return "medium";
}