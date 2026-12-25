import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import { getGameTutorial, shouldAutoShowTutorial, tutorialUi } from "@/lib/gameTutorials";

/**
 * 2026-12-26 🎮 게임 화면 하나에 붙이는 인터랙티브 튜토리얼 훅.
 *
 *   const tutorial = useGameTutorial("typing", { ready: gameState === "playing" });
 *   <GameStageShell tutorial={tutorial} ...>          ← [?] 다시보기 버튼 + 오버레이
 *   if (tutorial.open) return;                         ← 타이머 일시정지(카운트다운 effect)
 *   usePauseShift(tutorial.open, startedAtRef);         ← 경과시간 타이머 보정(선택)
 *
 *  · 처음 1번만 자동 표시(localStorage kcf.tutorial.v1.{gameKey}) — ready 가 true 일 때만.
 *  · [?] 버튼은 저장값과 무관하게 언제든 다시 연다.
 *  · liveMatch(실시간 대결방)에서는 자동 표시하지 않는다(수동 [?] 로만).
 *  · isOpenRef.current 는 setInterval 콜백 안에서 "지금 튜토리얼이 열려 있는지"를
 *    재시작 없이(남은 시간 초기화 없이) 확인할 때 쓴다.
 */
export function useGameTutorial(gameKey, { auto = true, liveMatch = false, ready = true } = {}) {
  const { lang } = useI18n();
  const hasTutorial = Boolean(getGameTutorial(gameKey));
  const [open, setOpen] = useState(false);
  const isOpenRef = useRef(false);
  isOpenRef.current = open;
  // 게임 키마다 "자동 판단을 이미 했는지" 한 번만 기록한다(릴레이처럼 게임이 이어 바뀔 때도 게임별 1번).
  const autoTriedRef = useRef(new Set());

  useEffect(() => {
    if (!hasTutorial || !ready) return;
    if (autoTriedRef.current.has(gameKey)) return;
    autoTriedRef.current.add(gameKey);
    if (shouldAutoShowTutorial({ gameKey, liveMatch, auto })) setOpen(true);
  }, [hasTutorial, ready, gameKey, liveMatch, auto]);

  const openTutorial = useCallback(() => {
    if (hasTutorial) setOpen(true);
  }, [hasTutorial]);
  const closeTutorial = useCallback(() => setOpen(false), []);
  const helpLabel = useMemo(() => tutorialUi("help", lang), [lang]);

  return useMemo(
    () => ({
      gameKey,
      hasTutorial,
      open,
      isOpenRef,
      openTutorial,
      closeTutorial,
      helpLabel,
    }),
    [gameKey, hasTutorial, open, openTutorial, closeTutorial, helpLabel],
  );
}

/**
 * 경과시간 타이머(startedAtRef 기준 = Date.now() - startedAtRef)가
 * 튜토리얼이 열린 동안 흐르지 않도록 시작 시각을 뒤로 미룬다.
 *  · 튜토리얼이 닫힐 때 "열려 있던 시간"만큼 startedAtRef.current 를 더한다.
 *  · useEffect 가 아니라 렌더에서 ref 만 갱신하므로 추가 렌더가 없다.
 */
export function usePauseShift(isOpen, startedAtRef) {
  const pausedAtRef = useRef(0);
  useEffect(() => {
    if (isOpen) {
      if (!pausedAtRef.current) pausedAtRef.current = Date.now();
      return;
    }
    if (pausedAtRef.current && startedAtRef?.current) {
      startedAtRef.current += Date.now() - pausedAtRef.current;
    }
    pausedAtRef.current = 0;
  }, [isOpen, startedAtRef]);
}

export default useGameTutorial;
