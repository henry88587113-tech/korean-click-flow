import { createContext, useContext } from "react";

// GameStageShell 이 제공하는 튜토리얼 손잡이 — 이 안의 버튼·컴포넌트가 [?] 다시보기를 읽는다.
// 값: useGameTutorial() 반환값 | null (튜토리얼이 없는 화면)
export const TutorialContext = createContext(null);

export function useTutorial() {
  return useContext(TutorialContext);
}
