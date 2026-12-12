import { useState, useEffect, useCallback } from "react";
import { fetchPublicReviews, fetchReviewSummary } from "@/services/reviewService";

export function usePublicReviews({ scope, gameType, sort, search, page } = {}) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchPublicReviews({
        scope,
        game_type: gameType,
        sort,
        search: search || undefined,
        page: page || 1,
        limit: 20,
      });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setHasMore(data.has_more || false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [scope, gameType, sort, search, page]);

  useEffect(() => { fetch(); }, [fetch]);
  return { items, total, hasMore, loading, error, refetch: fetch };
}

export function useReviewSummary() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchReviewSummary();
      setSummary(data.summary);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);
  return { summary, loading, error, refetch: fetch };
}