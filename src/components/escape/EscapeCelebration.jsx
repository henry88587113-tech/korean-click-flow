import { useEffect, useRef } from "react";
import { celebrateEscape, celebrateRecord } from "@/lib/confetti";

/**
 * EscapeCelebration — 미로 방탈출 탈출 성공 순간의 폭죽.
 * 결과 화면이 그려질 때 한 번만 터뜨린다('동작 줄이기' 사용자는 자동으로 건너뜀).
 * 이번 판이 최고 기록이면 더 크게 터뜨린다.
 */
export default function EscapeCelebration({ isBest = false }) {
  const firedRef = useRef(false);
  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;
    try {
      if (isBest) celebrateRecord();
      else celebrateEscape();
    } catch {
      /* 폭죽이 실패해도 결과 화면은 그대로 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
