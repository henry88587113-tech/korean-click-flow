import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/AuthContext';
import { loadMyMessenger } from '@/lib/studentMessengerService';

export const TEACHER_MESSAGES_EVENT = 'kcf-teacher-messages-changed';

export function broadcastTeacherMessagesChanged() {
  try {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(TEACHER_MESSAGES_EVENT));
  } catch (e) { /* noop */ }
}

/**
 * 📬 학생용 선생님 메시지 — 내 uid 의 메시지·답장만(bounded 조회).
 * · 화면을 열 때 1회 · 창 포커스 복귀 · 60초 폴링 · 확인/답장 직후 이벤트로 재조회.
 */
export function useMyTeacherMessages({ pollMs = 60000 } = {}) {
  const { isAuthenticated, user } = useAuth();
  const uid = user?.id || '';
  const alive = useRef(true);
  const [state, setState] = useState({ loading: true, error: '', messages: [], replies: [], loadedAt: 0 });

  const refetch = useCallback(async () => {
    if (!isAuthenticated || !uid) {
      setState({ loading: false, error: '', messages: [], replies: [], loadedAt: Date.now() });
      return;
    }
    setState((prev) => ({ ...prev, loading: prev.messages.length === 0 }));
    try {
      const data = await loadMyMessenger(uid);
      if (!alive.current) return;
      setState({ loading: false, error: '', messages: data.messages || [], replies: data.replies || [], loadedAt: Date.now() });
    } catch (e) {
      if (!alive.current) return;
      setState((prev) => ({ ...prev, loading: false, error: String(e?.code || e?.message || 'load_failed') }));
    }
  }, [isAuthenticated, uid]);

  useEffect(() => {
    alive.current = true;
    refetch();
    return () => { alive.current = false; };
  }, [refetch]);

  useEffect(() => {
    if (!uid) return undefined;
    const tick = () => {
      try {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      } catch (e) { /* noop */ }
      refetch();
    };
    const iv = setInterval(tick, pollMs);
    const onFocus = () => refetch();
    const onEv = () => refetch();
    window.addEventListener('focus', onFocus);
    window.addEventListener(TEACHER_MESSAGES_EVENT, onEv);
    return () => {
      clearInterval(iv);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(TEACHER_MESSAGES_EVENT, onEv);
    };
  }, [uid, refetch, pollMs]);

  const unreadCount = state.messages.filter((m) => m && m.confirmed !== true).length;

  return { ...state, unreadCount, refetch, uid };
}
