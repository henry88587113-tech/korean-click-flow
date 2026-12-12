import React from "react";
import WordPuzzleGameRunner from "@/components/games/WordPuzzleGameRunner";

/**
 * 낱말 퍼즐(word_puzzle) 단판 라우트 페이지.
 * 난이도는 beginner / intermediate / advanced 3단계. intermediate_advanced는
 * backward compatibility 전용 route로만 유지되며 소개·선택 UI에는 노출하지 않는다.
 */
export default function WordPuzzleGamePage({ difficulty = "beginner" }) {
  return <WordPuzzleGameRunner difficulty={difficulty} />;
}