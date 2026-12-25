import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { matchGamePath, writeLastPlay } from "@/lib/lastPlay";

// 🃏 마지막으로 친 게임·난이도 기억 — 게임 화면(/games/<slug>/<level>)에 들어오면
// localStorage(kcf.lastPlay.v1)에 저장한다. 첫 화면 [▶ 바로 한 판] 이 이 값을 쓴다.
// 화면을 그리지 않는다(부수효과만).
export default function LastPlayTracker() {
  const { pathname } = useLocation();

  useEffect(() => {
    const hit = matchGamePath(pathname);
    if (hit) writeLastPlay(hit);
  }, [pathname]);

  return null;
}
