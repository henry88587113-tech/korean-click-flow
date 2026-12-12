import React from "react";
import TypingPracticePage from "@/pages/TypingPracticePage";

// 하드코딩 fallback 문제 (CSV 교재가 없거나 Backend 미준비 시 사용)
const SENTENCES = [
  "생각해 보고 다시 연락드려도 될까요?",
  "제가 말씀드린 의도는 그게 아니었어요.",
  "아무래도 오늘은 일찍 들어가야 할 것 같아요.",
  "시간이 괜찮으시면 잠깐 이야기 나눌 수 있을까요?",
  "그렇게까지 걱정하지 않으셔도 될 것 같아요.",
  "예상했던 것보다 결과가 훨씬 잘 나왔어요.",
  "제가 잘못 이해한 부분이 있다면 말씀해 주세요.",
  "상황을 조금 더 지켜본 뒤에 결정하는 게 좋겠어요.",
  "갑자기 일정이 변경돼서 미리 연락드리지 못했어요.",
  "서로의 입장을 충분히 이해하고 이야기했으면 좋겠어요.",
];

export default function TypingGameAdvanced() {
  return (
    <TypingPracticePage
      gameType="typing"
      level="advanced"
      fallbackQuestions={SENTENCES}
    />
  );
}