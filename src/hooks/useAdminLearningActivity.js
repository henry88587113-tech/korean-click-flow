import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { kstWindowStartIso } from "@/lib/unifiedLearningActivity";
import { mergeGameAllTimeRows } from "@/lib/adminGameAllTime";

/**
 * 관리자 학습 분석/학습 활동 분석 공용 데이터 훅 (읽기 전용).
 *
 * 개선 원칙:
 * - LearningSession 전체 스캔을 없앤다: 기간(window) 범위 조회 + 1,000건 병렬 페이징.
 * - 두 화면(학습 분석 / 학습 활동 분석)이 같은 창(window)을 쓰면 캐시를 공유해 재조회하지 않는다.
 * - 단일 비행(single-flight): 같은 조회가 이미 진행 중이면 새 요청을 만들지 않는다.
 * - 최초 로딩에만 `loading`을 쓰고, 60초 백그라운드 갱신은 `refreshing`으로만 표시한다
 *   (기존 데이터 유지 → 회색 스켈레톤 반복 없음).
 * - 갱신 주기 실행 시 탭이 숨김 상태면 건너뛴다(중첩 요청 방지).
 * - 사용자/프로필/계정상태는 1,000건 단위 병렬 조회(현재 147명 → 1회).
 * - 게임 전체 누적(사용자별 시간/세션/최근학습일)은 aggregate 2회(신규 owner_user_id + 레거시
 *   created_by_id)로 계산해 소유자 필드가 비어 있는 과거 기록도 정확한 회원에게 집계한다.
 *
 * 원본 엔티티는 수정하지 않으며, 반환값의 sessions(게임) / listenSessions(듣기)는
 * 화면 계산에만 쓰인다.
 */

const PAGE_SIZE = 1000;
const MAX_PAGES = 45;
const REFRESH_MS = 60 * 1000;
const CACHE_TTL_MS = 60 * 1000;

// 주의: 게임·듣기 세션의 created_by_id는 서비스 계정이므로 소유자 판정은 항상
// owner_user_id(effectiveOwnerId) 기준이어야 한다. 필드 프로젝션에서 owner_user_id가
// 누락될 수 있어 프로젝션 없이 전체 레코드를 조회한다.
const gameCache = new Map(); // windowDays → snapshot
const userSnapshot = { data: null, at: 0 };
const inflight = new Map();

const now = () => Date.now();

function safeArray(res) {
  return Array.isArray(res) ? res : [];
}

/** count → 병렬 페이지 조회. count가 실패하면 순차 조회로 대체한다. */
async function fetchWindowed(entityName, query, { sort = "created_date", fields } = {}) {
  const api = base44.entities[entityName];
  let total = null;
  try {
    total = await api.count(query);
  } catch {
    total = null;
  }
  if (Number.isFinite(total) && total <= 0) return [];

  if (!Number.isFinite(total)) {
    // 건수를 알 수 없을 때: 순차 조회(안전 경로)
    const all = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const batch = safeArray(await api.filter(query, sort, PAGE_SIZE, page * PAGE_SIZE, fields));
      all.push(...batch);
      if (batch.length < PAGE_SIZE) break;
    }
    return all;
  }

  const pageCount = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));
  const pages = await Promise.all(
    Array.from({ length: pageCount }, (_, i) =>
      api.filter(query, sort, PAGE_SIZE, i * PAGE_SIZE, fields).then(safeArray)
    )
  );
  const seen = new Set();
  const rows = [];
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

/**
 * 게임 전체 누적(사용자별 합계/세션수/최근 학습시각) — aggregate 2회.
 * 신규 기록은 owner_user_id로, owner_user_id가 비어 있는 레거시 기록은 created_by_id로 집계해 병합한다.
 * 소유자를 알 수 없는 기록은 다른 회원에게 귀속시키지 않는다.
 */
async function fetchGameAllTime() {
  const [byOwner, legacy] = await Promise.all([
    base44.entities.LearningSession.aggregate({
      query: { completion_status: "completed" },
      groupBy: "owner_user_id",
      sum: ["active_duration_seconds"],
      max: ["ended_at"],
    }),
    base44.entities.LearningSession.aggregate({
      query: { completion_status: "completed", owner_user_id: { $exists: false } },
      groupBy: "created_by_id",
      sum: ["active_duration_seconds"],
      max: ["ended_at"],
    }).catch(() => ({ rows: [] })),
  ]);
  return mergeGameAllTimeRows(byOwner?.rows || [], legacy?.rows || []);
}

async function loadUserSnapshot() {
  const [users, profiles, statuses] = await Promise.all([
    fetchWindowed("User", {}),
    fetchWindowed("UserProfile", {}),
    fetchWindowed("UserAccountStatus", {}),
  ]);
  const profileMap = {};
  for (const p of profiles) if (p.created_by_id) profileMap[p.created_by_id] = p;
  const accountStatusMap = {};
  for (const st of statuses) if (st.owner_user_id) accountStatusMap[st.owner_user_id] = st;
  const userInfoMap = {};
  for (const u of users) {
    const prof = profileMap[u.id];
    userInfoMap[u.id] = {
      email: u.email || "",
      full_name: u.full_name || "",
      nickname: prof?.nickname || u.full_name || "",
      country_code: prof?.country_code || "",
    };
  }
  return { users, profilesMap: profileMap, accountStatusMap, userInfoMap };
}

function loadGameSnapshot(windowDays) {
  const key = String(windowDays);
  const since = kstWindowStartIso(windowDays);
  return Promise.all([
    fetchWindowed("LearningSession", {
      completion_status: "completed",
      ended_at: { $gte: since },
    }),
    fetchWindowed("ListenRepeatLearningSession", {}),
    fetchGameAllTime(),
    // 추가 소스(일반교재 읽기 / 시험·레벨테스트) — 기존 게임·듣기 지표는 그대로 두고 별도 항목으로만 쓴다.
    // 교재·시험은 저장 시 updated_date가 갱신되므로 창 조회는 updated_date 기준으로 받고,
    // 실제 학습 시각 판정은 파생 유틸(adminExtraLearningSources)에서 한다.
    // 실패해도 기존 게임·듣기 지표는 그대로 표시한다(추가 소스만 비운다).
    fetchWindowed("TextbookStudySession", { updated_date: { $gte: since } }).catch(() => []),
    fetchWindowed("ExamAttempt", { updated_date: { $gte: since } }).catch(() => []),
  ]).then(([sessions, listenSessions, allTimeGameMap, textbookSessions, examAttempts]) => ({
    sessions,
    listenSessions,
    allTimeGameMap,
    textbookSessions,
    examAttempts,
    windowDays,
    at: now(),
  }));
}

export function useAdminLearningActivity({ windowDays = 92 } = {}) {
  const days = Math.max(1, Math.min(730, Number(windowDays) || 92));
  const initial = gameCache.get(String(days));
  const initialUsers = userSnapshot.data;

  const [gameData, setGameData] = useState(initial || null);
  const [userData, setUserData] = useState(initialUsers || null);
  const [loading, setLoading] = useState(!initial || !initialUsers);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [errorScope, setErrorScope] = useState("");
  const [phase, setPhase] = useState(initial ? "done" : "sessions");
  const [lastUpdated, setLastUpdated] = useState(initial?.at ? new Date(initial.at).toISOString() : null);

  const mountedRef = useRef(true);
  const keyRef = useRef(`${days}|${initialUsers ? "u" : "-"}`);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const run = useCallback(
    async ({ background = false } = {}) => {
      const key = String(days);
      if (inflight.has(key)) return inflight.get(key);
      if (!background) setRefreshing(true);
      setPhase("sessions");

      const job = (async () => {
        let gameError = false;
        let userError = false;
        let nextGame = gameCache.get(key) || null;
        let nextUsers = userSnapshot.data || null;

        try {
          nextGame = await loadGameSnapshot(days);
          gameCache.set(key, nextGame);
        } catch {
          gameError = true;
        }

        if (mountedRef.current) setPhase("members");
        if (!nextUsers || now() - userSnapshot.at > CACHE_TTL_MS) {
          try {
            nextUsers = await loadUserSnapshot();
            userSnapshot.data = nextUsers;
            userSnapshot.at = now();
          } catch {
            userError = true;
          }
        }

        if (!mountedRef.current) return;
        if (nextGame) setGameData(nextGame);
        if (nextUsers) setUserData(nextUsers);
        setError(gameError || userError);
        setErrorScope(gameError ? "sessions" : userError ? "members" : "");
        setPhase("done");
        if (nextGame?.at) setLastUpdated(new Date(nextGame.at).toISOString());
      })();

      inflight.set(key, job);
      try {
        await job;
      } finally {
        inflight.delete(key);
        if (mountedRef.current) {
          setRefreshing(false);
          setLoading(false);
        }
      }
    },
    [days]
  );

  useEffect(() => {
    const key = String(days);
    const cached = gameCache.get(key);
    if (cached) {
      setGameData(cached);
      if (cached.at) setLastUpdated(new Date(cached.at).toISOString());
      setLoading(!userSnapshot.data);
      // 캐시가 신선하면 재조회하지 않는다(화면 전환 시 재요청 없음).
      if (now() - cached.at < CACHE_TTL_MS && userSnapshot.data) {
        setError(false);
        setPhase("done");
        return;
      }
    } else {
      setGameData(null);
      setLoading(!userSnapshot.data);
    }
    run({ background: false });
  }, [days, run]);

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      run({ background: true });
    }, REFRESH_MS);
    return () => clearInterval(t);
  }, [run]);

  const refetch = useCallback(() => {
    gameCache.delete(String(days));
    userSnapshot.at = 0;
    setError(false);
    return run({ background: false });
  }, [days, run]);

  return {
    sessions: gameData?.sessions || [],
    listenSessions: gameData?.listenSessions || [],
    textbookSessions: gameData?.textbookSessions || [],
    examAttempts: gameData?.examAttempts || [],
    allTimeGameMap: gameData?.allTimeGameMap || {},
    windowDays: days,
    userInfoMap: userData?.userInfoMap || {},
    users: userData?.users || [],
    profilesMap: userData?.profilesMap || {},
    accountStatusMap: userData?.accountStatusMap || {},
    loading,
    refreshing,
    error,
    errorScope,
    phase,
    lastUpdated,
    refetch,
  };
}