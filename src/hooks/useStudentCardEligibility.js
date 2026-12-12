import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

/**
 * 로그인 학생 본인의 학생증 자격·신청·카드 상태를 서버에서 조회하는 훅.
 * getMyStudentCardStatus Backend Function을 통해 마스킹된 응답만 수신한다
 * (free_education_note / approved_by 는 서버에서 제거되어 반환되지 않음).
 */
export function useStudentCardEligibility() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const reqRef = useRef(0);

  const fetchAll = useCallback(async () => {
    const rid = ++reqRef.current;
    setLoading(true);
    setError(false);
    try {
      if (!user) {
        setData(null);
        return;
      }
      const res = await base44.functions.invoke("getMyStudentCardStatus", {});
      const d = res?.data;
      if (rid !== reqRef.current) return;
      if (!d || d.error) {
        setError(true);
        setData(null);
        return;
      }
      setData(d);
    } catch (e) {
      if (rid === reqRef.current) setError(true);
    } finally {
      if (rid === reqRef.current) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return { data, loading, error, refetch: fetchAll };
}