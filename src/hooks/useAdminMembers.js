import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { effectiveOwnerId } from "@/lib/ownerId";

/**
 * 관리자 전용 회원 데이터 조회 훅.
 * AdminRoute를 통과한 관리자 화면에서만 사용해야 함.
 * User(기준) + UserProfile + UserAccountStatus + GameSession을 결합.
 *
 * 성능:
 * - 60초 모듈 캐시 + 진행 중 요청 공유(중복 조회 방지). 전체 현황 ↔ 회원 관리 전환 시 재조회 없음.
 * - 자동 갱신 없음(관리자 화면에서 필요할 때만 재조회). 실패 시 기존 데이터를 유지한다.
 */
const CACHE_TTL_MS = 60000;

let cache = null; // { members, raw, at }
let inflight = null;

async function loadMembers() {
  const [users, profiles, statuses, sessions] = await Promise.all([
    base44.entities.User.list("-created_date", 500),
    base44.entities.UserProfile.list("-created_date", 500),
    base44.entities.UserAccountStatus.list("-created_date", 500),
    base44.entities.GameSession.list("-created_date", 500),
  ]);

  const combined = users.map((user) => {
    const profile = profiles.find((p) => p.created_by_id === user.id) || null;
    const userStatuses = statuses.filter((s) => s.owner_user_id === user.id);
    const status = userStatuses[0] || null;
    const statusCount = userStatuses.length;
    const userSessions = sessions.filter((s) => effectiveOwnerId(s) === user.id);

    const completedSessions = userSessions.filter(
      (s) => s.completion_status === "completed"
    );

    const recentSession =
      completedSessions
        .filter((s) => s.ended_at)
        .sort((a, b) => new Date(b.ended_at).getTime() - new Date(a.ended_at).getTime())[0] ||
      null;

    const totalDuration = userSessions.reduce(
      (sum, s) => sum + (Number(s.active_duration_seconds) || 0),
      0
    );

    const avgScore =
      completedSessions.length > 0
        ? completedSessions.reduce(
            (sum, s) => sum + (Number(s.score_percent) || 0),
            0
          ) / completedSessions.length
        : null;

    return {
      user,
      profile,
      status,
      statusCount,
      sessions: userSessions.sort((a, b) => {
        const aTime = new Date(a.ended_at || a.started_at || 0).getTime();
        const bTime = new Date(b.ended_at || b.started_at || 0).getTime();
        return bTime - aTime;
      }),
      recentSession,
      totalDuration,
      avgScore,
      completedCount: completedSessions.length,
    };
  });

  return { members: combined, raw: { users, profiles, statuses, sessions } };
}

export function useAdminMembers() {
  const [members, setMembers] = useState(() => cache?.members || []);
  const [raw, setRaw] = useState(() => cache?.raw || null);
  const [loading, setLoading] = useState(() => !cache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const fetchAll = useCallback(async ({ force = false } = {}) => {
    const isFresh = cache && Date.now() - cache.at < CACHE_TTL_MS;
    if (!force && isFresh) {
      setMembers(cache.members);
      setRaw(cache.raw);
      setLoading(false);
      return;
    }

    if (cache) setRefreshing(true);
    else setLoading(true);
    setError(false);

    try {
      if (!inflight) {
        inflight = loadMembers().finally(() => {
          inflight = null;
        });
      }
      const next = await inflight;
      cache = { ...next, at: Date.now() };
      setMembers(next.members);
      setRaw(next.raw);
    } catch {
      // 기존 데이터 유지 + 오류 표시
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const refetch = useCallback(() => fetchAll({ force: true }), [fetchAll]);

  return { members, raw, loading, refreshing, error, refetch };
}