import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  HISTORY_SOURCE,
  isHistoryHeadReady,
  normalizeExamRow,
  normalizeGameRow,
  normalizeListenRow,
  normalizeTextbookRow,
  pickNextHistoryRow,
  recordWatermarkMs,
  sortPendingRows,
} from "@/lib/learningHistorySources";

/**
 * 관리자 전용: 선택한 회원 1명의 학습이력(게임·교재·듣기·시험) 통합 조회 훅.
 *
 * - 데이터는 서버 함수(getAdminMemberLearningHistory)가 관리자 검증 후
 *   해당 회원 ID로만 페이지를 내려준다(클라이언트 필터링으로 권한을 우회할 수 없음).
 * - 병합·정렬·중복 제거는 학생 학습이력과 같은 순수 유틸(learningHistorySources)을 그대로 쓴다.
 * - 기간(days) 필터는 최신순 정렬을 이용해 기간을 벗어난 소스의 조회를 조기 종료한다.
 * - 회원/기간/종류가 바뀌면 이전 회원의 행을 즉시 비우고 새로 조회한다(혼합 방지).
 */

const ALL_SOURCES = [
  HISTORY_SOURCE.game,
  HISTORY_SOURCE.textbook,
  HISTORY_SOURCE.listen,
  HISTORY_SOURCE.exam,
];

const SERVER_PAGE_SIZE = 30;
const MAX_PAGES_PER_SOURCE = 300;

const createEmptyState = () =>
  Object.fromEntries(
    ALL_SOURCES.map((source) => [
      source,
      { rows: [], emitted: 0, skip: 0, hasMore: true, error: false, closed: false, pages: 0 },
    ])
  );

export default function useAdminMemberLearningHistory({
  userId,
  enabled = true,
  days = 30,
  filter = "all",
  initialCount = 10,
  pageSize = 10,
} = {}) {
  const activeSources = useMemo(
    () => (filter === "all" || !filter ? ALL_SOURCES : [filter]),
    [filter]
  );

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [partialError, setPartialError] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [textbookProgress, setTextbookProgress] = useState([]);

  const stateRef = useRef(null);
  const seenRef = useRef(new Set());
  const outRef = useRef([]);
  const targetRef = useRef(0);
  const activeRef = useRef(activeSources);
  const userRef = useRef(userId);
  const cutoffRef = useRef(0);
  const titlesRef = useRef({});
  const metaRef = useRef(false);
  const reqRef = useRef(0);
  const aliveRef = useRef(true);
  const chainRef = useRef(Promise.resolve());

  activeRef.current = activeSources;
  userRef.current = userId;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const flush = useCallback(() => {
    if (!aliveRef.current) return;
    setRows(outRef.current.slice());
    const state = stateRef.current;
    if (!state) {
      setHasMore(false);
      return;
    }
    setHasMore(
      activeRef.current.some((source) => {
        const buffer = state[source];
        if (!buffer || buffer.closed) return false;
        return buffer.rows.length > buffer.emitted || buffer.hasMore;
      })
    );
  }, []);

  const fetchBatch = useCallback(async (sources) => {
    const state = stateRef.current;
    const includeMeta = !metaRef.current;
    const res = await base44.functions.invoke("getAdminMemberLearningHistory", {
      student_id: userRef.current,
      requests: sources.map((source) => ({
        source,
        skip: state[source].skip,
        limit: SERVER_PAGE_SIZE,
      })),
      include_meta: includeMeta,
    });

    const data = res?.data || {};
    if (!data.ok) throw new Error(data.error || "history_fetch_failed");

    if (includeMeta) {
      metaRef.current = true;
      titlesRef.current = data.textbook_titles || {};
      setTextbookProgress(Array.isArray(data.textbook_progress) ? data.textbook_progress : []);
    }

    for (const result of data.results || []) {
      const buffer = state[result.source];
      if (!buffer) continue;
      const list = Array.isArray(result.items) ? result.items : [];

      for (const record of list) {
        const row =
          result.source === HISTORY_SOURCE.game
            ? normalizeGameRow(record)
            : result.source === HISTORY_SOURCE.textbook
              ? normalizeTextbookRow(record, titlesRef.current)
              : result.source === HISTORY_SOURCE.listen
                ? normalizeListenRow(record)
                : normalizeExamRow(record);
        if (!row || seenRef.current.has(row.key)) continue;
        seenRef.current.add(row.key);
        buffer.rows.push(row);
        buffer.watermark = recordWatermarkMs(result.source, record, row);
      }

      buffer.skip = Number.isFinite(Number(result.next_skip))
        ? Number(result.next_skip)
        : buffer.skip + list.length;
      buffer.hasMore = Boolean(result.has_more);
      if (list.length === 0) buffer.hasMore = false;
      buffer.pages += 1;
      if (buffer.pages >= MAX_PAGES_PER_SOURCE) buffer.closed = true;

      sortPendingRows(buffer);
    }
  }, []);

  const runLoop = useCallback(async () => {
    const myReq = reqRef.current;
    const state = stateRef.current;
    let failedAny = false;

    while (
      aliveRef.current &&
      myReq === reqRef.current &&
      state &&
      outRef.current.length < targetRef.current
    ) {
      const usable = activeRef.current.filter((source) => state[source] && !state[source].error);
      if (usable.length === 0) break;

      // 기간 필터: 최신순으로 정렬되어 있으므로 선두 기록이 기간을 벗어나면 해당 소스는 종료.
      for (const source of usable) {
        const buffer = state[source];
        const head = buffer.rows[buffer.emitted];
        // 선두 기록의 순서가 확정된 경우에만 기간 종료를 적용한다(뒤 페이지에 더 최근 기록이 남아 있을 수 있음).
        if (head && cutoffRef.current > 0 && head.at < cutoffRef.current && isHistoryHeadReady(buffer)) {
          buffer.closed = true;
        }
      }

      const open = usable.filter((source) => !state[source].closed);
      if (open.length === 0) break;

      const needs = open.filter((source) => {
        const buffer = state[source];
        const head = buffer.rows[buffer.emitted];
        if (!head) return buffer.hasMore;
        return buffer.hasMore && !isHistoryHeadReady(buffer);
      });

      if (needs.length > 0) {
        try {
          await fetchBatch(needs);
        } catch {
          for (const source of needs) state[source].error = true;
          failedAny = true;
          break;
        }
        if (!aliveRef.current || myReq !== reqRef.current) return;
        continue;
      }

      const next = pickNextHistoryRow(state, open);
      if (!next) break;
      state[next.source].emitted += 1;
      outRef.current.push(next.row);
      if (outRef.current.length % 15 === 0) flush();
    }

    if (!aliveRef.current || myReq !== reqRef.current) return;
    flush();

    const current = stateRef.current;
    const failed =
      failedAny || activeRef.current.some((source) => current?.[source]?.error);
    setPartialError(failed && outRef.current.length > 0);
    setError(failed && outRef.current.length === 0);
  }, [fetchBatch, flush]);

  const pump = useCallback(
    (target) => {
      targetRef.current = Math.max(targetRef.current, target);
      chainRef.current = chainRef.current.then(() => runLoop()).catch(() => {});
      return chainRef.current;
    },
    [runLoop]
  );

  useEffect(() => {
    // 회원이 바뀌면 이전 회원 데이터를 즉시 비운다(다른 회원 기록처럼 보이는 상황 방지).
    if (!enabled || !userId) {
      setLoading(false);
      setRows([]);
      setHasMore(false);
      setError(false);
      setPartialError(false);
      return;
    }

    reqRef.current += 1;
    const myReq = reqRef.current;
    stateRef.current = createEmptyState();
    seenRef.current = new Set();
    outRef.current = [];
    targetRef.current = initialCount;
    titlesRef.current = {};
    metaRef.current = false;
    cutoffRef.current = days > 0 ? Date.now() - days * 24 * 60 * 60 * 1000 : 0;

    setRows([]);
    setTextbookProgress([]);
    setError(false);
    setPartialError(false);
    setHasMore(false);
    setLoading(true);

    pump(initialCount).then(() => {
      if (aliveRef.current && myReq === reqRef.current) setLoading(false);
    });
  }, [enabled, userId, days, filter, initialCount, pump]);

  const loadMore = useCallback(async () => {
    if (!stateRef.current) return;
    setLoadingMore(true);
    const myReq = reqRef.current;
    await pump(outRef.current.length + pageSize);
    if (aliveRef.current && myReq === reqRef.current) setLoadingMore(false);
  }, [pageSize, pump]);

  const retry = useCallback(async () => {
    const state = stateRef.current;
    if (!state) return;
    for (const source of ALL_SOURCES) {
      if (state[source]?.error) state[source].error = false;
    }
    setError(false);
    setPartialError(false);
    setLoading(outRef.current.length === 0);
    const myReq = reqRef.current;
    await pump(Math.max(outRef.current.length, initialCount));
    if (aliveRef.current && myReq === reqRef.current) setLoading(false);
  }, [initialCount, pump]);

  return { rows, loading, loadingMore, error, partialError, hasMore, loadMore, retry, textbookProgress };
}