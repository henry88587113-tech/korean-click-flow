import React from "react";
import TypingPracticePage from "@/pages/TypingPracticePage";

// 하드코딩 fallback 문제 (CSV 교재가 없거나 Backend 미준비 시 사용)
const SENTENCES = [
  "오늘 저녁에 같이 밥 먹을래요?",
  "지금 지하철을 타고 가는 중이에요.",
  "주말에는 보통 집에서 쉬어요.",
  "이 근처에 맛있는 식당이 있어요?",
  "회의가 끝나면 바로 연락드릴게요.",
  "생각보다 시간이 오래 걸렸어요.",
  "비가 올 것 같으니 우산을 챙기세요.",
  "저는 매운 음식을 잘 먹지 못해요.",
  "약속 시간보다 조금 늦을 것 같아요.",
  "다음 주에 다시 이야기해도 괜찮아요?",
];

export default function TypingGameIntermediate() {
  return (
    <TypingPracticePage
      gameType="typing"
      level="intermediate"
      fallbackQuestions={SENTENCES}
    />
  );
}