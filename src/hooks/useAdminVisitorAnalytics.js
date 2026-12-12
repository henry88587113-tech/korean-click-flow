import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { createRefreshGuard } from "@/lib/refreshGuard";

const MAX_SESSION_PAGES = 10;
const PAGE_SIZE = 200;

async function fetchAllSessions(startISO) {
  const all = [];
  for (let i = 0; i < MAX_SESSION_PAGES; i++) {
    const batch = await base44.entities.VisitorSession.filter(
      { started_at: { $gte: startISO } },
      "-created_date",
      PAGE_SIZE,
      i * PAGE_SIZE
    );
    const rows = Array.isArray(batch) ? batch : [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

async function fetchPresence() {
  const r = await base44.entities.VisitorPresence.list("-last_seen_at", 500);
  return Array.isArray(r) ? r : [];
}

async function fetchTodayLearning() {
  const now = new Date();
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
  const startISO = new Date(`${todayStr}T00:00:00+09:00`).toISOString();
  const r = await base44.entities.LearningSession.filter(
    { started_at: { $gte: startISO } },
    "-created_date",
    500,
    0
  );
  return Array.isArray(r) ? r : [];
}

export function useAdminVisitorAnalytics(periodRange) {
  const [sessions, setSessions] = useState([]);
  const [presence, setPresence] = useState([]);
  const [learningSessions, setLearningSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [liveLoading, setLiveLoading] = useState(false);
  const [error, setError] = useState(null);
  const [entityNotReady, setEntityNotReady] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const rangeRef = useRef(periodRange);
  const errCountRef = useRef(0);
  const stopRetryRef = useRef(false);

  useEffect(() => {
    rangeRef.current = periodRange;
  }, [periodRange]);

  const fetchAnalytics = useCallback(async () => {
    if (stopRetryRef.current) return;
    try {
      const [sess, learn] = await Promise.all([
        fetchAllSessions(rangeRef.current.startISO),
        fetchTodayLearning(),
      ]);
      setSessions(sess);
      setLearningSessions(learn);
      setError(null);
      errCountRef.current = 0;
    } catch (e) {
      errCountRef.current += 1;
      setError(e?.message || "fetch_error");
      if (errCountRef.current >= 3) {
        stopRetryRef.current = true;
        setEntityNotReady(true);
      }
    } finally {
      setLoading(false);
      setLastUpdated(Date.now());
    }
  }, []);

  const refetch = useCallback(async () => {
    stopRetryRef.current = false;
    errCountRef.current = 0;
    setEntityNotReady(false);
    setLoading(true);
    await fetchAnalytics();
  }, [fetchAnalytics]);

  const fetchLive = useCallback(async () => {
    try {
      setLiveLoading(true);
      const p = await fetchPresence();
      setPresence(p);
    } catch {
    } finally {
      setLiveLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnalytics();
    fetchLive();
    const guardAnalytics = createRefreshGuard();
    const guardLive = createRefreshGuard();
    const t30 = setInterval(() => {
      if (stopRetryRef.current) return;
      guardAnalytics(fetchAnalytics);
    }, 30000);
    const t15 = setInterval(() => guardLive(fetchLive), 15000);
    return () => {
      clearInterval(t30);
      clearInterval(t15);
    };
  }, [fetchAnalytics, fetchLive, periodRange?.startISO]);

  return {
    sessions, presence, learningSessions,
    loading, liveLoading, error, entityNotReady,
    refetch, refetchLive: fetchLive,
    lastUpdated,
  };
}

export async function fetchUserDetail(userId) {
  if (!userId) return null;
  try {
    const user = await base44.entities.User.get(userId);
    return user;
  } catch {
    return null;
  }
}