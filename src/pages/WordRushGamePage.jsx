import React from "react";
import WordRushGameRunner from "@/components/games/WordRushGameRunner";

/**
 * 단어 폭주 단판 페이지.
 * 테스트 테마: 음식과 요리 / 초급자 / 90초. 문제를 미리 조회하지 않는다(정답 목록 비노출).
 * 저장·학습 이력·랭킹은 일절 수행하지 않는다(테스트 버전).
 */
export default function WordRushGamePage() {
  return (
    <WordRushGameRunner
      theme="음식과 요리"
      difficulty="beginner"
      backTo="/games/start/word_rush"
    />
  );
}