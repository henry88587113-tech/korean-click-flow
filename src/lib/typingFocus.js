import { useEffect, useRef } from 'react';

/**
 * 타이핑 입력창 포커스 게이트.
 *
 * 이동키(W·A·S·D)를 누른 채 문이 열리면, 브라우저가 계속 보내는 키 반복이 방금 뜬
 * 입력창에 먼저 들어간다(뮤즈 재검수: 남은 'dd'·'d'가 입력창에 미리 채워짐).
 * 그래서 문이 열린 뒤
 *   ① 최소 minDelay(기본 180ms) 기다리고
 *   ② 마지막 키 입력(누름·뗌)에서 quietMs(기본 140ms) 조용해진 뒤에야 포커스를 준다.
 * 키를 계속 누르고 있으면 maxWait(기본 900ms)까지만 기다린다(그 뒤엔 입력을 막지 않는다).
 *
 * @param {boolean} enabled 타이핑 입력창이 지금 보이는가
 * @param {string} resetKey 문제가 바뀌는 열쇠(문 id + 단계) — 바뀌면 게이트를 다시 건다
 * @param {(focus: boolean) => void} [onReady] 포커스를 줄 때 알린다(남은 글자를 비우는 데 쓴다)
 */
export function useTypingFocusGate(enabled, resetKey = '', onReady) {
  const ref = useRef(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    if (!enabled) return undefined;
    const el = ref.current;
    if (!el) return undefined;
    let cancelled = false;
    const openedAt = Date.now();
    let lastKeyAt = 0;
    const noteKey = () => {
      lastKeyAt = Date.now();
    };
    // 캡처 단계로 듣는다 — 게임의 이동 키 처리(입력창에서는 무시)와 상관없이 키가 눌린 사실만 본다.
    window.addEventListener('keydown', noteKey, true);
    window.addEventListener('keyup', noteKey, true);

    let timer = 0;
    const tick = () => {
      if (cancelled) return;
      const now = Date.now();
      const quiet = now - lastKeyAt;
      const waited = now - openedAt;
      if ((waited >= 180 && quiet >= 140) || waited >= 900) {
        const input = ref.current;
        if (input) {
          if (document.activeElement !== input) input.focus({ preventScroll: true });
          readyRef.current?.(true);
        }
        return;
      }
      timer = window.setTimeout(tick, 40);
    };
    timer = window.setTimeout(tick, 60);

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener('keydown', noteKey, true);
      window.removeEventListener('keyup', noteKey, true);
    };
    // resetKey 가 바뀌면(다음 문제) 게이트를 다시 건다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, resetKey]);

  return ref;
}
