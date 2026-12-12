import { useCallback, useEffect, useState } from "react";
import { fetchMyListenRepeatStats } from "@/services/listenRepeatLearningService";

// 나의 듣고 따라 말하기 학습 통계 조회(마이페이지 전용).
export default function useMyListenRepeatStats() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchMyListenRepeatStats();
      if (res && res.ok) {
        setData(res);
      } else {
        setError("듣기 학습 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    } catch {
      setError("듣기 학습 기록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, refetch: load };
}