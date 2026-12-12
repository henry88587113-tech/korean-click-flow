import React from "react";
import TypingPracticePage from "@/pages/TypingPracticePage";

// 하드코딩 fallback 문제 (CSV 교재가 없거나 Backend 미준비 시 사용)
const SENTENCES = [
  "안녕하세요.",
  "감사합니다.",
  "저는 학생이에요.",
  "물을 주세요.",
  "오늘 날씨가 좋아요.",
  "저는 한국어를 공부해요.",
  "지금 어디에 가요?",
  "만나서 반가워요.",
  "이 음식은 맛있어요.",
  "내일 다시 만나요.",
];

export default function TypingGameBeginner() {
  return (
    <TypingPracticePage
      gameType="typing"
      level="beginner"
      fallbackQuestions={SENTENCES}
    />
  );
}