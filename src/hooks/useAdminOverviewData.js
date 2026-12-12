import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { createRefreshGuard } from "@/lib/refreshGuard";

/**
 * 관리자 전체 현황 대시보드용 읽기 전용 훅.
 * AdminRoute 통과한 관리자 화면에서만 사용.
 *
 * 조회 대상 (기존 Entity, 읽기 전용):
 * - LearningSession (최신 500건)
 * - VisitorPresence (최신 500건)
 *
 * 30초 자동 갱신. 갱신 중 기존 데이터를 유지하여 화면 깜빡임 방지.
 * User/UserProfile은 useAdminMembers에서 이미 조회하므로 여기서는 중복 조회하지 않는다.
 */
export function useAdminOverviewData() {
  const [sessions, setSessions] = useState([]);
  const [presence, setPresence] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const firstRef = useRef(true);

  const fetchAll = useCallback(async () => {
    if (firstRef.current) setLoading(true);
    else setRefreshing(true);
    setError(false);
    try {
      const [s, p] = await Promise.all([
        base44.entities.LearningSession.list("-created_date", 500),
        base44.entities.VisitorPresence.list("-last_seen_at", 500),
      ]);
      setSessions(Array.isArray(s) ? s : []);
      setPresence(Array.isArray(p) ? p : []);
      setLastUpdated(new Date());
    } catch {
      setError(true);
      if (firstRef.current) {
        setSessions([]);
        setPresence([]);
      }
    } finally {
      firstRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const guardRef = useRef(createRefreshGuard());

  useEffect(() => {
    fetchAll();
    const guard = guardRef.current;
    const id = window.setInterval(() => guard(fetchAll), 30000);
    return () => window.clearInterval(id);
  }, [fetchAll]);

  return { sessions, presence, loading, refreshing, error, refetch: fetchAll, lastUpdated };
}