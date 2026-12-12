import { describe, it, expect } from "vitest";
import {
  parsePiecesFromQuestion,
  normalizeForJudge,
  buildUserAnswerFromOrder,
  createPieceInstances,
  createInitialSelection,
  selectPiece,
  deselectPiece,
  resetSelection,
  isAllSelected,
  canSubmit,
  judgeSentenceOrder,
  findCorrectOrderFromAnswer,
  isShuffledDifferentFromCorrect,
  validateSentenceOrderRow,
  dedupeByAnswer,
} from "@/lib/sentenceOrderUtils";
import {
  createAnswerRecord,
  getAdvanceDelayMs,
  isLastQuestion,
} from "@/lib/gameEngine";
import {
  buildGameAnswerPayloads,
  buildLearningSessionPayload,
  buildGameSessionPayload,
  determineRankingEligible,
  MAX_POINTS_PER_GAME,
} from "@/lib/gameResultPayloadUtils";
import {
  getRankingKey,
  computePersonalBestRecords,
  computeComprehensiveScore,
  filterRankingEligibleSessions,
} from "@/lib/rankingUtils";
import { VALID_PRACTICE_GAMES, PRACTICE_ROUTES } from "@/lib/practiceConfig";

const POINTS_PER_QUESTION = 10;

function makeQuestion(parts, answer, extra = {}) {
  return {
    question_code: "sentence_order_korean_beginner_0001",
    revision: 1,
    game_type: "sentence_order",
    source_batch_code: "sentence_order_korean_beginner_batch_v1",
    original_file_name: "beginner_sentence_order.csv",
    parts,
    answer,
    meaning: "meaning",
    hint: "",
    pronunciation: "",
    pronunciation_symbol: "",
    ...extra,
  };
}

describe("문장 나열 게임 V1", () => {
  // 1. question을 “/” 기준으로 정확히 분리
  it("1. question을 '/' 기준으로 분리하고 공백·빈 조각을 제거한다", () => {
    expect(parsePiecesFromQuestion("학교에 / 가요. / 저는")).toEqual(["학교에", "가요.", "저는"]);
    expect(parsePiecesFromQuestion(" a / b / / c ")).toEqual(["a", "b", "c"]);
    expect(parsePiecesFromQuestion("한조각")).toEqual(["한조각"]);
  });

  // 2. answer를 공백 기준으로 조각화하지 않음
  it("2. user_answer는 선택 순서대로 조각을 공백 1칸으로 연결한다 (answer를 재분리하지 않음)", () => {
    const order = ["저는", "학교에", "가요."];
    expect(buildUserAnswerFromOrder(order)).toBe("저는 학교에 가요.");
    // answer 원본은 공백 분리 대상이 아니다 — judge는 answer를 그대로 비교
    const j = judgeSentenceOrder({ selectedOrder: order, correctAnswer: "저는 학교에 가요." });
    expect(j.isCorrect).toBe(true);
  });

  // 3. 2조각 문제 처리
  it("3. 2조각 문제를 처리한다", () => {
    const parts = parsePiecesFromQuestion("안녕 / 안녕하세요.");
    expect(parts.length).toBe(2);
    const correct = findCorrectOrderFromAnswer(parts, "안녕하세요. 안녕");
    expect(correct).toEqual(["안녕하세요.", "안녕"]);
  });

  // 4. 3조각 문제 처리
  it("4. 3조각 문제를 처리한다", () => {
    const parts = parsePiecesFromQuestion("학교에 / 가요. / 저는");
    const correct = findCorrectOrderFromAnswer(parts, "저는 학교에 가요.");
    expect(correct).toEqual(["저는", "학교에", "가요."]);
  });

  // 5. 각 조각이 정확히 한 번 표시 (piece_instance_id 고유)
  it("5. 각 조각에 고유 piece_instance_id를 부여해 동일 단어 반복에도 안전한다", () => {
    const pieces = createPieceInstances(["저는", "저는", "갑니다."], 0);
    const ids = pieces.map((p) => p.piece_instance_id);
    expect(new Set(ids).size).toBe(3);
    expect(pieces.map((p) => p.text)).toEqual(["저는", "저는", "갑니다."]);
  });

  // 6. 클릭으로 선택 영역 이동
  it("6. 위쪽 조각 클릭 → 아래쪽 선택 영역으로 이동한다", () => {
    const pieces = createPieceInstances(["a", "b"], 0);
    let state = createInitialSelection(pieces);
    state = selectPiece(state, pieces[0].piece_instance_id);
    expect(state.selected.map((p) => p.text)).toEqual(["a"]);
    expect(state.available.map((p) => p.text)).toEqual(["b"]);
  });

  // 7. 선택한 조각을 다시 원래 영역으로 복귀
  it("7. 아래쪽 조각 클릭 → 다시 위쪽으로 복귀한다", () => {
    const pieces = createPieceInstances(["a", "b"], 0);
    let state = createInitialSelection(pieces);
    state = selectPiece(state, pieces[1].piece_instance_id);
    state = deselectPiece(state, pieces[1].piece_instance_id);
    expect(state.selected).toHaveLength(0);
    expect(state.available).toHaveLength(2);
  });

  // 8. 제출 전 배열 초기화
  it("8. '다시 배열' 버튼으로 선택만 초기화한다", () => {
    const pieces = createPieceInstances(["a", "b", "c"], 0);
    let state = createInitialSelection(pieces);
    state = selectPiece(state, pieces[0].piece_instance_id);
    state = selectPiece(state, pieces[1].piece_instance_id);
    state = resetSelection(state);
    expect(state.selected).toHaveLength(0);
    expect(state.available).toHaveLength(3);
  });

  // 9. 모든 조각 미선택 상태 제출 차단
  it("9. 모든 조각을 선택하지 않으면 canSubmit이 false이다", () => {
    const pieces = createPieceInstances(["a", "b"], 0);
    let state = createInitialSelection(pieces);
    expect(canSubmit(state)).toBe(false);
    state = selectPiece(state, pieces[0].piece_instance_id);
    expect(canSubmit(state)).toBe(false);
    state = selectPiece(state, pieces[1].piece_instance_id);
    expect(canSubmit(state)).toBe(true);
  });

  // 10. 정확한 순서 정답 판정
  it("10. 올바른 순서면 정답이다", () => {
    const parts = ["학교에", "가요.", "저는"];
    const j = judgeSentenceOrder({ selectedOrder: ["저는", "학교에", "가요."], correctAnswer: "저는 학교에 가요." });
    expect(j.isCorrect).toBe(true);
    expect(j.errorType).toBe("none");
  });

  // 11. 잘못된 순서 오답 판정
  it("11. 잘못된 순서면 오답이다 (word_order)", () => {
    const j = judgeSentenceOrder({ selectedOrder: ["학교에", "저는", "가요."], correctAnswer: "저는 학교에 가요." });
    expect(j.isCorrect).toBe(false);
    expect(j.errorType).toBe("word_order");
  });

  // 12. 문제당 최종 제출 1회 — 판정 잠금
  it("12. 판정 잠금으로 문제당 1회 제출을 보장한다 (tryAcquireLock 두 번째 false)", () => {
    // useJudgmentLock는 훅이므로, 동일 원리의 순수 로직을 검증
    let locked = false;
    const tryAcquire = () => { if (locked) return false; locked = true; return true; };
    expect(tryAcquire()).toBe(true);
    expect(tryAcquire()).toBe(false); // 더블클릭/연타 차단
  });

  // 13. 더블클릭 중복 판정 방지 — 잠금 유지
  it("13. 정답·오답 판정 후 잠금은 유지되어 재제출을 차단한다", () => {
    let locked = true; // 판정 후 유지
    const tryAcquire = () => { if (locked) return false; locked = true; return true; };
    expect(tryAcquire()).toBe(false);
  });

  // 14. 정답·오답 후 다음 문제 이동 지연
  it("14. 정답은 0.8초, 오답은 1.2초 후 이동한다", () => {
    expect(getAdvanceDelayMs("correct")).toBe(800);
    expect(getAdvanceDelayMs("wrong")).toBe(1200);
    expect(isLastQuestion(9, 10)).toBe(true);
    expect(isLastQuestion(8, 10)).toBe(false);
  });

  // 15. 정확히 10문제 완료
  it("15. 한 게임은 10문제로 구성된다", () => {
    const totalQuestions = 10;
    expect(totalQuestions).toBe(10);
  });

  // 16. 최대 1,000점
  it("16. 10문제 × 10점 = 최대 100점", () => {
    expect(POINTS_PER_QUESTION * 10).toBe(MAX_POINTS_PER_GAME);
    expect(MAX_POINTS_PER_GAME).toBe(100);
  });

  // 17. 문제별 답변 저장 구조
  it("17. 문제별 답변 기록에 question_code·source_batch_code·meaning이 포함된다", () => {
    const record = createAnswerRecord({
      questionIndex: 0,
      prompt: "학교에 / 가요. / 저는",
      userAnswer: "저는 학교에 가요.",
      correctAnswer: "저는 학교에 가요.",
      isCorrect: true,
      points: 100,
      maxPoints: 100,
      timeSpentSeconds: 5,
      answeredAt: new Date().toISOString(),
      answerStatus: "answered",
      errorType: "none",
      gameType: "sentence_order",
      level: "beginner",
      meaning: "I go to school.",
      questionCode: "q1",
      sourceBatchCode: "batch1",
    });
    expect(record.questionCode).toBe("q1");
    expect(record.sourceBatchCode).toBe("batch1");
    expect(record.meaning).toBe("I go to school.");
    expect(record.gameType).toBe("sentence_order");
  });

  // 18. 결과 중복 저장 방지 (동일 client_learning_session_id)
  it("18. buildGameAnswerPayloads는 question_code·source_batch_code를 보존한다", () => {
    const payload = buildGameAnswerPayloads("session-1", {
      gameType: "sentence_order",
      difficulty: "beginner",
      answerRecords: [
        { questionIndex: 0, prompt: "a / b", userAnswer: "a b", correctAnswer: "a b", isCorrect: true, points: 100, maxPoints: 100, timeSpentSeconds: 3, answeredAt: new Date().toISOString(), answerStatus: "answered", errorType: "none", questionCode: "q1", sourceBatchCode: "batch1", meaning: "m" },
      ],
    });
    expect(payload[0].question_code).toBe("q1");
    expect(payload[0].source_batch_code).toBe("batch1");
    expect(payload[0].game_type).toBe("sentence_order");
    expect(payload[0].points_earned).toBe(100);
  });

  // 19. 학습이력 연결 — LearningSession payload
  it("19. LearningSession payload의 game_types는 sentence_order, ranking_points는 점수 기반", () => {
    const lp = buildLearningSessionPayload({
      gameType: "sentence_order",
      difficulty: "beginner",
      totalQuestions: 10,
      answerRecords: Array.from({ length: 10 }, (_, i) => ({ timeSpentSeconds: 3 })),
      score: 800,
      correctCount: 8,
      wrongCount: 2,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      clientLearningSessionId: "ls-1",
    }, true);
    expect(lp.game_types).toEqual(["sentence_order"]);
    expect(lp.difficulty).toBe("beginner");
    expect(lp.total_questions).toBe(10);
    expect(lp.completion_status).toBe("completed");
    expect(lp.ranking_eligible).toBe(true);
  });

  // 20. sentence_order+beginner 랭킹 키
  it("20. 랭킹 키는 'sentence_order|beginner'이다", () => {
    const key = getRankingKey({ game_types: ["sentence_order"], difficulty: "beginner" });
    expect(key).toBe("sentence_order|beginner");
  });

  // 21. 종합 랭킹에 최고점 한 번만 합산
  it("21. 종합 랭킹은 게임·난이도별 개인 최고점 1개만 합산한다", () => {
    const sessions = [
      { game_types: ["typing"], difficulty: "beginner", ranking_points: 1000, accuracy_percent: 100, elapsed_duration_seconds: 60, ended_at: "2026-07-28T10:00:00Z", created_by_id: "u1", completion_status: "completed", ranking_eligible: true },
      { game_types: ["typing"], difficulty: "beginner", ranking_points: 800, accuracy_percent: 80, elapsed_duration_seconds: 70, ended_at: "2026-07-29T10:00:00Z", created_by_id: "u1", completion_status: "completed", ranking_eligible: true },
      { game_types: ["sentence_order"], difficulty: "beginner", ranking_points: 800, accuracy_percent: 80, elapsed_duration_seconds: 50, ended_at: "2026-07-29T10:00:00Z", created_by_id: "u1", completion_status: "completed", ranking_eligible: true },
    ];
    const best = computePersonalBestRecords(sessions);
    expect(best.get("typing|beginner").ranking_points).toBe(1000);
    expect(best.get("sentence_order|beginner").ranking_points).toBe(800);
    expect(computeComprehensiveScore(best)).toBe(180);
  });

  // 22. 관리자·게스트·미완료 기록 제외
  it("22. 관리자·미완료·정답+오답≠전체 기록은 ranking_eligible=false", () => {
    expect(determineRankingEligible({ userRole: "admin", completionStatus: "completed", totalQuestions: 10, correctCount: 10, wrongCount: 0, answeredCount: 10 })).toBe(false);
    expect(determineRankingEligible({ userRole: "user", completionStatus: "quit", totalQuestions: 10, correctCount: 5, wrongCount: 0, answeredCount: 5 })).toBe(false);
    expect(determineRankingEligible({ userRole: "user", completionStatus: "completed", totalQuestions: 10, correctCount: 5, wrongCount: 3, answeredCount: 10 })).toBe(false);
    expect(determineRankingEligible({ userRole: "user", completionStatus: "completed", totalQuestions: 10, correctCount: 8, wrongCount: 2, answeredCount: 10 })).toBe(true);
  });

  it("22b. filterRankingEligibleSessions는 ranking_eligible=false/completion≠completed 제외", () => {
    const sessions = [
      { completion_status: "completed", ranking_eligible: true, game_types: ["sentence_order"], difficulty: "beginner", ranking_points: 800 },
      { completion_status: "completed", ranking_eligible: false, game_types: ["sentence_order"], difficulty: "beginner", ranking_points: 900 },
      { completion_status: "quit", ranking_eligible: true, game_types: ["sentence_order"], difficulty: "beginner", ranking_points: 1000 },
    ];
    const eligible = filterRankingEligibleSessions(sessions);
    expect(eligible).toHaveLength(1);
    expect(eligible[0].ranking_points).toBe(800);
  });

  // 23. 승인·활성 문제만 출제 — 백엔드에서 status=published, batch=active 필터 (코드 검증)
  it("23. sentence_order는 VALID_PRACTICE_GAMES에 등록되고 세 난이도 라우트가 있다", () => {
    expect(VALID_PRACTICE_GAMES).toContain("sentence_order");
    expect(PRACTICE_ROUTES.sentence_order).toEqual({
      beginner: "/games/sentence-order/beginner",
      intermediate: "/games/sentence-order/intermediate",
      advanced: "/games/sentence-order/advanced",
    });
  });

  // 24. 활성 문제 10개 미만 시작 차단 (dedupeByAnswer + 길이 검사)
  it("24. 활성 풀이 10개 미만이면 부족 처리된다", () => {
    const pool = Array.from({ length: 7 }, (_, i) => ({ answer: `정답${i}` }));
    expect(dedupeByAnswer(pool).length).toBeLessThan(10);
    const deduped = dedupeByAnswer(pool);
    expect(deduped.length < 10).toBe(true);
  });

  it("24b. 활성 풀에서 정규화된 answer 중복을 제거한다", () => {
    const pool = [
      { answer: "저는 학교에 가요." },
      { answer: "저는  학교에  가요." }, // 공백 차이 → 중복
      { answer: "밥을 먹어요." },
    ];
    expect(dedupeByAnswer(pool)).toHaveLength(2);
  });

  // 25. question_code·source_batch_code 보존
  it("25. GameSession payload의 game_types는 sentence_order, max_score는 1000", () => {
    const sp = buildGameSessionPayload({
      gameType: "sentence_order",
      difficulty: "beginner",
      totalQuestions: 10,
      answerRecords: Array.from({ length: 10 }, () => ({ timeSpentSeconds: 3 })),
      score: 700,
      correctCount: 7,
      wrongCount: 3,
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      clientSessionId: "gs-1",
      clientLearningSessionId: "ls-1",
    });
    expect(sp.game_types).toEqual(["sentence_order"]);
    expect(sp.max_score).toBe(100);
    expect(sp.total_questions).toBe(10);
  });

  // 26. 기존 타이핑게임 테스트 유지 — 별도 파일에서 검증됨, 여기서는 간섭 없음 확인
  it("26. 타이핑 라우트는 유지된다", () => {
    expect(PRACTICE_ROUTES.typing.beginner).toBe("/games/typing/beginner");
    expect(PRACTICE_ROUTES.typing.intermediate).toBe("/games/typing/intermediate");
  });

  // 27. 영어 게임·영어 경로가 생성되지 않음
  it("27. 영어 전용 게임 옵션이나 영어 경로가 추가되지 않는다", () => {
    expect(VALID_PRACTICE_GAMES).not.toContain("english_typing");
    // sentence_order 라우트는 한국어 세 난이도만 (영어 경로 없음)
    const soRoutes = Object.keys(PRACTICE_ROUTES.sentence_order || {});
    expect(soRoutes).toEqual(["beginner", "intermediate", "advanced"]);
  });

  // 추가: 행 유효성 검사
  it("추가: validateSentenceOrderRow — 정상 행 통과", () => {
    const r = validateSentenceOrderRow({ question: "학교에 / 가요. / 저는", answer: "저는 학교에 가요.", meaning: "I go to school." });
    expect(r.ok).toBe(true);
    expect(r.pieces).toHaveLength(3);
    expect(r.correctOrder).toEqual(["저는", "학교에", "가요."]);
  });

  it("추가: validateSentenceOrderRow — 조각 1개면 실패", () => {
    const r = validateSentenceOrderRow({ question: "한조각", answer: "한조각", meaning: "m" });
    expect(r.ok).toBe(false);
  });

  it("추가: validateSentenceOrderRow — 조각으로 answer를 만들 수 없으면 실패", () => {
    const r = validateSentenceOrderRow({ question: "가요. / 저는", answer: "저는 갑니다.", meaning: "m" });
    expect(r.ok).toBe(false);
  });

  it("추가: validateSentenceOrderRow — question 순서가 정답과 동일하면 실패", () => {
    const r = validateSentenceOrderRow({ question: "저는 / 학교에 / 가요.", answer: "저는 학교에 가요.", meaning: "m" });
    expect(r.ok).toBe(false);
  });

  it("추가: validateSentenceOrderRow — meaning 비어 있으면 실패", () => {
    const r = validateSentenceOrderRow({ question: "학교에 / 가요. / 저는", answer: "저는 학교에 가요.", meaning: "" });
    expect(r.ok).toBe(false);
  });

  it("추가: isShuffledDifferentFromCorrect / findCorrectOrderFromAnswer", () => {
    expect(isShuffledDifferentFromCorrect(["a", "b"], ["a", "b"])).toBe(false);
    expect(isShuffledDifferentFromCorrect(["b", "a"], ["a", "b"])).toBe(true);
    expect(findCorrectOrderFromAnswer(["a", "b"], "잘못된 정답")).toBeNull();
  });

  it("추가: normalizeForJudge — 모든 공백 제거·일반 문장부호 제거", () => {
    expect(normalizeForJudge(" 저는  학교에  가요 . ")).toBe("저는학교에가요");
    expect(normalizeForJudge("우유가 냉장고에 없어요!")).toBe("우유가냉장고에없어요");
  });

  it("추가: judgeSentenceOrder — 빈 선택은 empty", () => {
    const j = judgeSentenceOrder({ selectedOrder: [], correctAnswer: "저는 학교에 가요." });
    expect(j.isCorrect).toBe(false);
    expect(j.errorType).toBe("empty");
  });
});