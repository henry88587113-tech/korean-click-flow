import { useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { createRefreshGuard } from "@/lib/refreshGuard";

/**
 * 관리자 전체 현황 카드용 읽기 전용 통계 훅.
 * AdminRoute 통과한 관리자 화면에서만 사용.
 *
 * 오늘 학습:
 * - LearningSession 기준 (GameSession 아님).
 * - Asia/Seoul 기준 오늘 완료된 세션만.
 * - 중복 client_learning_session_id 제거 (릴레이는 최종 LearningSession 1건만 집계).
 * - 단판·릴레이 모두 포함.
 *
 * 다른 카드(방문자·오류문제·미답변문의)는 이 훅에서 다루지 않는다
 * (기존 데이터 원천이 없어 가짜 수치를 만들지 않는다).
 */

// 오늘 날짜(Asia/Seoul) 문자열. 브라우저 지역에 영향받지 않도록 UTC+9 보정.
function getTodaySeoulStr() {
  const now = new Date();
  const seoul = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return seoul.toISOString().slice(0, 10);
}

function getDateSeoulStr(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const seoul = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  return seoul.toISOString().slice(0, 10);
}

export function useAdminOverviewStats() {
  const [todayLearning, setTodayLearning] = useState(0);
  const [liveVisitors, setLiveVisitors] = useState(0);
  const [openIssues, setOpenIssues] = useState(0);
  const [unansweredInquiries, setUnansweredInquiries] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const firstRef = useRef(true);

  const fetchAll = useCallback(async () => {
    // 자동 갱신 중에는 로딩 상태로 되돌리지 않는다(화면 깜빡임 방지)
    if (firstRef.current) setLoading(true);
    setError(false);
    try {
      // 관리자는 LearningSession 전체 조회 가능 (RLS read: admin 허용).
      // 최신 500건만 조회 — 오늘 세션은 최근에 생성되므로 충분히 커버.
      const sessions = await base44.entities.LearningSession.list("-created_date", 500);
      const safe = Array.isArray(sessions) ? sessions : [];

      const today = getTodaySeoulStr();
      // 1) 오늘 완료된 세션만 필터
      const completedToday = safe.filter(
        (s) => s.completion_status === "completed" && getDateSeoulStr(s.ended_at) === today
      );
      // 2) 중복 client_learning_session_id 제거 (릴레이 최종 1건 보장)
      const seen = new Set();
      let count = 0;
      for (const s of completedToday) {
        const cid = s.client_learning_session_id || s.id;
        if (!cid || seen.has(cid)) continue;
        seen.add(cid);
        count += 1;
      }
      setTodayLearning(count);

      const [presence, issues, inquiries] = await Promise.all([
        base44.entities.VisitorPresence.list("-last_seen_at", 500),
        base44.entities.QuestionIssueReport.list("-created_date", 500),
        base44.entities.SupportInquiry.list("-created_date", 500),
      ]);
      const cutoff = Date.now() - 120000;
      const visitorKeys = new Set();
      for (const row of Array.isArray(presence) ? presence : []) {
        if (new Date(row.last_seen_at).getTime() < cutoff) continue;
        const key = row.user_id || row.visitor_key;
        if (key) visitorKeys.add(key);
      }
      setLiveVisitors(visitorKeys.size);
      setOpenIssues((Array.isArray(issues) ? issues : []).filter((x) => ["pending", "review"].includes(x.status)).length);
      setUnansweredInquiries((Array.isArray(inquiries) ? inquiries : []).filter((x) => x.status === "pending").length);
    } catch {
      // 갱신 실패 시 기존에 표시 중인 값을 유지하고 오류만 알린다
      setError(true);
    } finally {
      firstRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const guard = createRefreshGuard();
    const timer = window.setInterval(() => guard(fetchAll), 30000);
    return () => window.clearInterval(timer);
  }, [fetchAll]);

  return { todayLearning, liveVisitors, openIssues, unansweredInquiries, loading, error, refetch: fetchAll };
}