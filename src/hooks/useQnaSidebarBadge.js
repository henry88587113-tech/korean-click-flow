import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { createRefreshGuard } from "@/lib/refreshGuard";

/**
 * 관리자 사이드바 Q&A 배지용 경량 훅.
 * 미답변 SupportInquiry + AI 미해결 문의 + 미처리 BugReport 총합.
 * 30초 자동 갱신, 배지 0이면 숨김.
 */
export function useQnaSidebarBadge() {
  const [count, setCount] = useState(0);

  const fetchBadge = useCallback(async () => {
    try {
      const res = await base44.functions.invoke("getQnaStats", {});
      const data = res?.data ?? res;
      if (data?.ok) setCount(data.summary?.sidebarBadge || 0);
    } catch { /* keep last value */ }
  }, []);

  // 배지는 보조 정보이므로 60초 주기 + 요청 중첩/숨김 탭 스킵
  useEffect(() => {
    fetchBadge();
    const guard = createRefreshGuard();
    const timer = window.setInterval(() => guard(fetchBadge), 60000);
    return () => window.clearInterval(timer);
  }, [fetchBadge]);

  return { count, refetch: fetchBadge };
}