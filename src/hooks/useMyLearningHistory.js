import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  HISTORY_PAGE_SIZE,
  HISTORY_SOURCE,
  HISTORY_SOURCE_SORT,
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
 * 학생 본인의 학습이력 통합 조회 훅(읽기 전용, 서버 페이지네이션).
 *
 * - 원본 엔티티 4종(게임/교재/듣기/시험)을 각각 서버에서 30건 단위로 나눠 받는다.
 * - 각 소스는 "아직 표시하지 않은 최신 행"을 항상 버퍼에 유지하므로,
 *   병합 결과가 전체 기준 날짜 내림차순이 되고 오래된 기록까지 도달할 수 있다.
 * - 전체 스캔·클라이언트 필터링을 하지 않고, 로그인한 본인 기록만 서버에서 조회한다.
 *   레거시 기록은 owner_user_id가 비어 있을 수 있어 created_by_id도 함께 조회한다.
 * - 조회 실패(오류)와 기록 0건(빈 목록)을 구분해 노출한다.
 */

const ALL_SOURCES = [
  HISTORY_SOURCE.game,
  HISTORY_SOURCE.textbook,
  HISTORY_SOURCE.listen,
  HISTORY_SOURCE.exam,
];

// 게임 기록은 레거시(created_by_id)와 신규(owner_user_id)가 섞여 있다.
const ownQuery = (userId) => ({
  $or: [{ owner_user_id: userId }, { created_by_id: userId }],
});

// 정렬 필드는 화면 표시 시각(at)과 같은 기준을 쓴다(learningHistorySources 참고).
const SOURCE_CONFIG = {
  [HISTORY_SOURCE.game]: {
    entity: "LearningSession",
    sort: HISTORY_SOURCE_SORT[HISTORY_SOURCE.game],
    query: ownQuery,
  },
  [HISTORY_SOURCE.textbook]: {
    entity: "TextbookStudySession",
    sort: HISTORY_SOURCE_SORT[HISTORY_SOURCE.textbook],
    query: (userId) => ({ owner_user_id: userId }),
  },
  [HISTORY_SOURCE.listen]: {
    entity: "ListenRepeatLearningSession",
    sort: HISTORY_SOURCE_SORT[HISTORY_SOURCE.listen],
    query: (userId) => ({ owner_user_id: userId }),
  },
  [HISTORY_SOURCE.exam]: {
    entity: "ExamAttempt",
    sort: HISTORY_SOURCE_SORT[HISTORY_SOURCE.exam],
    query: (userId) => ({ owner_user_id: userId }),
  },
};

let textbookTitleCache = null;

/** 교재명 표시용 slug/id → title 맵(교재 수가 적어 1회 캐시). */
async function loadTextbookTitles() {
  if (textbookTitleCache) return textbookTitleCache;
  const map = {};
  try {
    const rows = await base44.entities.Textbook.filter({}, "sort_order", 200);
    for (const book of Array.isArray(rows) ? rows : []) {
      if (book?.slug) map[book.slug] = book.title || "";
      if (book?.id) map[book.id] = book.title || "";
    }
  } catch {
    // 교재명을 못 받아도 slug로 표시한다(조회 자체는 계속).
  }
  textbookTitleCache = map;
  return map;
}

function createEmptyState() {
  return Object.fromEntries(
    ALL_SOURCES.map((source) => [
      source,
      { rows: [], emitted: 0, skip: 0, cursor: null, watermark: 0, hasMore: true, error: false },
    ])
  );
}

export default function useMyLearningHistory({
  enabled = true,
  filter = "all",
  initialCount = 10,
  pageSize = 10,
} = {}) {
  const { user } = useAuth();
  const userId = user?.id || null;

  const activeSources = useMemo(
    () => (filter === "all" || !filter ? ALL_SOURCES : [filter]),
    [filter]
  );

  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && userId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [partialError, setPartialError] = useState(false);
  const [hasMore, setHasMore] = useState(false);

  const stateRef = useRef(null);
  const seenRef = useRef(new Set());
  const outRef = useRef([]);
  const targetRef = useRef(0);
  const activeRef = useRef(activeSources);
  const userIdRef = useRef(userId);
  const reqRef = useRef(0);
  const aliveRef = useRef(true);
  const chainRef = useRef(Promise.resolve());

  activeRef.current = activeSources;
  userIdRef.current = userId;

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
        return Boolean(buffer) && (buffer.rows.length > buffer.emitted || buffer.hasMore);
      })
    );
  }, []);

  const fetchPage = useCallback(async (source) => {
    const buffer = stateRef.current?.[source];
    const cfg = SOURCE_CONFIG[source];
    if (!buffer || !cfg) return;

    const api = base44.entities[cfg.entity];
    // 기존 서버 커서 페이지로 조회한다. 조회 도중 새 기록이 저장되어도
    // 오프셋 이동으로 인한 중복·누락이 생기지 않는다(배열 응답이면 오프셋으로 대체).
    const res = await api.filter(cfg.query(userIdRef.current), {
      sort: cfg.sort,
      limit: HISTORY_PAGE_SIZE,
      ...(buffer.cursor ? { cursor: buffer.cursor } : {}),
    });

    const list = Array.isArray(res) ? res : res?.items || [];
    if (Array.isArray(res)) {
      buffer.skip += list.length;
      buffer.hasMore = list.length === HISTORY_PAGE_SIZE;
    } else {
      buffer.cursor = res?.next_cursor || null;
      buffer.hasMore = Boolean(res?.has_more);
    }
    if (list.length === 0) buffer.hasMore = false;

    const titles = source === HISTORY_SOURCE.textbook ? await loadTextbookTitles() : null;

    for (const record of list) {
      const row =
        source === HISTORY_SOURCE.game
          ? normalizeGameRow(record)
          : source === HISTORY_SOURCE.textbook
            ? normalizeTextbookRow(record, titles || {})
            : source === HISTORY_SOURCE.listen
              ? normalizeListenRow(record)
              : normalizeExamRow(record);
      if (!row || seenRef.current.has(row.key)) continue;
      seenRef.current.add(row.key);
      buffer.rows.push(row);
      buffer.watermark = recordWatermarkMs(source, record, row);
    }
    // 서버 정렬 필드와 표시 시각이 어긋난 기록이 있어도 표시 순서가 깨지지 않도록
    // 아직 표시하지 않은 행만 활동 시각 내림차순으로 유지한다.
    sortPendingRows(buffer);
  }, []);

  const runLoop = useCallback(async () => {
    const myReq = reqRef.current;
    let failedAny = false;

    while (
      aliveRef.current &&
      myReq === reqRef.current &&
      outRef.current.length < targetRef.current
    ) {
      for (const source of activeRef.current) {
        const buffer = stateRef.current?.[source];
        if (!buffer) continue;
        // 표시할 최신 행이 버퍼에 남을 때까지(또는 소스 소진까지) 서버에서 더 받는다.
        while (buffer.rows.length <= buffer.emitted && buffer.hasMore && !buffer.error) {
          try {
            await fetchPage(source);
          } catch {
            buffer.error = true;
            failedAny = true;
            break;
          }
          if (!aliveRef.current || myReq !== reqRef.current) return;
        }

        // 선두 행보다 뒤에 더 최근 기록이 남아 있을 수 있으면 다음 페이지를 먼저 받아
        // 순서를 확정한다(정렬 필드가 활동 시각과 달라지는 경우 대비).
        while (
          buffer.rows.length > buffer.emitted &&
          buffer.hasMore &&
          !buffer.error &&
          !isHistoryHeadReady(buffer)
        ) {
          try {
            await fetchPage(source);
          } catch {
            buffer.error = true;
            failedAny = true;
            break;
          }
          if (!aliveRef.current || myReq !== reqRef.current) return;
        }
      }

      const next = pickNextHistoryRow(stateRef.current, activeRef.current);
      if (!next) break;
      stateRef.current[next.source].emitted += 1;
      outRef.current.push(next.row);
      if (outRef.current.length % 15 === 0) flush();
    }

    if (!aliveRef.current || myReq !== reqRef.current) return;
    flush();

    const state = stateRef.current;
    const failed = failedAny || activeRef.current.some((source) => state?.[source]?.error);
    setPartialError(failed && outRef.current.length > 0);
    setError(failed && outRef.current.length === 0);
  }, [fetchPage, flush]);

  const pump = useCallback(
    (target) => {
      targetRef.current = Math.max(targetRef.current, target);
      chainRef.current = chainRef.current.then(() => runLoop()).catch(() => {});
      return chainRef.current;
    },
    [runLoop]
  );

  useEffect(() => {
    if (!enabled || !userId) {
      setLoading(false);
      setRows([]);
      setHasMore(false);
      return;
    }

    reqRef.current += 1;
    const myReq = reqRef.current;
    stateRef.current = createEmptyState();
    seenRef.current = new Set();
    outRef.current = [];
    targetRef.current = initialCount;

    setRows([]);
    setError(false);
    setPartialError(false);
    setHasMore(false);
    setLoading(true);

    pump(initialCount).then(() => {
      if (aliveRef.current && myReq === reqRef.current) setLoading(false);
    });
  }, [enabled, userId, filter, initialCount, pump]);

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

  return { rows, loading, loadingMore, error, partialError, hasMore, loadMore, retry };
}

export { useMyLearningHistory };