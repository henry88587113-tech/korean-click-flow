import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

/**
 * 학생 본인 수료증 현황 조회(getMyCertificates Backend Function).
 * 템플릿 목록 + 본인 발급 기록 + 서버 계산 자격 플래그 반환.
 */
export function useMyCertificates() {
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
      if (!user) { setData(null); return; }
      const res = await base44.functions.invoke("getMyCertificates", {});
      const d = res?.data;
      if (rid !== reqRef.current) return;
      if (!d || d.error) { setError(true); setData(null); return; }
      setData(d);
    } catch {
      if (rid === reqRef.current) setError(true);
    } finally {
      if (rid === reqRef.current) setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  return { data, loading, error, refetch: fetchAll };
}