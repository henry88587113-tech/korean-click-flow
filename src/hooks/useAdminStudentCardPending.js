import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { createRefreshGuard } from "@/lib/refreshGuard";

/**
 * 관리자 전체 현황용 학생증 집계 훅.
 * - 심사 대기(pendingReview) = submitted + under_review  ← 전체 현황 카드 표시
 * - 발급 대기(approvedQueue) = approved                   ← 학생증 관리 화면 별도 표시
 * - 발급 완료(issuedCount) = issued
 * 30초 자동 갱신.
 */
export function useAdminStudentCardPending() {
  const [counts, setCounts] = useState({
    pendingReview: 0,
    approvedQueue: 0,
    issuedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const firstRef = useRef(true);

  const fetch = useCallback(async () => {
    if (firstRef.current) setLoading(true);
    setError(false);
    try {
      const apps = await base44.entities.StudentCardApplication.list("-created_date", 500);
      const arr = Array.isArray(apps) ? apps : [];
      setCounts({
        pendingReview: arr.filter((a) =>
          ["submitted", "under_review"].includes(a.status)
        ).length,
        approvedQueue: arr.filter((a) => a.status === "approved").length,
        issuedCount: arr.filter((a) => a.status === "issued").length,
      });
    } catch (e) {
      // 실패 시 기존 카운트 유지 + 오류 표시
      setError(true);
    } finally {
      firstRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch();
    const guard = createRefreshGuard();
    const id = window.setInterval(() => guard(fetch), 30000);
    return () => window.clearInterval(id);
  }, [fetch]);

  return { ...counts, loading, error, refetch: fetch };
}