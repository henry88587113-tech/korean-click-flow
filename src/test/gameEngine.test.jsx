import { describe, it, expect } from "vitest";
import { createAnswerRecord, getAdvanceDelayMs, isLastQuestion } from "@/lib/gameEngine";
import { COMMON_GAME_RULES } from "@/lib/gameRulesConfig";

// ── createAnswerRecord ──────────────────────────────────────
describe("createAnswerRecord", () => {
  it("정답 기록 생성 — 모든 필수 필드 포함", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "안녕하세요.",
      userAnswer: "안녕하세요.",
      correctAnswer: "안녕하세요.",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 5,
      answeredAt: "2026-07-29T10:00:00.000Z",
      answerStatus: "answered",
      errorType: "none",
      errorDetail: "정답입니다.",
      explanation: "정답입니다.",
    });

    expect(record.questionIndex).toBe(0);
    expect(record.prompt).toBe("안녕하세요.");
    expect(record.userAnswer).toBe("안녕하세요.");
    expect(record.correctAnswer).toBe("안녕하세요.");
    expect(record.isCorrect).toBe(true);
    expect(record.points).toBe(100);
    expect(record.maxPoints).toBe(100);
    expect(record.timeSpentSeconds).toBe(5);
    expect(record.answeredAt).toBe("2026-07-29T10:00:00.000Z");
    expect(record.answerStatus).toBe("answered");
    expect(record.errorType).toBe("none");
  });

  it("오답 기록 — 사용자 답과 정답 모두 저장", () => {
    const record = createAnswerRecord({
      questionIndex: 1,
      prompt: "감사합니다.",
      userAnswer: "감사합니당.",
      correctAnswer: "감사합니다.",
      isCorrect: false,
      points: 0,
      maxPoints: 100,
      timeSpentSeconds: 3,
      answeredAt: "2026-07-29T10:00:05.000Z",
      answerStatus: "answered",
      errorType: "typo",
      errorDetail: "글자가 다릅니다.",
    });

    expect(record.userAnswer).toBe("감사합니당.");
    expect(record.correctAnswer).toBe("감사합니다.");
    expect(record.isCorrect).toBe(false);
    expect(record.points).toBe(0);
  });

  it("선택 필드 — 값이 있을 때만 설정", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "test",
      userAnswer: "test",
      correctAnswer: "test",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 1,
      answeredAt: "2026-07-29T10:00:00.000Z",
      meaning: "인사",
      pronunciation: "안녕하세요",
      pronunciationSymbol: "annyeonghaseyo",
      questionCode: "q_001",
      sourceBatchCode: "batch_001",
      languageType: "korean",
      gameType: "typing",
      level: "beginner",
    });

    expect(record.meaning).toBe("인사");
    expect(record.pronunciation).toBe("안녕하세요");
    expect(record.pronunciationSymbol).toBe("annyeonghaseyo");
    expect(record.questionCode).toBe("q_001");
    expect(record.sourceBatchCode).toBe("batch_001");
    expect(record.languageType).toBe("korean");
    expect(record.gameType).toBe("typing");
    expect(record.level).toBe("beginner");
  });

  it("선택 필드 — 빈 값은 설정하지 않음 (빈 공간 없이 숨김)", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "test",
      userAnswer: "test",
      correctAnswer: "test",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 1,
      answeredAt: "2026-07-29T10:00:00.000Z",
      meaning: "",
      pronunciation: "",
      pronunciationSymbol: "",
      questionCode: "",
      sourceBatchCode: "",
    });

    expect(record).not.toHaveProperty("meaning");
    expect(record).not.toHaveProperty("pronunciation");
    expect(record).not.toHaveProperty("pronunciationSymbol");
    expect(record).not.toHaveProperty("questionCode");
    expect(record).not.toHaveProperty("sourceBatchCode");
  });

  it("타임아웃 기록 — answerStatus=timeout", () => {
    const record = createAnswerRecord({
      questionIndex: 2,
      prompt: "문제",
      userAnswer: "",
      correctAnswer: "정답",
      isCorrect: false,
      points: 0,
      maxPoints: 100,
      timeSpentSeconds: 30,
      answeredAt: "2026-07-29T10:00:30.000Z",
      answerStatus: "timeout",
      errorType: "timeout",
      errorDetail: "시간이 종료되었습니다.",
    });

    expect(record.answerStatus).toBe("timeout");
    expect(record.errorType).toBe("timeout");
    expect(record.isCorrect).toBe(false);
  });

  it("기본값 — 필수 필드 누락 시 안전한 기본값", () => {
    const record = createAnswerRecord({});

    expect(record.questionIndex).toBe(0);
    expect(record.prompt).toBe("");
    expect(record.userAnswer).toBe("");
    expect(record.correctAnswer).toBe("");
    expect(record.isCorrect).toBe(false);
    expect(record.points).toBe(0);
    expect(record.answerStatus).toBe("answered");
    expect(record.errorType).toBe("none");
  });
});

// ── getAdvanceDelayMs ──────────────────────────────────────
describe("getAdvanceDelayMs", () => {
  it("정답 시 800ms", () => {
    expect(getAdvanceDelayMs("correct")).toBe(COMMON_GAME_RULES.feedbackDelayMs);
    expect(getAdvanceDelayMs("correct")).toBe(800);
  });

  it("오답 시 1200ms", () => {
    expect(getAdvanceDelayMs("wrong")).toBe(COMMON_GAME_RULES.wrongFeedbackDelayMs);
    expect(getAdvanceDelayMs("wrong")).toBe(1200);
  });

  it("시간종료 시 null (수동 이동)", () => {
    expect(getAdvanceDelayMs("timeout")).toBeNull();
  });

  it("null/undefined 시 null (수동 이동)", () => {
    expect(getAdvanceDelayMs(null)).toBeNull();
    expect(getAdvanceDelayMs(undefined)).toBeNull();
  });
});

// ── isLastQuestion ─────────────────────────────────────────
describe("isLastQuestion", () => {
  it("마지막 문제이면 true", () => {
    expect(isLastQuestion(9, 10)).toBe(true);
    expect(isLastQuestion(0, 1)).toBe(true);
  });

  it("마지막 문제가 아니면 false", () => {
    expect(isLastQuestion(0, 10)).toBe(false);
    expect(isLastQuestion(8, 10)).toBe(false);
  });

  it("문제 수가 0이면 false", () => {
    expect(isLastQuestion(0, 0)).toBe(false);
  });
});

// ── 공통 기록 구조 — 게임 유형별 ───────────────────────────
describe("공통 기록 구조 — 게임 유형별", () => {
  it("타이핑 게임 기록", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "안녕하세요.",
      userAnswer: "안녕하세요.",
      correctAnswer: "안녕하세요.",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 5,
      answeredAt: "2026-07-29T10:00:00.000Z",
      languageType: "korean",
      gameType: "typing",
      level: "beginner",
      questionCode: "typing_korean_beginner_0001",
      sourceBatchCode: "batch_001",
    });

    expect(record.gameType).toBe("typing");
    expect(record.languageType).toBe("korean");
    expect(record.level).toBe("beginner");
  });

  it("빈칸 채우기 게임 기록", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "빈칸에 알맞은 단어를 채우세요.",
      userAnswer: "option_2",
      correctAnswer: "option_2",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 4,
      answeredAt: "2026-07-29T10:00:00.000Z",
      languageType: "korean",
      gameType: "fill_blank",
      level: "intermediate",
    });

    expect(record.gameType).toBe("fill_blank");
    expect(record.userAnswer).toBe("option_2");
  });

  it("문장 배열 게임 기록", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "단어를 올바른 순서로 배열하세요.",
      userAnswer: "3,1,2,4",
      correctAnswer: "1,2,3,4",
      isCorrect: false,
      points: 0,
      maxPoints: 100,
      timeSpentSeconds: 10,
      answeredAt: "2026-07-29T10:00:00.000Z",
      languageType: "korean",
      gameType: "sentence_order",
      level: "advanced",
    });

    expect(record.gameType).toBe("sentence_order");
    expect(record.isCorrect).toBe(false);
  });

  it("이미지 클릭 게임 기록", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "들려주는 단어에 맞는 이미지를 선택하세요.",
      userAnswer: "img_3",
      correctAnswer: "img_1",
      isCorrect: false,
      points: 0,
      maxPoints: 100,
      timeSpentSeconds: 3,
      answeredAt: "2026-07-29T10:00:00.000Z",
      languageType: "korean",
      gameType: "image_click",
      level: "beginner",
    });

    expect(record.gameType).toBe("image_click");
    expect(record.userAnswer).toBe("img_3");
  });

  it("듣기 게임 기록", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "음성을 듣고 올바른 답을 입력하세요.",
      userAnswer: "학교",
      correctAnswer: "학교",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 7,
      answeredAt: "2026-07-29T10:00:00.000Z",
      languageType: "korean",
      gameType: "listening",
      level: "intermediate",
    });

    expect(record.gameType).toBe("listening");
    expect(record.isCorrect).toBe(true);
  });

  it("한국어 게임 기록 — languageType은 항상 korean", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "안녕하세요.",
      userAnswer: "안녕하세요.",
      correctAnswer: "안녕하세요.",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 4,
      answeredAt: "2026-07-29T10:00:00.000Z",
      languageType: "korean",
      gameType: "typing",
      level: "beginner",
    });

    expect(record.languageType).toBe("korean");
    expect(record.prompt).toBe("안녕하세요.");
  });
});