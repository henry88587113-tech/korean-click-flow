import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { listBugReports } from "@/services/bugReportService";
import { manageSupportInquiries } from "@/services/adminOperationsService";
import { listFaqKnowledge } from "@/services/faqService";
import { createRefreshGuard } from "@/lib/refreshGuard";

/**
 * 관리자 Q&A·AI 챗봇 대시보드 통합 데이터 훅.
 * 30초 자동 갱신, 수동 새로고침 지원.
 * 실제 데이터만 사용(가짜 수치 금지).
 */
export function useAdminQna() {
  const [summary, setSummary] = useState(null);
  const [breakdown, setBreakdown] = useState(null);
  const [inquiries, setInquiries] = useState([]);
  const [bugs, setBugs] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [lastFetchedAt, setLastFetchedAt] = useState(null);

  const fetchAll = useCallback(async () => {
    setError(false);
    try {
      const [statsRes, inqRes, bugRes, faqRes] = await Promise.all([
        base44.functions.invoke("getQnaStats", {}),
        manageSupportInquiries({ action: "list" }),
        listBugReports(),
        listFaqKnowledge(),
      ]);
      const stats = statsRes?.data ?? statsRes;
      if (stats?.ok) {
        setSummary(stats.summary);
        setBreakdown(stats.breakdown);
      }
      setInquiries(inqRes?.inquiries || []);
      setBugs(bugRes?.items || []);
      setFaqs(faqRes?.items || []);
      setLastFetchedAt(new Date());
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
    const guard = createRefreshGuard();
    const timer = window.setInterval(() => guard(fetchAll), 30000);
    return () => window.clearInterval(timer);
  }, [fetchAll]);

  return { summary, breakdown, inquiries, bugs, faqs, loading, error, lastFetchedAt, refetch: fetchAll };
}