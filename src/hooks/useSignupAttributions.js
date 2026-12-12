import { useCallback, useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 관리자: 회원가입 Attribution + 전환 이벤트 조회.
 * periodRange가 없으면 최근 기록 전체를 조회한다(신규 회원 목록 컬럼 표시용).
 */
async function fetchAll(name, query, pageSize, maxPages) {
  const all = [];
  for (let i = 0; i < maxPages; i++) {
    const batch = await base44.entities[name].filter(query, "-created_date", pageSize, i * pageSize);
    const rows = Array.isArray(batch) ? batch : [];
    all.push(...rows);
    if (rows.length < pageSize) break;
  }
  return all;
}

export function useSignupAttributions(periodRange) {
  const [attributions, setAttributions] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const startISO = periodRange?.startISO || null;

  const fetch = useCallback(async () => {
    try {
      setLoading(true);
      const query = startISO ? { created_date: { $gte: startISO } } : {};
      const [attrs, evts] = await Promise.all([
        fetchAll("UserSignupAttribution", query, 200, 3),
        fetchAll("AttributionEvent", query, 200, 10),
      ]);
      setAttributions(attrs);
      setEvents(evts);
    } catch {
      setAttributions([]);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }, [startISO]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return { attributions, events, loading, refetch: fetch };
}