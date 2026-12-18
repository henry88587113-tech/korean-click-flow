import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 전체 사용자 공개 랭킹 조회 훅
 * Backend Function getPublicRanking 호출 (tab / country 변경 시 재조회)
 */
export function usePublicRanking({ tab = "overall", country = "", course = "all" } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const payload = tab === "escape" ? { tab, course } : { tab, country };
      const response = await base44.functions.invoke("getPublicRanking", payload);
      const result = response?.data ?? response;
      if (!result || result.ok !== true) {
        throw new Error(result?.error || "랭킹 조회에 실패했습니다.");
      }
      setData(result);
    } catch (e) {
      setError(true);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tab, country, course]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { data, loading, error, refetch };
}