import React from "react";
import TopikGameRunner from "@/components/games/TopikGameRunner";

/**
 * 📝 TOPIK I·II 실전 게임 페이지.
 * level: "topik1"(TOPIK I 초급) | "topik2"(TOPIK II 중·고급)
 */
export default function TopikGamePage({ level = "topik1" }) {
  const safeLevel = level === "topik2" ? "topik2" : "topik1";
  return <TopikGameRunner level={safeLevel} />;
}
