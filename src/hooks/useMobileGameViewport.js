import { useEffect, useState } from "react";

/**
 * 모바일 가상 키보드가 열린 실제 viewport를 추적한다.
 * 문서 스크롤 보정 대신, 게임 화면 자체를 visualViewport 높이에 고정할 수 있도록
 * CSS 변수와 html[data-game-keyboard-open] 상태를 동기화한다.
 */
export function useMobileGameViewport() {
  const [state, setState] = useState({
    viewportHeight: 0,
    viewportOffsetTop: 0,
    keyboardOffset: 0,
    keyboardOpen: false,
  });

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const root = document.documentElement;
    const vv = window.visualViewport;
    let rafId = 0;

    const apply = () => {
      rafId = 0;
      const viewportHeight = Math.max(1, Math.round(vv?.height || window.innerHeight || 1));
      const viewportOffsetTop = Math.max(0, Math.round(vv?.offsetTop || 0));
      const keyboardOffset = Math.max(
        0,
        Math.round((window.innerHeight || viewportHeight) - viewportHeight - viewportOffsetTop)
      );
      const coarsePointer = window.matchMedia?.("(pointer: coarse)")?.matches ?? false;
      const keyboardOpen = coarsePointer && keyboardOffset >= 80;

      root.style.setProperty("--game-viewport-height", `${viewportHeight}px`);
      root.style.setProperty("--game-viewport-offset-top", `${viewportOffsetTop}px`);
      root.style.setProperty("--game-keyboard-offset", `${keyboardOffset}px`);
      if (keyboardOpen) root.dataset.gameKeyboardOpen = "true";
      else delete root.dataset.gameKeyboardOpen;

      setState({ viewportHeight, viewportOffsetTop, keyboardOffset, keyboardOpen });
    };

    const schedule = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(apply);
    };

    apply();
    vv?.addEventListener("resize", schedule);
    vv?.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      vv?.removeEventListener("resize", schedule);
      vv?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      root.style.removeProperty("--game-viewport-height");
      root.style.removeProperty("--game-viewport-offset-top");
      root.style.removeProperty("--game-keyboard-offset");
      delete root.dataset.gameKeyboardOpen;
    };
  }, []);

  return state;
}
