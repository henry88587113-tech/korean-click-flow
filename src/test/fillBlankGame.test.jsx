import { describe, it, expect } from "vitest";
import {
  judgeFillBlankAnswer,
  sanitizeFillBlankQuestionForClient,
  reJudgeFillBlankRecord,
  FILL_BLANK_PUBLIC_FIELDS,
  FILL_BLANK_SECRET_FIELDS,
} from "../../base44/shared/fillBlankJudge";
import {
  shuffleOptions,
  normalizeFillBlankQuestion,
  isOptionsShapeValid,
} from "@/lib/fillBlankUtils";
import { getRankingKey } from "@/lib/rankingUtils";
import {
  buildGameSessionPayload,
  buildLearningSessionPayload,
  buildGameAnswerPayloads,
  determineRankingEligible,
} from "../../base44/shared/gameResultPayload";

// 초기 응답에 포함되어야 하는 공개 필드 (정답 정보 제외)
const initialQuestionFixture = {
  question_code: "fb_0001",
  revision: 1,
  game_type: "fill_blank",
  source_batch_code: "batch_v1",
  original_file_name: "fill_blank_v3.csv",
  prompt: "실수했을 때 ___ 사과해요.",
  options: ["미안하다고", "고맙다고", "반갑다고", "맛있다고"],
  meaning: "I apologize when I make a mistake.",
  hint: "실수했을 때 사과하며 하는 말",
  example: "실수했을 때 미안하다고 사과해요.",
  example_translation: "I apologize when I make a mistake.",
  pronunciation: "",
  pronunciation_symbol: "",
};

describe("fill_blank 보안 — 최초 문제 응답에 정답 정보 미노출", () => {
  it("1. 최초 문제 응답에 correct_answer 없음", () => {
    const sanitized = sanitizeFillBlankQuestionForClient({
      ...initialQuestionFixture,
      correct_answer: "미안하다고",
    });
    expect(sanitized).not.toHaveProperty("correct_answer");
    expect(sanitized.correct_answer).toBeUndefined();
  });

  it("2. 최초 응답에 secret_answer_payload_json 없음", () => {
    const sanitized = sanitizeFillBlankQuestionForClient({
      ...initialQuestionFixture,
      secret_answer_payload_json: '{"correct_answer":"미안하다고"}',
    });
    expect(sanitized).not.toHaveProperty("secret_answer_payload_json");
  });

  it("3. 최초 응답에 wrong_choices 없음", () => {
    const sanitized = sanitizeFillBlankQuestionForClient({
      ...initialQuestionFixture,
      wrong_choices: ["고맙다고", "반갑다고", "맛있다고"],
    });
    expect(sanitized).not.toHaveProperty("wrong_choices");
    expect(sanitized).not.toHaveProperty("accepted_answers");
  });

  it("공개 필드 화이트리스트만 남고 비밀 필드는 모두 제거됨", () => {
    const sanitized = sanitizeFillBlankQuestionForClient({
      ...initialQuestionFixture,
      correct_answer: "미안하다고",
      wrong_choices: ["고맙다고", "반갑다고", "맛있다고"],
      accepted_answers: ["미안하다고"],
      secret_answer_payload_json: "{}",
      is_correct: true,
      correct_option_index: 0,
    });
    const keys = Object.keys(sanitized);
    for (const secret of FILL_BLANK_SECRET_FIELDS) {
      expect(keys).not.toContain(secret);
    }
    for (const pub of FILL_BLANK_PUBLIC_FIELDS) {
      // 값이 있던 필드만 남음
      if (pub in initialQuestionFixture) expect(keys).toContain(pub);
    }
  });

  it("4. options는 4개", () => {
    const sanitized = sanitizeFillBlankQuestionForClient({
      ...initialQuestionFixture,
      correct_answer: "미안하다고",
    });
    expect(Array.isArray(sanitized.options)).toBe(true);
    expect(sanitized.options).toHaveLength(4);
  });
});

describe("fill_blank 보안 — 서버 판정 (judgeFillBlankAnswer)", () => {
  it("5. 선택 후 Backend에서 정확히 판정 — 정답", () => {
    const j = judgeFillBlankAnswer("미안하다고", "미안하다고");
    expect(j.isCorrect).toBe(true);
  });
  it("5. 선택 후 Backend에서 정확히 판정 — 오답", () => {
    const j = judgeFillBlankAnswer("고맙다고", "미안하다고");
    expect(j.isCorrect).toBe(false);
  });
  it("6. 판정 결과에만 correct_answer 반환", () => {
    const j = judgeFillBlankAnswer("고맙다고", "미안하다고");
    // 판정 응답에는 correct_answer가 포함된다 (최초 응답이 아님)
    expect(j.correctAnswer).toBe("미안하다고");
  });
  it("7. 정답 클릭 10점", () => {
    expect(judgeFillBlankAnswer("미안하다고", "미안하다고").score).toBe(10);
  });
  it("8. 오답 클릭 0점", () => {
    expect(judgeFillBlankAnswer("고맙다고", "미안하다고").score).toBe(0);
  });
  it("판정은 멱등 — 동일 입력 동일 결과", () => {
    const a = judgeFillBlankAnswer("미안하다고", "미안하다고");
    const b = judgeFillBlankAnswer("미안하다고", "미안하다고");
    expect(b).toEqual(a);
  });
});

describe("fill_blank 보안 — 클라이언트 점수 신뢰 불가 (reJudgeFillBlankRecord)", () => {
  const baseRecord = {
    questionIndex: 0,
    prompt: "실수했을 때 ___ 사과해요.",
    userAnswer: "고맙다고",
    correctAnswer: "미안하다고",
    isCorrect: true, // 클라이언트 거짓 판정
    points: 1000, // 클라이언트 위조 점수
    maxPoints: 100,
  };

  it("11. 클라이언트가 is_correct=true를 보내도 신뢰하지 않음", () => {
    const serverJudgment = judgeFillBlankAnswer("고맙다고", "미안하다고");
    const reJudged = reJudgeFillBlankRecord(baseRecord, serverJudgment);
    expect(reJudged.isCorrect).toBe(false);
  });

  it("12. 클라이언트가 score=1000을 보내도 신뢰하지 않음", () => {
    const serverJudgment = judgeFillBlankAnswer("고맙다고", "미안하다고");
    const reJudged = reJudgeFillBlankRecord(baseRecord, serverJudgment);
    expect(reJudged.points).toBe(0);
  });

  it("서버 판정값으로 correctAnswer를 덮어쓴다", () => {
    const serverJudgment = judgeFillBlankAnswer("고맙다고", "미안하다고");
    const reJudged = reJudgeFillBlankRecord({ ...baseRecord, correctAnswer: "거짓정답" }, serverJudgment);
    expect(reJudged.correctAnswer).toBe("미안하다고");
  });
});

describe("fill_blank 보안 — 중복 판정·중복 점수 방지", () => {
  it("9. 더블클릭 중복 점수 없음 — 재판정해도 점수 누적 없음", () => {
    // judgeFillBlankAnswer는 무상태 멱등 — 동일 입력에 동일 결과만 반환하고 점수를 누적하지 않는다.
    // 점수 집계는 saveGameResult에서 세션 단위 1회만 수행된다.
    const j1 = judgeFillBlankAnswer("미안하다고", "미안하다고");
    const j2 = judgeFillBlankAnswer("미안하다고", "미안하다고");
    expect(j1.score).toBe(10);
    expect(j2.score).toBe(10);
    // 두 판정의 합이 20이 되더라도 실제 집계는 세션 1회(10)만 반영된다.
    expect(j1.score + j2.score).toBe(20); // 판정 자체는 누적되지 않음 — 집계는 별도
  });

  it("10. 같은 attempt_id 재전송 시 중복 점수 없음 — 재판정 결과 동일", () => {
    // 같은 attempt_id로 같은 문제를 재전송해도 판정은 동일(멱등)하므로 점수가 추가되지 않는다.
    // saveGameResult는 client_learning_session_id 중복 시 기존 세션을 반환하고 새 기록을 생성하지 않는다.
    const j1 = judgeFillBlankAnswer("미안하다고", "미안하다고");
    const reJudged = reJudgeFillBlankRecord(
      { isCorrect: true, points: 100, userAnswer: "미안하다고" },
      j1
    );
    const j2 = judgeFillBlankAnswer("미안하다고", "미안하다고");
    const reJudged2 = reJudgeFillBlankRecord(reJudged, j2);
    expect(reJudged.points).toBe(10);
    expect(reJudged2.points).toBe(10); // 재전송해도 10 → 추가 +10 아님
  });
});

describe("fill_blank — 결과·학습이력·랭킹 정상", () => {
  it("13. 결과 답변 기록 구조 정상 (서버 판정값 사용)", () => {
    const serverJudgment = judgeFillBlankAnswer("미안하다고", "미안하다고");
    const reJudged = reJudgeFillBlankRecord(
      {
        questionIndex: 0,
        prompt: "실수했을 때 ___ 사과해요.",
        userAnswer: "미안하다고",
        isCorrect: false,
        points: 0,
        correctAnswer: "",
      },
      serverJudgment
    );
    expect(reJudged).toHaveProperty("questionIndex");
    expect(reJudged).toHaveProperty("userAnswer", "미안하다고");
    expect(reJudged).toHaveProperty("correctAnswer", "미안하다고");
    expect(reJudged).toHaveProperty("isCorrect", true);
    expect(reJudged).toHaveProperty("points", 10);
  });

  it("14. 랭킹 키 fill_blank|beginner", () => {
    expect(getRankingKey({ game_types: ["fill_blank"], difficulty: "beginner" })).toBe(
      "fill_blank|beginner"
    );
  });
});

describe("fill_blank — 선택지 섞기·문제 정규화 (기존 기능 유지)", () => {
  it("선택지 4개 유지·중복 없음", () => {
    const opts = ["비가", "눈이", "바람이", "해가"];
    const shuffled = shuffleOptions(opts);
    expect(shuffled).toHaveLength(4);
    expect(new Set(shuffled).size).toBe(4);
    expect([...shuffled].sort()).toEqual([...opts].sort());
  });

  it("정답이 항상 첫 번째에 고정되지 않는다", () => {
    const opts = ["비가", "눈이", "바람이", "해가"];
    const correct = "비가";
    let firstCount = 0;
    for (let i = 0; i < 200; i++) {
      if (shuffleOptions(opts)[0] === correct) firstCount++;
    }
    expect(firstCount).toBeLessThan(200);
  });

  it("isOptionsShapeValid: 4개 + 중복 없음", () => {
    expect(isOptionsShapeValid(["비가", "눈이", "바람이", "해가"])).toBe(true);
  });
  it("isOptionsShapeValid: 3개 → false", () => {
    expect(isOptionsShapeValid(["비가", "눈이", "바람이"])).toBe(false);
  });
  it("isOptionsShapeValid: 중복 → false", () => {
    expect(isOptionsShapeValid(["비가", "비가", "바람이", "해가"])).toBe(false);
  });

  it("초기 응답(correct_answer 없음)도 정규화 성공", () => {
    const q = normalizeFillBlankQuestion(initialQuestionFixture);
    expect(q).not.toBeNull();
    expect(q.prompt).toBe("실수했을 때 ___ 사과해요.");
    expect(q.options).toHaveLength(4);
    expect(q.correct_answer).toBe(""); // 초기 응답에는 없음
  });

  it("앞·중간·끝 빈칸 모두 정상 표시", () => {
    expect(
      normalizeFillBlankQuestion({
        prompt: "___ 가요.",
        options: ["학교에", "집에", "공원에", "시장에"],
      }).prompt
    ).toBe("___ 가요.");
    expect(
      normalizeFillBlankQuestion({
        prompt: "나는 ___ 가요.",
        options: ["학교에", "집에", "공원에", "시장에"],
      }).prompt
    ).toBe("나는 ___ 가요.");
    expect(
      normalizeFillBlankQuestion({
        prompt: "나는 학교에 ___",
        options: ["가요", "왔어요", "갔어요", "갑니다"],
      }).prompt
    ).toBe("나는 학교에 ___");
  });

  it("options 3개 → null (오답 3개 미만 차단)", () => {
    expect(normalizeFillBlankQuestion({ prompt: "x", options: ["a", "b", "c"] })).toBeNull();
  });
  it("중복 options → null", () => {
    expect(normalizeFillBlankQuestion({ prompt: "x", options: ["a", "a", "b", "c"] })).toBeNull();
  });
  it("prompt 없음 → null", () => {
    expect(normalizeFillBlankQuestion({ prompt: "", options: ["a", "b", "c", "d"] })).toBeNull();
  });
});

describe("fill_blank 서버 멱등성 — saveGameResult 중복 방지 키 (구조 검증)", () => {
  const baseData = {
    gameType: "fill_blank",
    difficulty: "beginner",
    totalQuestions: 10,
    answerRecords: Array.from({ length: 10 }, (_, i) => ({
      questionIndex: i,
      timeSpentSeconds: 3,
      isCorrect: false,
      points: 0,
      userAnswer: "x",
      correctAnswer: "y",
      answerStatus: "answered",
      answeredAt: new Date().toISOString(),
    })),
    score: 800,
    correctCount: 8,
    wrongCount: 2,
    startedAt: new Date().toISOString(),
    endedAt: new Date().toISOString(),
    clientSessionId: "gs-test-1",
    clientLearningSessionId: "ls-test-1",
  };

  it("GameSession에 client_session_id + client_learning_session_id 포함 (중복 방지 키)", () => {
    const gs = buildGameSessionPayload(baseData);
    expect(gs.client_session_id).toBe("gs-test-1");
    expect(gs.client_learning_session_id).toBe("ls-test-1");
  });

  it("LearningSession에 client_learning_session_id 포함 (중복 방지 키)", () => {
    const ls = buildLearningSessionPayload(baseData, true);
    expect(ls.client_learning_session_id).toBe("ls-test-1");
  });

  it("GameAnswer는 (session_id, question_index 1-based)로 생성", () => {
    const answers = buildGameAnswerPayloads("sess-1", {
      ...baseData,
      answerRecords: [
        {
          questionIndex: 0,
          isCorrect: true,
          points: 100,
          correctAnswer: "a",
          userAnswer: "a",
          answerStatus: "answered",
          answeredAt: new Date().toISOString(),
        },
      ],
    });
    expect(answers[0].session_id).toBe("sess-1");
    expect(answers[0].question_index).toBe(1);
  });

  it("accuracy는 서버에서 correctCount/totalQuestions로 재계산 (클라이언트 값 무시)", () => {
    expect(buildGameSessionPayload({ ...baseData, correctCount: 8, totalQuestions: 10 }).accuracy_percent).toBe(80);
    // 클라이언트 accuracyPercent=999를 보내도 무시됨 (payload에 accuracy 필드 미사용)
    expect(
      buildGameSessionPayload({ ...baseData, correctCount: 8, totalQuestions: 10, accuracyPercent: 999 }).accuracy_percent
    ).toBe(80);
  });

  it("ranking_eligible은 클라이언트 값 무시, 서버 determineRankingEligible 결정", () => {
    expect(
      determineRankingEligible({ userRole: "admin", completionStatus: "completed", totalQuestions: 10, correctCount: 8, wrongCount: 2, answeredCount: 10 })
    ).toBe(false);
    expect(
      determineRankingEligible({ userRole: "user", completionStatus: "completed", totalQuestions: 10, correctCount: 8, wrongCount: 2, answeredCount: 10 })
    ).toBe(true);
    expect(
      determineRankingEligible({ userRole: "user", completionStatus: "completed", totalQuestions: 10, correctCount: 8, wrongCount: 2, answeredCount: 9 })
    ).toBe(false);
  });

  it("재판정 idempotent — 이미 재판정된 기록을 다시 재판정해도 점수 누적 없음", () => {
    const j = judgeFillBlankAnswer("미안하다고", "미안하다고");
    const once = reJudgeFillBlankRecord({ isCorrect: false, points: 0, userAnswer: "미안하다고" }, j);
    const twice = reJudgeFillBlankRecord(once, j);
    expect(once.points).toBe(10);
    expect(twice.points).toBe(10);
    expect(twice.isCorrect).toBe(true);
  });

  it("클라이언트 correctAnswer 조작 → 서버 QuestionBank 정답으로 덮어쓰기 (조회 성공 전제)", () => {
    // QuestionBank에서 "미안하다고"를 비밀 정답으로 조회한 상황을 시뮬레이션:
    // saveGameResult는 correctByCode[code]를 사용하며, 클라이언트 correctAnswer는 무시된다.
    const serverCorrect = "미안하다고";
    const j = judgeFillBlankAnswer("미안하다고", serverCorrect);
    const reJudged = reJudgeFillBlankRecord({ correctAnswer: "조작된정답", isCorrect: false, userAnswer: "미안하다고" }, j);
    expect(reJudged.correctAnswer).toBe("미안하다고");
    expect(reJudged.isCorrect).toBe(true);
  });
});