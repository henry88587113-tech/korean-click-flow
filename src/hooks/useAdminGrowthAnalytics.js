import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 관리자: 전체 학습자 학습 성장 분석 데이터 조회 (V2: 분석 대상 필터 지원).
 * 서버(getAdminGrowthAnalytics)에서 집계된 결과만 받아온다.
 * audience: "learner"(실제 학습자, 기본값) | "all" | "internal"
 */
export function useAdminGrowthAnalytics(audience = "learner") {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await base44.functions.invoke("getAdminGrowthAnalytics", { audience });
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
  }, [audience]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return { data, loading, error, refetch: fetch };
}