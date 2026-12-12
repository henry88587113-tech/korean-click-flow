import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";

const json = (d: unknown, s = 200) => Response.json(d, { status: s });
const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const VALID_LANGS = ["ko", "en", "my", "ar", "hi", "vi", "zh-CN", "ja", "th", "id", "fil"];
const VALID_CATEGORIES = ["general", "student_card", "game", "ranking", "payment", "pricing", "review", "tournament", "battlelingo", "account", "bug", "privacy"];

const KOREAN_STOPWORDS = new Set([
  "뭐", "무엇", "왜", "어디", "언제", "어떻게", "해요", "되나요",
  "알려줘", "사용", "사용해요", "어떤", "알려주세요", "가르쳐",
  "가르쳐주세요", "말해", "말해줘", "주세요", "어떤것", "뭔가",
  "뭐가", "뭐야", "뭐지", "어떡해", "어떡하지", "해줘", "해주세요",
]);

// === 정규화·토큰·점수 로직 (base44/shared/faqTextUtils.ts와 동일) ===

function splitFaqTerms(value: unknown): string[] {
  if (!value) return [];
  return Array.from(new Set(
    String(value).split(/[|,;]/).map((t) => t.trim()).filter((t) => t.length > 0)
  ));
}

function normalizeFaqText(value: unknown): string {
  return String(value || "")
    .toLowerCase()
    .replace(/[`~!@#$%^&*()_+=\[\]{}|\\;:'",.<>/?\u3000\u3001\u3002\uff0c\uff01\uff1f\uff1a\uff1b\uff08\uff09\u3008-\u3011]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeFaqQuery(value: unknown): string[] {
  const n = normalizeFaqText(value);
  if (!n) return [];
  return n.split(" ").filter((t) => t.length >= 2);
}

function removeKoreanStopwords(tokens: string[]): string[] {
  return tokens.filter((t) => !KOREAN_STOPWORDS.has(t));
}

type MatchLevel = "question_exact" | "keyword" | "synonym" | "multi_token" | "single_token" | "question_partial" | "none";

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

function scoreFaqItem(faq: any, queryNorm: string, queryTokens: string[], category: string): { score: number; matchLevel: MatchLevel; contentMatched: boolean } {
  let score = 0;
  let matchLevel: MatchLevel = "none";
  let contentMatched = false;

  const q = normalizeFaqText(faq.question || "");
  const kwTokens = splitFaqTerms(faq.keywords || "").map((t) => normalizeFaqText(t)).filter(Boolean);
  const synTokens = splitFaqTerms(faq.synonyms || "").map((t) => normalizeFaqText(t)).filter(Boolean);
  const sub = normalizeFaqText(faq.subcategory || "");
  const cat = faq.category || "";
  const qTokens = q.split(" ").filter((t) => t.length > 0);

  // 1. question exact
  if (q && q === queryNorm) {
    score += 120;
    matchLevel = "question_exact";
    contentMatched = true;
  }

  // 2. keyword exact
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

  // 3. synonym exact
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

function computeConfidence(bestScore: number, secondScore: number, bestMatchLevel: MatchLevel, contentMatchCount: number): "high" | "medium" | "low" {
  if (bestScore <= 0) return "low";
  if (bestMatchLevel === "none") return "low";
  if (contentMatchCount > 1) return "medium";
  if (bestMatchLevel === "question_exact" || bestMatchLevel === "keyword" || bestMatchLevel === "synonym" || bestMatchLevel === "multi_token") return "high";
  return "medium";
}

// === 응답 매핑 ===

function mapItem(r: any, score: number, matchLevel: string) {
  return {
    id: r.id,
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

function searchPool(pool: any[], queryNorm: string, queryTokens: string[], category: string) {
  return pool
    .map((r: any) => {
      const { score, matchLevel, contentMatched } = scoreFaqItem(r, queryNorm, queryTokens, category);
      return { r, score, matchLevel, contentMatched };
    })
    .filter((x: any) => x.contentMatched && x.score > 0)
    .sort((a: any, c: any) => c.score - a.score);
}

export default async function (req: Request): Promise<Response> {
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const base44 = createClientFromRequest(req);
    const b: any = await req.json().catch(() => ({}));
    const langRaw = clean(b.language_code, 12);
    const languageCode = VALID_LANGS.includes(langRaw) ? langRaw : "ko";
    const category = VALID_CATEGORIES.includes(b.category) ? b.category : "";
    const query = clean(b.query, 300);
    const currentPath = clean(b.current_path, 200);
    const limit = Math.min(Math.max(Number(b.limit) || 3, 1), 5);

    const rows = await base44.asServiceRole.entities.FaqKnowledge.filter({ status: "active" });
    const all = Array.isArray(rows) ? rows : [];

    // 추천 모드
    if (!query) {
      let pool = all.filter((r: any) => r.language_code === languageCode);
      if (category) pool = pool.filter((r: any) => r.category === category);
      pool.sort((a: any, c: any) => (c.priority || 100) - (a.priority || 100));
      const items = pool.slice(0, limit).map((r: any) => mapItem(r, 100, "recommend"));
      return json({
        ok: true, mode: "recommend",
        confidence: items.length > 0 ? "high" : "low",
        score: 100, second_score: 0,
        matches: items, auto_answer: items.length > 0,
        actual_match_count: items.length, displayed_candidate_count: items.length,
        fallback: false, fallback_language: "", current_path: currentPath,
      });
    }

    // 불용어 처리: 의미 토큰이 없으면 검색 중단
    const queryTokens = tokenizeFaqQuery(query);
    const meaningfulTokens = removeKoreanStopwords(queryTokens);
    if (meaningfulTokens.length === 0) {
      return json({
        ok: false, error: "stopword_only",
        message: "궁금한 대상을 함께 입력해 주세요. 예: 학생증 신청, 결제 실패",
      });
    }

    // 의미 토큰으로 effective query 재구성
    const effectiveQuery = meaningfulTokens.join(" ");
    const queryNorm = normalizeFaqText(effectiveQuery);
    const effectiveTokens = meaningfulTokens;

    // 1차: 선택 언어에서 검색
    let pool = all.filter((r: any) => r.language_code === languageCode);
    if (category) pool = pool.filter((r: any) => r.category === category);

    let scored = searchPool(pool, queryNorm, effectiveTokens, category);
    let fallback = false;
    let fallbackLang = "";

    // 2차 fallback: 영어
    if (scored.length === 0 && languageCode !== "en") {
      scored = searchPool(all.filter((r: any) => r.language_code === "en"), queryNorm, effectiveTokens, category);
      if (scored.length > 0) { fallback = true; fallbackLang = "en"; }
    }

    // 3차 fallback: 한국어
    if (scored.length === 0 && languageCode !== "ko") {
      scored = searchPool(all.filter((r: any) => r.language_code === "ko"), queryNorm, effectiveTokens, category);
      if (scored.length > 0) { fallback = true; fallbackLang = "ko"; }
    }

    const actualMatchCount = scored.length;
    const bestScore = actualMatchCount > 0 ? scored[0].score : 0;
    const secondScore = actualMatchCount > 1 ? scored[1].score : 0;
    const bestMatchLevel = actualMatchCount > 0 ? scored[0].matchLevel : "none";
    const confidence = computeConfidence(bestScore, secondScore, bestMatchLevel, actualMatchCount);

    return json({
      ok: true, mode: "search",
      confidence, score: bestScore, second_score: secondScore,
      matches: scored.slice(0, limit).map((x: any) => mapItem(x.r, x.score, x.matchLevel)),
      actual_match_count: actualMatchCount,
      displayed_candidate_count: Math.min(actualMatchCount, limit),
      auto_answer: confidence === "high",
      fallback, fallback_language: fallbackLang, current_path: currentPath,
    });
  } catch {
    return json({ ok: false, error: "internal_error" }, 500);
  }
}