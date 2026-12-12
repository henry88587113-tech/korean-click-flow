import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { listAdminNotifications } from "@/services/notificationService";

/**
 * 관리자 알림 대시보드 데이터 훅.
 * - 알림 목록: 기존 listAdminNotifications 재사용(발송 로직 미수정).
 * - 읽음 집계: NotificationRead 1회 로드 후 notification_id별 distinct reader 수.
 * - 수신자 수 분모: 비관리자 회원 수(User), 레벨별 회원 수(UserAccountStatus).
 * - 모든 값은 실제 데이터(추정치 금지). 조회 실패 시 해당 값 0/빈값.
 */
export function useAdminNotifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [nameById, setNameById] = useState({});
  const [readMap, setReadMap] = useState({});
  const [readDetailMap, setReadDetailMap] = useState({});
  const [nonAdminCount, setNonAdminCount] = useState(0);
  const [levelCounts, setLevelCounts] = useState({});

  const reload = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const list = await listAdminNotifications();
      setItems(Array.isArray(list) ? list : []);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useEffect(() => {
    let alive = true;
    // 회원: 비관리자 수 + id→이름 맵
    base44.entities.User.list("-created_date", 500)
      .then((users) => {
        if (!alive) return;
        const arr = Array.isArray(users) ? users : [];
        const nonAdmin = arr.filter((u) => u.role !== "admin");
        setNonAdminCount(nonAdmin.length);
        const map = {};
        arr.forEach((u) => {
          map[u.id] = u.full_name || u.email || u.id;
        });
        setNameById(map);
      })
      .catch(() => {});
    // 레벨별 회원 수(실제 수신자 분모)
    base44.entities.UserAccountStatus.list("-created_date", 500)
      .then((rows) => {
        if (!alive) return;
        const arr = Array.isArray(rows) ? rows : [];
        const counts = {};
        arr.forEach((r) => {
          const lvl = r.current_level;
          if (lvl) counts[lvl] = (counts[lvl] || 0) + 1;
        });
        setLevelCounts(counts);
      })
      .catch(() => {});
    // 읽음 기록: notification_id별 distinct reader 수
    base44.entities.NotificationRead.list("-created_date", 2000)
      .then((rows) => {
        if (!alive) return;
        const arr = Array.isArray(rows) ? rows : [];
        const detail = {}; // notification_id -> Map(uid -> read_at)
        arr.forEach((r) => {
          const nid = String(r.notification_id || "");
          if (!nid) return;
          if (!detail[nid]) detail[nid] = new Map();
          const uid = String(r.created_by_id || r.id || "");
          if (!detail[nid].has(uid)) detail[nid].set(uid, r.read_at || null);
        });
        const counts = {};
        Object.keys(detail).forEach((k) => {
          counts[k] = detail[k].size;
        });
        setReadMap(counts);
        setReadDetailMap(detail);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return { items, loading, error, nameById, readMap, readDetailMap, nonAdminCount, levelCounts, reload };
}