import { describe, expect, it, vi } from "vitest";
import {
  judgeTikitakaAnswerFull,
  parseTikitakaSemanticVerdict,
  type TikitakaSemanticJudgeClient,
} from "../../base44/shared/tikitakaJudge.ts";

type MockReturn = "CORRECT" | "WRONG" | "throw" | "malformed";

function mockClient(verdict: MockReturn): { client: TikitakaSemanticJudgeClient; invokeLLM: ReturnType<typeof vi.fn> } {
  const invokeLLM = vi.fn(async () => {
    if (verdict === "throw") throw new Error("llm down");
    if (verdict === "malformed") return { verdict: "MAYBE", reason: "?" };
    return { verdict, reason: "test reason" };
  });
  const client: TikitakaSemanticJudgeClient = {
    integrations: { Core: { InvokeLLM: invokeLLM } },
  };
  return { client, invokeLLM };
}

describe("티키타카 의미 판정 (judgeTikitakaAnswerFull)", () => {
  it("기존 정답과 동일 → 즉시 CORRECT, AI 호출 없음", async () => {
    const { client, invokeLLM } = mockClient("WRONG"); // AI가 WRONG이더라도 호출 안 함
    const r = await judgeTikitakaAnswerFull({
      selectedAnswer: "좋아요, 작은 걸로 골라요.",
      correctAnswer: "좋아요, 작은 걸로 골라요.",
      prompt: "가: 기념품 하나 살까요? 나: ___",
      client,
    });
    expect(r.kind).toBe("judged");
    if (r.kind === "judged") {
      expect(r.judgment.isCorrect).toBe(true);
      expect(r.judgment.score).toBe(10);
      expect(r.judgment.errorType).toBe("none");
    }
    expect(invokeLLM).not.toHaveBeenCalled();
  });

  it("문제1 — 자연스러운 다른 답('아니요, 비싸요.') → AI CORRECT → 최종 CORRECT", async () => {
    const { client } = mockClient("CORRECT");
    const r = await judgeTikitakaAnswerFull({
      selectedAnswer: "아니요, 비싸요.",
      correctAnswer: "좋아요, 작은 걸로 골라요.",
      prompt: "가: 기념품 하나 살까요? 나: ___",
      client,
    });
    expect(r.kind).toBe("judged");
    if (r.kind === "judged") {
      expect(r.judgment.isCorrect).toBe(true);
      expect(r.judgment.score).toBe(10);
    }
  });

  it("문제6 — 위치 질문의 다른 자연답('은행 맞은편에 있어요.') → AI CORRECT → 최종 CORRECT", async () => {
    const { client } = mockClient("CORRECT");
    const r = await judgeTikitakaAnswerFull({
      selectedAnswer: "은행 맞은편에 있어요.",
      correctAnswer: "복도 끝에 있어요.",
      prompt: "가: 이 건물 화장실은 어디에 있어요? 나: ___",
      client,
    });
    expect(r.kind).toBe("judged");
    if (r.kind === "judged") {
      expect(r.judgment.isCorrect).toBe(true);
      expect(r.judgment.score).toBe(10);
    }
  });

  it("의미 불일치 — '네, 일주일에 한 번 와요.' → AI WRONG → 최종 WRONG", async () => {
    const { client } = mockClient("WRONG");
    const r = await judgeTikitakaAnswerFull({
      selectedAnswer: "네, 일주일에 한 번 와요.",
      correctAnswer: "네, 매일 전화해요.",
      prompt: "가: 가족과 자주 전화해요? 나: ___",
      client,
    });
    expect(r.kind).toBe("judged");
    if (r.kind === "judged") {
      expect(r.judgment.isCorrect).toBe(false);
      expect(r.judgment.score).toBe(0);
      expect(r.judgment.errorType).toBe("wrong_choice");
    }
  });

  it("AI 장애(throw) → semantic_unavailable (학생 오답으로 확정하지 않음)", async () => {
    const { client } = mockClient("throw");
    const r = await judgeTikitakaAnswerFull({
      selectedAnswer: "아니요, 비싸요.",
      correctAnswer: "좋아요, 작은 걸로 골라요.",
      prompt: "가: 기념품 하나 살까요? 나: ___",
      client,
    });
    expect(r.kind).toBe("semantic_unavailable");
  });

  it("AI 응답 파싱 실패(malformed verdict) → semantic_unavailable", async () => {
    const { client } = mockClient("malformed");
    const r = await judgeTikitakaAnswerFull({
      selectedAnswer: "아니요, 비싸요.",
      correctAnswer: "좋아요, 작은 걸로 골라요.",
      prompt: "가: 기념품 하나 살까요? 나: ___",
      client,
    });
    expect(r.kind).toBe("semantic_unavailable");
  });

  it("빈 답 → 즉시 empty 오답, AI 호출 없음", async () => {
    const { client, invokeLLM } = mockClient("CORRECT");
    const r = await judgeTikitakaAnswerFull({
      selectedAnswer: "   ",
      correctAnswer: "좋아요, 작은 걸로 골라요.",
      prompt: "가: 기념품 하나 살까요? 나: ___",
      client,
    });
    expect(r.kind).toBe("judged");
    if (r.kind === "judged") {
      expect(r.judgment.isCorrect).toBe(false);
      expect(r.judgment.errorType).toBe("empty");
    }
    expect(invokeLLM).not.toHaveBeenCalled();
  });
});

describe("parseTikitakaSemanticVerdict", () => {
  it("객체 응답 파싱 (대소문자 정규화)", () => {
    expect(parseTikitakaSemanticVerdict({ verdict: "CORRECT", reason: "ok" })).toEqual({ verdict: "CORRECT", reason: "ok" });
    expect(parseTikitakaSemanticVerdict({ verdict: "wrong", reason: "no" })).toEqual({ verdict: "WRONG", reason: "no" });
  });
  it("문자열 JSON 응답 파싱", () => {
    expect(parseTikitakaSemanticVerdict('{"verdict":"CORRECT","reason":"ok"}')).toEqual({ verdict: "CORRECT", reason: "ok" });
  });
  it("잘못된 verdict / null → null", () => {
    expect(parseTikitakaSemanticVerdict({ verdict: "MAYBE" })).toBeNull();
    expect(parseTikitakaSemanticVerdict(null)).toBeNull();
    expect(parseTikitakaSemanticVerdict("not-json")).toBeNull();
  });
});