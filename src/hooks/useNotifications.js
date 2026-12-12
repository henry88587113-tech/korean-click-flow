import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  fetchMyNotifications,
  markNotificationReadApi,
  markAllNotificationsReadApi,
  markNewsNotificationsReadApi,
} from "@/services/notificationService";
import { hasUnreadNews } from "@/lib/notificationUtils";
import {
  NOTIFICATIONS_CHANGED_EVENT,
  broadcastNotificationsChanged,
} from "@/lib/notificationEvents";

const POLL_INTERVAL_MS = 45000;

/**
 * 로그인 학습자의 알림 목록/미읽음 수 조회 훅.
 * - 마운트 시 1회 조회
 * - 45초 간격 폴링
 * - 창 포커스 복귀 시 즉시 재조회
 * 알림 관련 쿼리만 갱신하며 기존 앱 캐시 설정은 변경하지 않는다.
 */
export function useNotifications() {
  const { isAuthenticated, user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refetch = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const data = await fetchMyNotifications("all");
      if (!mountedRef.current) return;
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (e) {
      if (!mountedRef.current) return;
      setError(true);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  // 사용자 전환 시 이전 계정 알림/미읽음 캐시를 즉시 초기화(새 계정 재조회 전 잔류 방지)
  useEffect(() => {
    setNotifications([]);
    setUnreadCount(0);
    setError(false);
  }, [user?.id]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const interval = setInterval(refetch, POLL_INTERVAL_MS);
    const onFocus = () => refetch();
    const onChanged = () => refetch();
    window.addEventListener("focus", onFocus);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    };
  }, [isAuthenticated, refetch]);

  const markRead = useCallback(async (id) => {
    try {
      await markNotificationReadApi(id);
    } catch (e) {
      // 읽음 처리 실패 시 상세 모달에서 재시도 가능하도록 false 반환(상태 유지)
      return false;
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
    broadcastNotificationsChanged();
    return true;
  }, []);

  const markAllRead = useCallback(async () => {
    let ok = true;
    try {
      await markAllNotificationsReadApi();
    } catch (e) {
      ok = false;
    }
    if (!ok) {
      refetch();
      return;
    }
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    broadcastNotificationsChanged();
  }, [refetch]);

  // 공지사항 메뉴 '새 소식' 배지 확인 처리: 자동 '새 소식' 알림만 읽음, 일반 알림은 그대로 유지.
  const markNewsRead = useCallback(async () => {
    try {
      await markNewsNotificationsReadApi();
    } catch (e) {
      refetch();
      return false;
    }
    await refetch();
    broadcastNotificationsChanged();
    return true;
  }, [refetch]);

  return {
    isAuthenticated,
    notifications,
    unreadCount,
    hasUnreadNews: hasUnreadNews(notifications),
    loading,
    error,
    refetch,
    markRead,
    markAllRead,
    markNewsRead,
  };
}