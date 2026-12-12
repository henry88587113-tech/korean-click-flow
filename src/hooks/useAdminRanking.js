import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { effectiveOwnerId } from "@/lib/ownerId";

const MAX_PAGES = 100;
const PAGE_SIZE = 1000;
const REFRESH_INTERVAL = 60000;

/**
 * 랭킹 데이터 훅.
 * - `enabled=false`이면 아무 조회도 하지 않는다(관리자 대시보드에서 랭킹 화면을 열 때만 조회).
 * - 페이징은 count 후 병렬 조회로 처리한다(조회 결과·정렬·집계 기준은 기존과 동일).
 * - 자동 갱신은 60초 간격, 탭이 숨김이면 건너뛴다. 갱신 중에는 기존 데이터를 유지한다.
 */
async function fetchAll(entityName, query, { fields, sort = "-created_date" } = {}) {
  const api = base44.entities[entityName];
  const seen = new Set();
  const rows = [];

  let total = null;
  try {
    total = await api.count(query);
  } catch {
    total = null;
  }

  if (!Number.isFinite(total)) {
    let skip = 0;
    for (let page = 0; page < MAX_PAGES; page++) {
      const batch = await api.filter(query, sort, PAGE_SIZE, skip, fields);
      const safe = Array.isArray(batch) ? batch : [];
      for (const r of safe) {
        if (r?.id && !seen.has(r.id)) {
          seen.add(r.id);
          rows.push(r);
        }
      }
      if (safe.length < PAGE_SIZE) break;
      skip += PAGE_SIZE;
    }
    return rows;
  }

  if (total <= 0) return [];
  const pageCount = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));
  const pages = await Promise.all(
    Array.from({ length: pageCount }, (_, i) =>
      api
        .filter(query, sort, PAGE_SIZE, i * PAGE_SIZE, fields)
        .then((res) => (Array.isArray(res) ? res : []))
    )
  );
  for (const batch of pages) {
    for (const r of batch) {
      if (r?.id && !seen.has(r.id)) {
        seen.add(r.id);
        rows.push(r);
      }
    }
  }
  return rows;
}

export function useAdminRanking({ enabled = true } = {}) {
  const [allSessions, setAllSessions] = useState([]);
  const [allProfiles, setAllProfiles] = useState([]);
  const [adminIds, setAdminIds] = useState(new Set());
  const [profileMap, setProfileMap] = useState(new Map());
  const [levelMap, setLevelMap] = useState(new Map());
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [exclusionReasons, setExclusionReasons] = useState([]);
  const [stats, setStats] = useState({
    totalParticipants: 0,
    totalEligibleSessions: 0,
    totalSingleSessions: 0,
    totalRelaySessions: 0,
    totalExcludedSessions: 0,
  });
  const keepDataRef = useRef(false);
  const inflightRef = useRef(null);

  const fetchAllData = useCallback(async () => {
    if (!enabled) return;
    if (inflightRef.current) return inflightRef.current;
    if (!keepDataRef.current) setLoading(true);
    setError(false);

    const job = (async () => {
      try {
        const [sessions, profiles, users, statuses] = await Promise.all([
          fetchAll("LearningSession", { completion_status: "completed" }),
          fetchAll("UserProfile", {}),
          fetchAll("User", {}),
          fetchAll("UserAccountStatus", {}),
        ]);

        // 관리자 ID 추출
        const aIds = new Set();
        for (const u of users) {
          if (u?.role === "admin" && u?.id) aIds.add(u.id);
        }

        // 프로필 맵
        const pMap = new Map();
        for (const p of profiles) {
          if (p?.created_by_id && !pMap.has(p.created_by_id)) {
            pMap.set(p.created_by_id, p);
          }
        }

        // 레벨 맵
        const lMap = new Map();
        for (const s of statuses) {
          if (s?.owner_user_id && !lMap.has(s.owner_user_id)) {
            lMap.set(s.owner_user_id, String(s.current_level || ""));
          }
        }

        setAllSessions(sessions);
        setAllProfiles(profiles);
        setAdminIds(aIds);
        setProfileMap(pMap);
        setLevelMap(lMap);
        setLastUpdated(new Date().toISOString());

        // 통계
        const eligibleSessions = sessions.filter(
          (s) => s.ranking_eligible === true && s.completion_status === "completed"
        );
        const singleSessions = eligibleSessions.filter((s) => s.session_mode !== "relay");
        const relaySessions = eligibleSessions.filter((s) => s.session_mode === "relay");
        const excludedCount = sessions.length - eligibleSessions.length;

        setStats({
          totalParticipants: new Set(eligibleSessions.map((s) => effectiveOwnerId(s)).filter(Boolean)).size,
          totalEligibleSessions: eligibleSessions.length,
          totalSingleSessions: singleSessions.length,
          totalRelaySessions: relaySessions.length,
          totalExcludedSessions: excludedCount,
        });
      } catch (e) {
        setError(true);
      } finally {
        setLoading(false);
        keepDataRef.current = false;
      }
    })();

    inflightRef.current = job;
    try {
      await job;
    } finally {
      inflightRef.current = null;
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    fetchAllData();
  }, [enabled, fetchAllData]);

  // 60초 자동 갱신 (기존 데이터 유지, 탭 숨김 시 건너뜀)
  useEffect(() => {
    if (!enabled) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      keepDataRef.current = true;
      fetchAllData();
    }, REFRESH_INTERVAL);
    return () => clearInterval(id);
  }, [enabled, fetchAllData]);

  return {
    allSessions,
    allProfiles,
    adminIds,
    profileMap,
    levelMap,
    loading,
    error,
    lastUpdated,
    stats,
    exclusionReasons,
    refetch: fetchAllData,
  };
}