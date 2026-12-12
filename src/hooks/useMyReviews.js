import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

export function useMyReviews() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await base44.entities.Review.filter(
        {}, "-created_date", 50, 0,
        ["id", "review_scope", "game_type", "rating", "title", "content",
         "status", "moderation_note", "created_date", "updated_date", "published_at"]
      );
      setReviews(Array.isArray(data) ? data : []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);
  return { reviews, loading, error, refetch: fetch };
}