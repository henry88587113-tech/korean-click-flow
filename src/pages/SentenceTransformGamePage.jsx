import React from "react";
import SentenceTransformGameRunner from "@/components/games/SentenceTransformGameRunner";

/**
 * 문장 변신(sentence_transform) 게임 페이지.
 * difficulty: "beginner"(듣기+5지선다) | "intermediate_advanced"(듣고 직접 입력)
 */
export default function SentenceTransformGamePage({ difficulty = "beginner" }) {
  const safeDifficulty = difficulty === "intermediate_advanced" ? "intermediate_advanced" : "beginner";
  return <SentenceTransformGameRunner difficulty={safeDifficulty} />;
}