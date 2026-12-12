import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 개인 학습 성장 리포트 조회.
 * - userId 없음: 본인 리포트 (학생 마이페이지용)
 * - userId 있음: 관리자가 학생 상세 성장 리포트 조회
 * - enabled: Dialog 열림 등 실제 조회가 필요할 때만 호출
 */
export function useGrowthReport(userId, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await base44.functions.invoke(
        "getGrowthReport",
        userId ? { userId } : {}
      );
      if (res.data?.ok) {
        setData(res.data);
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!enabled) return;
    fetch();
  }, [enabled, fetch]);

  return { data, loading, error, refetch: fetch };
}