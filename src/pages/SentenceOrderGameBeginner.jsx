import React from "react";
import SentenceOrderGamePage from "@/pages/SentenceOrderGamePage";

/**
 * 문장 나열 초급 게임 페이지.
 * 공통 페이지(SentenceOrderGamePage)에 difficulty="beginner"를 전달해 위임한다.
 * 초급 동작은 공통 페이지가 그대로 유지한다.
 */
export default function SentenceOrderGameBeginner() {
  return <SentenceOrderGamePage difficulty="beginner" />;
}