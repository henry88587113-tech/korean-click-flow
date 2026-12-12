import { useState, useEffect, useCallback } from "react";
import { fetchGameRanking } from "@/services/rankingService";

/**
 * 게임 랭킹 조회 훅
 * 종합 순위, 게임별 최고점, 게임별 순위를 Backend Function에서 조회합니다.
 */
export function useMyRanking() {
  const [ranking, setRanking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchRanking = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchGameRanking();
      setRanking(data);
    } catch (e) {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRanking();
  }, [fetchRanking]);

  return {
    ranking,
    loading,
    error,
    refetch: fetchRanking,
  };
}