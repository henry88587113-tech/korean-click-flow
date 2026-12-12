import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { effectiveOwnerId } from "@/lib/ownerId";

const BATCH = 500;
const MAX_PAGES = 100;

/**
 * 관리자: 특정 학생 1명의 LearningSession을 본인 페이지와 동일 기준으로 조회.
 * - 관리자 RLS로 전체 사용자 기록 열람 가능 → effectiveOwnerId == userId 로 필터.
 * - 신규 Backend 없이 클라이언트 filter만 사용.
 */
export function useMemberLearningSessions(userId) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetch = useCallback(async () => {
    if (!userId) {
      setSessions([]);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      // dual-filter: legacy(created_by_id) + new(owner_user_id) 기록을 모두 조회.
      const [legacyAll, ownerAll] = await Promise.all([
        (async () => {
          const out = [];
          const seen = new Set();
          let skip = 0;
          for (let p = 0; p < MAX_PAGES; p++) {
            const batch = await base44.entities.LearningSession.filter(
              { created_by_id: userId },
              "created_date",
              BATCH,
              skip
            );
            const arr = Array.isArray(batch) ? batch : [];
            for (const r of arr) {
              if (r?.id && !seen.has(r.id)) {
                seen.add(r.id);
                out.push(r);
              }
            }
            if (arr.length < BATCH) break;
            skip += BATCH;
          }
          return out;
        })(),
        (async () => {
          const out = [];
          const seen = new Set();
          let skip = 0;
          for (let p = 0; p < MAX_PAGES; p++) {
            const batch = await base44.entities.LearningSession.filter(
              { owner_user_id: userId },
              "created_date",
              BATCH,
              skip
            );
            const arr = Array.isArray(batch) ? batch : [];
            for (const r of arr) {
              if (r?.id && !seen.has(r.id)) {
                seen.add(r.id);
                out.push(r);
              }
            }
            if (arr.length < BATCH) break;
            skip += BATCH;
          }
          return out;
        })(),
      ]);
      const seenIds = new Set();
      const all = [];
      for (const r of [...legacyAll, ...ownerAll]) {
        if (r?.id && !seenIds.has(r.id)) {
          seenIds.add(r.id);
          all.push(r);
        }
      }
      setSessions(all);
    } catch {
      setError(true);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return { sessions, loading, error, refetch: fetch };
}