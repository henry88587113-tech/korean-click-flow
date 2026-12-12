import { useCallback, useEffect, useState } from "react";
import { fetchPublicReviews } from "@/services/reviewService";
import { PUBLIC_SURVEY_REVIEWS, toDisplayReview } from "@/data/publicSurveyReviews";
import { dedupeReviewsById } from "@/lib/reviewStats";

// Backend 단일 호출 한도(50)에 맞춰 전체 published 후기를 수집한다.
async function fetchAllDbReviews() {
  const limit = 50;
  const all = [];
  let page = 1;
  for (;;) {
    const data = await fetchPublicReviews({ page, limit });
    const items = data.items || [];
    all.push(...items);
    if (!data.has_more || items.length === 0) break;
    page += 1;
  }
  return all;
}

/**
 * /reviews 화면의 최종 후기 dataset (single source of truth).
 * 공통 설문 후기 + DB published 후기를 병합하고 id 기준 dedupe한다.
 * 상단 통계와 후기 목록이 모두 이 dataset 기준으로 계산된다.
 */
export function useMergedPublicReviews() {
  const [dbReviews, setDbReviews] = useState(null); // null = loading
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    setError(false);
    try {
      setDbReviews(await fetchAllDbReviews());
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const reviews =
    dbReviews === null
      ? null
      : dedupeReviewsById([
          ...PUBLIC_SURVEY_REVIEWS.map(toDisplayReview),
          ...dbReviews,
        ]);

  return { reviews, loading: dbReviews === null, error, refetch: fetch };
}