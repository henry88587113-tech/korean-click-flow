import React from "react";
import WordMatchGameRunner from "@/components/games/WordMatchGameRunner";

/**
 * 단어 매칭(word_match) 단판 라우트 페이지.
 * 난이도는 beginner / intermediate_advanced 두 종류만 존재한다.
 */
export default function WordMatchGamePage({ difficulty = "beginner" }) {
  return <WordMatchGameRunner difficulty={difficulty} />;
}