import { useCallback, useEffect, useState } from "react";
import { fetchAdminListenRepeatAnalytics } from "@/services/listenRepeatLearningService";

// 관리자 듣고 따라 말하기 분석 데이터 조회(기간별 전체 현황 + 회원별 목록 + 회원 상세).
export default function useAdminListenRepeatAnalytics() {
  const [period, setPeriod] = useState("all");
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState({ open: false, loading: false, data: null, error: "" });

  const load = useCallback(async (nextPeriod) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminListenRepeatAnalytics({ period: nextPeriod });
      if (res && res.ok) {
        setSummary(res.summary || null);
        setRows(res.rows || []);
      } else {
        setError("듣기 학습 분석 데이터를 불러오지 못했어요.");
      }
    } catch {
      setError("듣기 학습 분석 데이터를 불러오지 못했어요.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(period);
  }, [period, load]);

  const openMemberDetail = useCallback(async (memberId) => {
    setDetail({ open: true, loading: true, data: null, error: "" });
    try {
      const res = await fetchAdminListenRepeatAnalytics({ period: "all", memberId });
      if (res && res.ok && res.detail) {
        setDetail({ open: true, loading: false, data: res.detail, error: "" });
      } else {
        setDetail({ open: true, loading: false, data: null, error: "회원 상세를 불러오지 못했어요." });
      }
    } catch {
      setDetail({ open: true, loading: false, data: null, error: "회원 상세를 불러오지 못했어요." });
    }
  }, []);

  const closeMemberDetail = useCallback(() => {
    setDetail((prev) => ({ ...prev, open: false }));
  }, []);

  return { period, setPeriod, summary, rows, loading, error, refetch: load, detail, openMemberDetail, closeMemberDetail };
}