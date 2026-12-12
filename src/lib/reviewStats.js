/**
 * /reviews 전용 통계/필터 helper.
 * 상단 통계(총 후기 수, 평균 별점, 별점 분포)와 후기 목록이
 * 반드시 동일한 최종 표시 dataset(visibleReviews)을 기준으로 계산되도록 한다.
 */

// 동일 id 중복 표시 방지. 첫 번째 항목을 유지한다(설문 후기가 앞에 오므로 우선).
export function dedupeReviewsById(reviews) {
  const seen = new Set();
  const result = [];
  for (const r of reviews || []) {
    if (!r || !r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    result.push(r);
  }
  return result;
}

/**
 * 전체 공개 후기 기준 통계.
 * - total_count: 모든 공개 후기 수
 * - rating이 실제 존재하는 후기만 평균/분포 계산에 포함 (임의 부여 금지)
 */
export function computeReviewStats(reviews) {
  const list = reviews || [];
  const rated = list.filter((r) => typeof r.rating === "number");
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of rated) {
    const bucket = Math.min(5, Math.max(1, Math.round(r.rating)));
    distribution[bucket] += 1;
    sum += r.rating;
  }
  return {
    total_count: list.length,
    rating_count: rated.length,
    avg_rating: rated.length ? sum / rated.length : 0,
    rating_distribution: distribution,
  };
}

/**
 * 필터/검색/정렬을 화면 dataset에 적용한다(원본 배열을 변경하지 않는다).
 * 설문 후기 등 scope/game_type 정보가 없는 항목은 해당 필터에서 자연히 제외된다.
 */
export function applyReviewFilters(reviews, { scope, gameType, rating, search, sort } = {}) {
  let list = reviews || [];
  if (scope) list = list.filter((r) => r.review_scope === scope);
  if (gameType) list = list.filter((r) => r.game_type === gameType);
  if (rating) list = list.filter((r) => r.rating === Number(rating));
  const q = (search || "").trim().toLowerCase();
  if (q) {
    list = list.filter(
      (r) =>
        (r.title || "").toLowerCase().includes(q) ||
        (r.content || "").toLowerCase().includes(q)
    );
  }
  if (sort === "rating_high") {
    list = [...list].sort((a, b) => (b.rating || 0) - (a.rating || 0));
  } else if (sort === "rating_low") {
    list = [...list].sort((a, b) => (a.rating || 0) - (b.rating || 0));
  } else if (sort === "helpful") {
    list = [...list].sort((a, b) => (b.helpful_count || 0) - (a.helpful_count || 0));
  }
  return list;
}