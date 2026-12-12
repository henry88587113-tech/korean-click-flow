// 문장나열 학습형 수동 진행 회귀 테스트
// - 공통 gameEngine의 feedbackDelayMs(800ms)/wrongFeedbackDelayMs(1200ms)는 변경 없음
// - SentenceOrderGameRunner는 정답·오답 모두 자동 이동하지 않고 "다음 문제" 버튼으로 이동
// - 280ms 자동 제출·판정·조각 선택 방식은 유지
import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";
import { getAdvanceDelayMs } from "@/lib/gameEngine";
import { COMMON_GAME_RULES } from "@/lib/gameRulesConfig";

describe("공통 gameEngine 변경 없음", () => {
  it("공통 정답 delay는 800ms 로 유지된다", () => {
    expect(COMMON_GAME_RULES.feedbackDelayMs).toBe(800);
    expect(getAdvanceDelayMs("correct")).toBe(800);
  });
  it("공통 오답 delay는 1200ms 로 유지된다", () => {
    expect(COMMON_GAME_RULES.wrongFeedbackDelayMs).toBe(1200);
    expect(getAdvanceDelayMs("wrong")).toBe(1200);
  });
  it("timeout은 수동 이동(null)을 유지한다", () => {
    expect(getAdvanceDelayMs("timeout")).toBeNull();
    expect(getAdvanceDelayMs(null)).toBeNull();
  });
});

describe("SentenceOrderGameRunner 학습형 수동 진행", () => {
  const src = fs.readFileSync(
    path.resolve("src/components/games/SentenceOrderGameRunner.jsx"),
    "utf-8"
  );

  it("handleNextQuestion 수동 이동 함수가 정의된다", () => {
    expect(src).toContain("const handleNextQuestion = () => {");
    expect(src).toContain("advancingRef.current = true");
  });

  it("정답·오답 후 자동 이동 setTimeout 을 사용하지 않는다", () => {
    // 자동 2초 이동 / 오답 1200ms 이동 제거
    expect(src).not.toContain("SENTENCE_ORDER_CORRECT_DELAY_MS);");
    expect(src).not.toContain("getAdvanceDelayMs(\"wrong\")");
  });

  it("NextQuestionButton 으로 수동 이동 버튼을 렌더한다", () => {
    expect(src).toContain("NextQuestionButton");
    expect(src).toContain("isLastQuestion(currentIndex, totalQuestions)");
  });

  it("280ms 자동 제출·판정·조각 선택 방식은 유지된다", () => {
    expect(src).toContain("AUTO_SUBMIT_DELAY_MS = 280");
    expect(src).toContain("runJudgment()");
    expect(src).toContain("selectPiece");
  });

  it("advancingRef 로 중복 이동을 1회로 보장한다", () => {
    expect(src).toContain("if (advancingRef.current) return");
  });

  it("공통 COMMON_GAME_RULES.feedbackDelayMs 값을 직접 변경하지 않는다", () => {
    const configSrc = fs.readFileSync(
      path.resolve("src/lib/gameRulesConfig.js"),
      "utf-8"
    );
    expect(configSrc).toContain("feedbackDelayMs: 800");
  });
});