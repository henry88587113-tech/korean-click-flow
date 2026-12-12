import { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { addLocalStudySeconds } from "@/lib/textbookLocalProgress";

import {
  startTextbookStudySession,
  heartbeatTextbookStudySession,
  endTextbookStudySession,
} from "@/services/textbookLearningService";

/**
 * 교재 Reader 학습 세션 tracker.
 * - 로그인 사용자만 세션을 시작한다(게스트는 아무 동작 없음).
 * - heartbeat는 document.visibilityState === "visible" && window focus 상태에서만 전송.
 *   탭 이동/최소화 구간은 heartbeat를 보내지 않아 활성 학습시간에 포함되지 않는다.
 * - hidden → visible 복귀 시 서버 학습시각을 리셋(resume heartbeat)한다.
 *   숨김 구간이 나중에 소급 가산되는 것을 차단한다.
 * - 클라이언트는 공부한 초를 직접 보내지 않는다(서버가 timestamp 차이로 계산 → 시간 부풀림 없음).
 * - 시작 요청이 서버로 나간 이후 이탈하더라도 종료 요청을 보장한다(고아 세션 방지).
 * - 저장 실패(시작/heartbeat)는 saveError로 노출해 학생이 다시 시도할 수 있다.
 *   재시도는 같은 session_key를 재사용하므로 중복 세션이 생기지 않는다(서버 멱등).
 * - 종료 실패는 화면이 사라진 뒤이므로 1회 재시도 후 best effort로 끝낸다(heartbeat 기반 우선).
 */

const HEARTBEAT_INTERVAL_MS = 30 * 1000;

export default function useTextbookStudyTracker({ slug, enabled = true }) {
  const sessionKeyRef = useRef(null);
  const startInvokedRef = useRef(false);
  const retryRef = useRef(null);

  const [saveError, setSaveError] = useState(null); // null | "start" | "heartbeat"
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (!enabled || !slug) return undefined;
    let disposed = false;
    let timer = null;
    let resuming = false;

    // 활성 판정: 탭이 보이고 포커스를 가진 경우만.
    const canSend = () =>
      typeof document !== "undefined" &&
      document.visibilityState === "visible" &&
      (typeof document.hasFocus !== "function" || document.hasFocus());

    const start = async () => {
      const sessionKey = sessionKeyRef.current;
      if (!sessionKey || disposed) return false;
      try {
        const resp = await startTextbookStudySession({ slug, sessionKey });
        if (disposed) return false;
        if (!resp || !resp.ok) {
          setSaveError("start");
          return false;
        }
        setSaveError(null);
        return true;
      } catch {
        if (!disposed) setSaveError("start");
        return false;
      }
    };

    // visible 복귀 시 서버 학습시각 재설정(시간 미가산). 숨김 구간 소급 가산 방지.
    const sendResumeReset = async () => {
      const sessionKey = sessionKeyRef.current;
      if (!sessionKey || disposed || resuming || !canSend()) return;
      resuming = true;
      try {
        await heartbeatTextbookStudySession(sessionKey, { resume: true });
      } catch {
        // 재개 리셋 실패는 다음 복귀 이벤트에서 재시도한다.
      } finally {
        resuming = false;
      }
    };

    const sendHeartbeat = async () => {
      const currentKey = sessionKeyRef.current;
      if (!currentKey || disposed || !canSend()) return;
      try {
        await heartbeatTextbookStudySession(currentKey);
        if (!disposed) setSaveError(null);
      } catch {
        // 서버 저장 실패 분은 이 기기에 쌓아 두어 학습시간이 사라지지 않게 한다(로컬 폴백).
        addLocalStudySeconds(slug, HEARTBEAT_INTERVAL_MS / 1000);
        if (!disposed) setSaveError("heartbeat");
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") sendResumeReset();
    };
    const onFocus = () => sendResumeReset();

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);

    (async () => {
      try {
        // 새로고침 직후 Firebase 세션 복원 전에는 currentUser가 null이다.
        // 게스트로 단정하지 않고 잠시 기다린다(최대 약 6초).
        let authed = false;
        for (let i = 0; i < 20 && !authed && !disposed; i += 1) {
          try {
            authed = await base44.auth.isAuthenticated();
          } catch (e) {
            authed = false;
          }
          if (!authed) await new Promise((r) => setTimeout(r, 300));
        }
        if (!authed || disposed) return;
        const sessionKey = `tss_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        // 생성 시점에 key를 보관한다 — 시작 응답 전 이탈 시에도 종료 요청이 가능하도록.
        sessionKeyRef.current = sessionKey;
        startInvokedRef.current = true;
        const started = await start();
        if (!started || disposed) return;
        timer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
      } catch {
        // 세션 시작 실패는 학습 UX를 막지 않는다(배너로 안내).
      }
    })();

    // 다시 시도: 시작 실패면 같은 session_key로 재시작, heartbeat 실패면 즉시 재전송.
    retryRef.current = async () => {
      if (disposed) return;
      if (!startInvokedRef.current) return;
      if (timer) {
        await sendHeartbeat();
        return;
      }
      const started = await start();
      if (started && !disposed) {
        timer = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);
      }
    };

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      retryRef.current = null;
      if (timer) clearInterval(timer);
      const sessionKey = sessionKeyRef.current;
      sessionKeyRef.current = null;
      // 시작 요청이 이미 나간 경우 종료를 보장한다(응답 전 이탈 포함).
      // hidden 상태에서의 종료는 숨김 시간이 가산되지 않도록 생략한다(heartbeat 기반 우선).
      if (sessionKey && startInvokedRef.current && canSend()) {
        endTextbookStudySession(sessionKey).catch(() => {
          // 종료 실패는 1회 재시도 후 best effort(이미 화면 이탈 상태라 안내 불가).
          endTextbookStudySession(sessionKey).catch(() => {});
        });
      }
      startInvokedRef.current = false;
    };
  }, [slug, enabled]);

  const retry = useCallback(async () => {
    if (!retryRef.current) return;
    setRetrying(true);
    try {
      await retryRef.current();
    } finally {
      setRetrying(false);
    }
  }, []);

  return { saveError, retrying, retry };
}