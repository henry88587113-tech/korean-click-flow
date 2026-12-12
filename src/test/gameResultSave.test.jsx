import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  validateGameResultData,
  buildGameSessionPayload,
  buildGameAnswerPayloads,
  buildLearningSessionPayload,
  determineRankingEligible,
} from "@/lib/gameResultPayloadUtils";
import { saveGameResult } from "@/services/gameResultSaveService";
import { makeBeginnerGameResult } from "./testHelpers";

// ── Base44 Mock (vi.hoisted로 호이스팅) ────────────────────
const invokeMock = vi.hoisted(() => vi.fn());

vi.mock("@/api/base44Client", () => ({
  base44: {
    functions: {
      invoke: invokeMock,
    },
  },
}));

beforeEach(() => {
  invokeMock.mockReset();
});

// ── A. 결과 저장 payload ──────────────────────────────────
describe("결과 저장 payload", () => {
  const gameData = makeBeginnerGameResult();

  it("1. 총 문제 10", () => {
    const payload = buildGameSessionPayload(gameData);
    expect(payload.total_questions).toBe(10);
  });

  it("2. 정답 7", () => {
    const payload = buildGameSessionPayload(gameData);
    expect(payload.correct_count).toBe(7);
  });

  it("3. 오답 3", () => {
    const payload = buildGameSessionPayload(gameData);
    expect(payload.wrong_count).toBe(3);
  });

  it("4. 정확도 70", () => {
    const payload = buildGameSessionPayload(gameData);
    expect(payload.accuracy_percent).toBe(70);
  });

  it("5. 점수 700", () => {
    const payload = buildGameSessionPayload(gameData);
    expect(payload.raw_score).toBe(700);
  });

  it("6. 완료 상태 저장", () => {
    const sessionPayload = buildGameSessionPayload(gameData);
    const learningPayload = buildLearningSessionPayload(gameData, true);
    expect(sessionPayload.completion_status).toBe("completed");
    expect(learningPayload.completion_status).toBe("completed");
  });

  it("7. game_type이 typing", () => {
    const sessionPayload = buildGameSessionPayload(gameData);
    const learningPayload = buildLearningSessionPayload(gameData, true);
    expect(sessionPayload.game_types).toEqual(["typing"]);
    expect(learningPayload.game_types).toEqual(["typing"]);
  });

  it("8. difficulty가 beginner", () => {
    const sessionPayload = buildGameSessionPayload(gameData);
    const learningPayload = buildLearningSessionPayload(gameData, true);
    expect(sessionPayload.difficulty).toBe("beginner");
    expect(learningPayload.difficulty).toBe("beginner");
  });

  it("9. client_learning_session_id 저장", () => {
    const sessionPayload = buildGameSessionPayload(gameData);
    const learningPayload = buildLearningSessionPayload(gameData, true);
    expect(sessionPayload.client_learning_session_id).toBe(
      gameData.clientLearningSessionId
    );
    expect(learningPayload.client_learning_session_id).toBe(
      gameData.clientLearningSessionId
    );
  });

  it("10. client_session_id 저장", () => {
    const sessionPayload = buildGameSessionPayload(gameData);
    expect(sessionPayload.client_session_id).toBe(gameData.clientSessionId);
  });
});

// ── B. 답변 기록 ──────────────────────────────────────────
describe("답변 기록", () => {
  const gameData = makeBeginnerGameResult();
  const payloads = buildGameAnswerPayloads("session_test_id", gameData);

  it("11. GameAnswer 총 10개", () => {
    expect(payloads).toHaveLength(10);
  });

  it("12. 정답 기록 7개", () => {
    const correct = payloads.filter((p) => p.is_correct === true);
    expect(correct).toHaveLength(7);
  });

  it("13. 오답 기록 3개", () => {
    const wrong = payloads.filter((p) => p.is_correct === false);
    expect(wrong).toHaveLength(3);
  });

  it("14. 문제 순서 1~10 유지", () => {
    const indices = payloads.map((p) => p.question_index);
    expect(indices).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it("15. prompt 저장", () => {
    expect(payloads[0].prompt).toBe("안녕하세요.");
    expect(payloads[4].prompt).toBe("맛있게 드세요.");
  });

  it("16. user_answer 저장", () => {
    expect(payloads[0].user_answer).toBe("틀린답1");
    expect(payloads[1].user_answer).toBe("감사합니다.");
  });

  it("17. correct_answer 저장", () => {
    expect(payloads[0].correct_answer).toBe("안녕하세요.");
    expect(payloads[4].correct_answer).toBe("맛있게 드세요.");
  });

  it("18. is_correct 저장", () => {
    expect(payloads[0].is_correct).toBe(false);
    expect(payloads[1].is_correct).toBe(true);
  });

  it("19. points_earned 저장", () => {
    expect(payloads[0].points_earned).toBe(0);
    expect(payloads[1].points_earned).toBe(100);
  });

  it("20. 오답 유형 저장", () => {
    expect(payloads[0].error_type).toBe("typo");
    expect(payloads[4].error_type).toBe("typo");
    expect(payloads[9].error_type).toBe("timeout");
    expect(payloads[1].error_type).toBe("none");
  });

  it("21. 설명 저장", () => {
    expect(payloads[0].explanation).toBeTruthy();
    expect(payloads[1].explanation).toBe("정답입니다.");
    expect(payloads[9].explanation).toContain("시간");
  });
});

// ── C. 결과 저장 흐름 ──────────────────────────────────────
describe("결과 저장 흐름", () => {
  const gameData = makeBeginnerGameResult();

  it("22. saveGameResult가 백엔드 함수 호출", async () => {
    invokeMock.mockResolvedValue({
      data: { ok: true, gameSessionId: "gs_1", learningSessionId: "ls_1", rankingEligible: true },
    });
    await saveGameResult(gameData);
    expect(invokeMock).toHaveBeenCalledWith("saveGameResult", gameData);
  });

  it("23. 성공 시 ok=true, rankingEligible=true 반환", async () => {
    invokeMock.mockResolvedValue({
      data: { ok: true, gameSessionId: "gs_1", learningSessionId: "ls_1", rankingEligible: true },
    });
    const result = await saveGameResult(gameData);
    expect(result.ok).toBe(true);
    expect(result.rankingEligible).toBe(true);
    expect(result.gameSessionId).toBe("gs_1");
    expect(result.learningSessionId).toBe("ls_1");
  });

  it("24. 백엔드 에러 시 ok=false 반환", async () => {
    invokeMock.mockResolvedValue({ data: { ok: false, error: "internal_error" } });
    const result = await saveGameResult(gameData);
    expect(result.ok).toBe(false);
    expect(result.error).toBe("internal_error");
  });

  it("25. 클라이언트 검증 실패 시 백엔드 호출 없이 ok=false", async () => {
    const result = await saveGameResult({ ...gameData, clientSessionId: "" });
    expect(result.ok).toBe(false);
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("26. 네트워크 예외 시 ok=false 반환", async () => {
    invokeMock.mockRejectedValue(new Error("network"));
    const result = await saveGameResult(gameData);
    expect(result.ok).toBe(false);
  });
});

// ── D. ranking_eligible 서버 판정 ──────────────────────────
describe("ranking_eligible 서버 판정", () => {
  it("27. 정상 완료 시 ranking_eligible=true", () => {
    expect(
      determineRankingEligible({
        userRole: "user",
        completionStatus: "completed",
        totalQuestions: 10,
        correctCount: 7,
        wrongCount: 3,
        answeredCount: 10,
      })
    ).toBe(true);
  });

  it("28. 관리자 테스트 기록은 ranking_eligible=false", () => {
    expect(
      determineRankingEligible({
        userRole: "admin",
        completionStatus: "completed",
        totalQuestions: 10,
        correctCount: 7,
        wrongCount: 3,
        answeredCount: 10,
      })
    ).toBe(false);
  });

  it("29. 미완료(quit) 시 ranking_eligible=false", () => {
    expect(
      determineRankingEligible({
        userRole: "user",
        completionStatus: "quit",
        totalQuestions: 10,
        correctCount: 5,
        wrongCount: 3,
        answeredCount: 8,
      })
    ).toBe(false);
  });

  it("30. 미완료(timeout) 시 ranking_eligible=false", () => {
    expect(
      determineRankingEligible({
        userRole: "user",
        completionStatus: "timeout",
        totalQuestions: 10,
        correctCount: 5,
        wrongCount: 3,
        answeredCount: 8,
      })
    ).toBe(false);
  });

  it("31. 정답+오답 ≠ 전체 문제 시 ranking_eligible=false", () => {
    expect(
      determineRankingEligible({
        userRole: "user",
        completionStatus: "completed",
        totalQuestions: 10,
        correctCount: 7,
        wrongCount: 2,
        answeredCount: 10,
      })
    ).toBe(false);
  });

  it("32. 답변 수 ≠ 전체 문제 시 ranking_eligible=false", () => {
    expect(
      determineRankingEligible({
        userRole: "user",
        completionStatus: "completed",
        totalQuestions: 10,
        correctCount: 7,
        wrongCount: 3,
        answeredCount: 9,
      })
    ).toBe(false);
  });

  it("33. 문제 0개 시 ranking_eligible=false", () => {
    expect(
      determineRankingEligible({
        userRole: "user",
        completionStatus: "completed",
        totalQuestions: 0,
        correctCount: 0,
        wrongCount: 0,
        answeredCount: 0,
      })
    ).toBe(false);
  });

  it("34. buildLearningSessionPayload에 rankingEligible=true 전달 시 필드 true", () => {
    const payload = buildLearningSessionPayload(makeBeginnerGameResult(), true);
    expect(payload.ranking_eligible).toBe(true);
  });

  it("35. buildLearningSessionPayload에 rankingEligible=false 전달 시 필드 false", () => {
    const payload = buildLearningSessionPayload(makeBeginnerGameResult(), false);
    expect(payload.ranking_eligible).toBe(false);
  });

  it("36. ranking_points는 rankingEligible과 무관하게 동일", () => {
    const payloadTrue = buildLearningSessionPayload(makeBeginnerGameResult(), true);
    const payloadFalse = buildLearningSessionPayload(makeBeginnerGameResult(), false);
    expect(payloadTrue.ranking_points).toBe(payloadFalse.ranking_points);
  });
});