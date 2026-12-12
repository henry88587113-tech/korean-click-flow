import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { fetchReviewSummary } from "@/services/reviewService";
import { createRefreshGuard } from "@/lib/refreshGuard";

export function useAdminReviews() {
  const [reviews, setReviews] = useState([]);
  const [reports, setReports] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const firstRef = useRef(true);

  const fetch = useCallback(async () => {
    if (firstRef.current) setLoading(true);
    setError(false);
    try {
      const [reviewData, reportData, summaryData] = await Promise.all([
        base44.entities.Review.filter(
          {}, "-created_date", 500, 0,
          ["id", "owner_user_id", "review_scope", "game_type", "rating", "title", "content",
           "country_code", "level_code", "status", "is_featured", "helpful_count",
           "report_count", "created_date", "updated_date", "published_at",
           "moderated_at", "moderated_by", "moderation_note"]
        ),
        base44.entities.ReviewReport.filter(
          {}, "-created_date", 500, 0,
          ["id", "review_id", "reporter_user_id", "reason_type", "description",
           "status", "created_date", "reviewed_at", "reviewed_by", "admin_note"]
        ).catch(() => []),
        fetchReviewSummary().catch(() => ({ summary: null })),
      ]);

      setReviews(Array.isArray(reviewData) ? reviewData : []);
      setReports(Array.isArray(reportData) ? reportData : []);
      setSummary(summaryData?.summary || null);
      setLastUpdated(new Date().toISOString());
    } catch {
      // 실패 시 기존 목록 유지 + 오류 표시
      setError(true);
    } finally {
      firstRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  // 30초 자동 갱신 (요청 중첩·숨김 탭 스킵)
  useEffect(() => {
    const guard = createRefreshGuard();
    const id = setInterval(() => guard(fetch), 30000);
    return () => clearInterval(id);
  }, [fetch]);

  return { reviews, reports, summary, loading, error, lastUpdated, refetch: fetch };
}