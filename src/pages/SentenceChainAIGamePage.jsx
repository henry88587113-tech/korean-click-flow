import React from "react";
import SentenceChainAIGameRunner from "@/features/sentenceChainAI/SentenceChainAIGameRunner";

/**
 * 말문클릭 SENTENCE CHAIN AI 파일럿 페이지.
 * 러너 내부에 난이도 선택/로딩/플레이/결과/오류 phase 가 모두 포함되어 있어
 * 페이지는 단순히 러너를 마운트한다. DB 저장 없음(파일럿).
 */
export default function SentenceChainAIGamePage() {
  return <SentenceChainAIGameRunner />;
}