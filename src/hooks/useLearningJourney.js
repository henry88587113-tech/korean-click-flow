import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 통합 학습 여정 조회 (시험·레벨테스트·교재·듣기 기록).
 * - userId 없음: 본인 여정 (마이페이지)
 * - userId 있음: 관리자가 회원 1명 여정 조회 (서버에서 role 확인)
 * - enabled: 실제 조회가 필요한 시점(상세 열림 등)에만 호출
 */
export function useLearningJourney(userId, enabled = true) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetchJourney = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await base44.functions.invoke("getLearningJourney", userId ? { userId } : {});
      if (res.data?.ok) setData(res.data);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!enabled) return;
    fetchJourney();
  }, [enabled, fetchJourney]);

  return { data, loading, error, refetch: fetchJourney };
}