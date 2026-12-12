/**
 * 메모리 기반 FAQ 검색 (DB 미접근).
 * CSV 미리보기 데이터를 직접 검색하여 테스트한다.
 * searchFaqKnowledge Backend와 동일한 점수·정책 로직을 사용한다.
 */
import {
  scoreFaqItem,
  computeConfidence,
  normalizeFaqText,
  tokenizeFaqQuery,
  removeKoreanStopwords,
} from "./faqTextUtils";

function mapItem(r, score, matchLevel) {
  return {
    id: r.id || `csv:${r.faq_group_id}:${r.language_code}`,
    faq_group_id: r.faq_group_id,
    language_code: r.language_code,
    category: r.category,
    subcategory: r.subcategory || "",
    question: r.question,
    answer: r.answer,
    action_label: r.action_label || "",
    action_path: r.action_path || "",
    priority: r.priority,
    score,
    match_level: matchLevel,
  };
}

function searchPool(pool, queryNorm, queryTokens, category) {
  return pool
    .map((r) => {
      const { score, matchLevel, contentMatched } = scoreFaqItem(r, queryNorm, queryTokens, category);
      return { r, score, matchLevel, contentMatched };
    })
    .filter((x) => x.contentMatched && x.score > 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * 단일 검색.
 * 불용어 처리 후 의미 토큰이 없으면 stopword_only 에러를 반환한다.
 */
export function memorySearchFaq(rows, query, languageCode, category = "", limit = 5) {
  const q = String(query || "").trim();

  const queryTokens = tokenizeFaqQuery(q);
  const meaningfulTokens = removeKoreanStopwords(queryTokens);

  // 불용어만 있거나 검색어가 너무 짧으면 검색 중단
  if (q.length < 1 || meaningfulTokens.length === 0) {
    return {
      ok: false,
      error: "stopword_only",
      message: "궁금한 대상을 함께 입력해 주세요. 예: 학생증 신청, 결제 실패",
    };
  }

  // 의미 토큰으로 effective query 재구성
  const effectiveQuery = meaningfulTokens.join(" ");
  const queryNorm = normalizeFaqText(effectiveQuery);
  const effectiveTokens = meaningfulTokens;

  const all = Array.isArray(rows) ? rows : [];

  // 1차: 선택 언어에서 검색 (active만)
  let pool = all.filter((r) => r.status === "active" && r.language_code === languageCode);
  if (category) pool = pool.filter((r) => r.category === category);

  let scored = searchPool(pool, queryNorm, effectiveTokens, category);
  let fallback = false;
  let fallbackLang = "";

  // 2차 fallback: 영어
  if (scored.length === 0 && languageCode !== "en") {
    const enPool = all.filter((r) => r.status === "active" && r.language_code === "en");
    scored = searchPool(enPool, queryNorm, effectiveTokens, category);
    if (scored.length > 0) {
      fallback = true;
      fallbackLang = "en";
    }
  }

  // 3차 fallback: 한국어
  if (scored.length === 0 && languageCode !== "ko") {
    const koPool = all.filter((r) => r.status === "active" && r.language_code === "ko");
    scored = searchPool(koPool, queryNorm, effectiveTokens, category);
    if (scored.length > 0) {
      fallback = true;
      fallbackLang = "ko";
    }
  }

  const actualMatchCount = scored.length;
  const bestScore = actualMatchCount > 0 ? scored[0].score : 0;
  const secondScore = actualMatchCount > 1 ? scored[1].score : 0;
  const bestMatchLevel = actualMatchCount > 0 ? scored[0].matchLevel : "none";
  const contentMatchCount = actualMatchCount;
  const confidence = computeConfidence(bestScore, secondScore, bestMatchLevel, contentMatchCount);

  return {
    ok: true,
    mode: "search",
    confidence,
    score: bestScore,
    second_score: secondScore,
    matches: scored.slice(0, limit).map((x) => mapItem(x.r, x.score, x.matchLevel)),
    actual_match_count: actualMatchCount,
    displayed_candidate_count: Math.min(actualMatchCount, limit),
    auto_answer: confidence === "high",
    fallback,
    fallback_language: fallbackLang,
    query: q,
    language_code: languageCode,
  };
}

/**
 * 여러 질문을 일괄 테스트.
 */
export function batchMemorySearch(rows, testCases) {
  return testCases.map((tc) => {
    const result = memorySearchFaq(rows, tc.query, tc.languageCode || "ko", tc.category || "");
    if (!result.ok) {
      return {
        query: tc.query,
        language_code: tc.languageCode || "ko",
        top_faq_id: null,
        top_score: 0,
        second_score: 0,
        score_gap: 0,
        confidence: "low",
        actual_match_count: 0,
        displayed_candidate_count: 0,
        auto_answer: false,
        fallback: false,
        fallback_language: "",
        error: result.error,
      };
    }
    const topScore = result.score;
    const secondScore = result.second_score;
    return {
      query: tc.query,
      language_code: tc.languageCode || "ko",
      top_faq_id: result.matches.length > 0 ? result.matches[0].id : null,
      top_score: topScore,
      second_score: secondScore,
      score_gap: topScore - secondScore,
      confidence: result.confidence,
      actual_match_count: result.actual_match_count,
      displayed_candidate_count: result.displayed_candidate_count,
      auto_answer: result.auto_answer,
      fallback: result.fallback,
      fallback_language: result.fallback_language,
    };
  });
}

// 오탐 방지 테스트 + 정상 검색 테스트
export const KOREAN_TEST_QUERIES = [
  // 오탐 방지 (모두 low, 자동답변 false)
  "뭐", "의사소통", "회의", "사용해요",
  // 정상 검색
  "말문클릭", "학생증", "학생증 자격", "게임 점수", "점수 저장 안됨",
  "랭킹", "랭킹 점수", "결제", "결제 실패", "가격", "후기", "후기 작성",
  "대회", "대회 참가", "배틀링고", "로그인", "로그인 안됨", "버그", "버그 신고", "개인정보",
];

export const ENGLISH_TEST_QUERIES = [
  "Malmoon Click", "student ID", "game score", "score not saved",
  "ranking", "payment failed", "price", "review",
  "tournament", "BattleLingo", "cannot login", "report bug", "password",
];