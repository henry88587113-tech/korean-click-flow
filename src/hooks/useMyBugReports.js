import { useState, useEffect, useCallback } from "react";
import { listMyBugReports } from "@/services/bugReportService";

/**
 * 학생 본인 버그 신고 목록 조회 훅.
 */
export function useMyBugReports() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await listMyBugReports();
      if (!res?.ok) throw new Error(res?.error || "failed");
      setItems(res.items || []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { items, loading, error, refetch };
}