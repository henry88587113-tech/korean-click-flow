import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  computeLearningStats,
  computeGameOverview,
  dedupeLearningSessions,
  sortSessionsByEndedAtDesc,
} from "@/lib/learningStatsUtils";
import { effectiveOwnerId } from "@/lib/ownerId";

const LEARNING_SESSION_BATCH_SIZE = 500;
const LEARNING_SESSION_MAX_PAGES = 100;
const LEARNING_HISTORY_DISPLAY_LIMIT = 50;

/**
 * 로그인 회원 본인의 LearningSession을 조회하고 누적 통계를 계산하는 훅.
 *
 * 중요: 관리자 계정은 LearningSession RLS로 전체 사용자 기록이 반환된다.
 * 따라서 조회 후 반드시 현재 로그인 사용자 id(created_by_id)로 1차 필터링하여
 * 본인 학습만 집계한다(일반 회원은 RLS가 이미 본인만 반환하므로 no-op).
 * 이렇게 해야 요약·게임별·이력·랭킹·업적이 모두 동일한 본인 기준으로 일치한다.
 *
 * 반환:
 * - sessions: 본인 최대 LEARNING_HISTORY_DISPLAY_LIMIT건 (ended_at 내림차순, 화면 표시용)
 * - allSessions: 50건 상한 없이 정렬한 본인 전체 완료 세션(기간·성장 지표 계산용)
 * - stats: 본인 누적 통계
 * - gameOverview: 본인 게임별 통계
 * - partialError: 듣기 기록만 조회 실패(기존 데이터 유지)
 * - loading, error, refetch
 */
/**
 * 본인 듣고 따라 말하기 세션(최대 1,000건)만 조회한다.
 * RLS가 본인 기록만 반환하지만, 관리자 계정은 전체가 반환되므로 본인 id로 다시 필터한다.
 * 조회 실패를 빈 배열로 감추지 않는다(기록 0건과 구분). 호출부가 기존 기록을 유지하고 재시도를 제공한다.
 */
async function fetchOwnListenSessions(userId) {
  const res = await base44.entities.ListenRepeatLearningSession.filter(
    { owner_user_id: userId },
    "-created_date",
    1000
  );
  const rows = Array.isArray(res) ? res : res?.items || [];
  return rows.filter(
    (s) => String(s.owner_user_id || s.created_by_id || "") === String(userId)
  );
}

export function useMyLearningStats() {
  const { user } = useAuth();
  const currentUserId = user?.id || null;

  const [sessions, setSessions] = useState([]);
  // 화면 표시용 50건과 별개로, 기간·성장 지표는 전체 원본(allSessions)으로 계산한다.
  const [allSessions, setAllSessions] = useState([]);
  const [listenSessions, setListenSessions] = useState([]);
  const [stats, setStats] = useState(null);
  const [gameOverview, setGameOverview] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [partialError, setPartialError] = useState(false);

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchStats = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    if (!currentUserId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);

    try {
      // 서버에서 본인 기록만 조회한다(레거시는 owner_user_id가 비어 있어 created_by_id도 포함).
      // 관리자 계정도 전체 스캔 없이 본인 기록만 가져온다.
      const ownQuery = {
        $or: [{ owner_user_id: currentUserId }, { created_by_id: currentUserId }],
      };
      const allRecords = [];
      const seenEntityIds = new Set();
      let skip = 0;

      for (let page = 0; page < LEARNING_SESSION_MAX_PAGES; page++) {
        const batch = await base44.entities.LearningSession.filter(
          ownQuery,
          "created_date",
          LEARNING_SESSION_BATCH_SIZE,
          skip
        );

        const safeBatch = Array.isArray(batch) ? batch : [];

        for (const record of safeBatch) {
          const entityId = record?.id;
          if (entityId && !seenEntityIds.has(entityId)) {
            seenEntityIds.add(entityId);
            allRecords.push(record);
          }
        }

        if (safeBatch.length < LEARNING_SESSION_BATCH_SIZE) {
          break;
        }

        skip += LEARNING_SESSION_BATCH_SIZE;
      }

      // 본인 기록만 사용 (legacy created_by_id + new owner_user_id)
      const ownRecords = allRecords.filter(
        (r) => r && String(effectiveOwnerId(r) || "") === String(currentUserId)
      );

      const deduped = dedupeLearningSessions(ownRecords);
      const sorted = sortSessionsByEndedAtDesc(deduped);
      const displaySessions = sorted.slice(0, LEARNING_HISTORY_DISPLAY_LIMIT);
      const computedStats = computeLearningStats(ownRecords);
      const computedOverview = computeGameOverview(ownRecords);

      // 듣기 조회 실패와 "기록 0건"을 구분한다. 실패 시 기존 듣기 기록을 지우지 않는다.
      let ownListen = null;
      let listenFailed = false;
      try {
        ownListen = await fetchOwnListenSessions(currentUserId);
      } catch {
        listenFailed = true;
      }

      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      setSessions(displaySessions);
      setAllSessions(sorted);
      if (!listenFailed) setListenSessions(ownListen);
      setStats(computedStats);
      setGameOverview(computedOverview);
      setPartialError(listenFailed);
      setError(false);
    } catch (e) {
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      setError(true);
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [currentUserId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return {
    sessions,
    allSessions,
    listenSessions,
    stats,
    gameOverview,
    loading,
    error,
    partialError,
    refetch: fetchStats,
  };
}