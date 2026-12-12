import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { computeAchievementStats } from "@/lib/achievementStats";

const SESSION_BATCH_SIZE = 500;
const SESSION_MAX_PAGES = 100;

/**
 * 로그인 학생 본인의 학습 성취 통계를 조회·계산하는 훅.
 *
 * 조회 대상 (기존 Entity 재사용, 읽기 전용):
 * - LearningSession (본인, 페이지네이션)
 * - LevelAssessment (본인)
 * - UserProfile (본인, timezone 확인용)
 *
 * 사용자 시간대:
 * 1. UserProfile.timezone이 있으면 해당 시간대
 * 2. 없으면 서비스 기본 시간대 Asia/Seoul
 *
 * 관리자 계정인 경우(isOwnerAdmin=true) 학습 통계에서 제외됩니다.
 * (관리자 테스트 기록은 학생증·수료증 학습 통계에서 제외)
 *
 * 반환:
 * - stats: AchievementStats 객체
 * - loading, error, refetch
 */
export function useMyAchievement() {
  const { user } = useAuth();
  const isOwnerAdmin = user?.role === "admin";

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchAchievement = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError(false);

    try {
      // 1. LearningSession 전체 조회 (페이지네이션)
      const allSessions = [];
      const seenIds = new Set();
      let skip = 0;
      let reachedMax = false;

      for (let page = 0; page < SESSION_MAX_PAGES; page++) {
        const batch = await base44.entities.LearningSession.filter(
          {},
          "created_date",
          SESSION_BATCH_SIZE,
          skip
        );
        const safeBatch = Array.isArray(batch) ? batch : [];
        for (const r of safeBatch) {
          if (r?.id && !seenIds.has(r.id)) {
            seenIds.add(r.id);
            allSessions.push(r);
          }
        }
        if (safeBatch.length < SESSION_BATCH_SIZE) break;
        skip += SESSION_BATCH_SIZE;
        if (page === SESSION_MAX_PAGES - 1) reachedMax = true;
      }

      if (reachedMax) {
        if (!mountedRef.current || requestId !== requestIdRef.current) return;
        setError(true);
        setLoading(false);
        return;
      }

      // 2. LevelAssessment 조회 (본인)
      const assessments = await base44.entities.LevelAssessment.list(
        "-created_date",
        100
      );

      // 3. UserProfile 조회 (timezone)
      const profiles = await base44.entities.UserProfile.list("-created_date", 10);
      const profile = profiles && profiles.length > 0 ? profiles[0] : null;
      const timezone = profile?.timezone || "Asia/Seoul";

      // 4. 통계 계산 (isOwnerAdmin 전달)
      const computed = computeAchievementStats(
        allSessions,
        assessments || [],
        timezone,
        { isOwnerAdmin }
      );

      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      setStats(computed);
      setError(false);
    } catch (e) {
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      setError(true);
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [isOwnerAdmin]);

  useEffect(() => {
    fetchAchievement();
  }, [fetchAchievement]);

  return { stats, loading, error, refetch: fetchAchievement };
}