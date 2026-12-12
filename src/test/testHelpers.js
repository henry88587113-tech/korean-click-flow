/**
 * 공통 테스트 헬퍼 — 가짜 데이터와 mock base44 팩토리.
 * 실제 Entity 호출이나 네트워크 요청을 하지 않습니다.
 */
import { vi } from "vitest";

// ── 게임 결과 데이터 (10문제, 7정답, 3오답, 700점) ──────────
const BEGINNER_SENTENCES = [
  "안녕하세요.", // 0 → 오답 (Q1)
  "감사합니다.", // 1 → 정답
  "반갑습니다.", // 2 → 정답
  "죄송합니다.", // 3 → 정답
  "맛있게 드세요.", // 4 → 오답 (Q5)
  "잘 가요.", // 5 → 정답
  "안녕히 가세요.", // 6 → 정답
  "또 오세요.", // 7 → 정답
  "환영합니다.", // 8 → 정답
  "들어오세요.", // 9 → 오답 (Q10, 시간초과)
];

const WRONG_INDICES = [0, 4, 9];

export function makeAnswerRecord(overrides = {}) {
  return {
    questionIndex: 0,
    prompt: "안녕하세요.",
    userAnswer: "안녕하세요.",
    correctAnswer: "안녕하세요.",
    isCorrect: true,
    points: 100,
    maxPoints: 100,
    timeSpentSeconds: 5,
    answeredAt: "2026-07-28T10:00:00.000Z",
    normalizedUserAnswer: "안녕하세요.",
    normalizedCorrectAnswer: "안녕하세요.",
    errorType: "none",
    errorDetail: "정답입니다.",
    explanation: "정답입니다.",
    answerStatus: "answered",
    ...overrides,
  };
}

export function makeBeginnerGameResult(overrides = {}) {
  const answerRecords = BEGINNER_SENTENCES.map((sentence, index) => {
    const isWrong = WRONG_INDICES.includes(index);
    const isTimeout = index === 9;
    if (isWrong) {
      return makeAnswerRecord({
        questionIndex: index,
        prompt: sentence,
        userAnswer: isTimeout ? "" : `틀린답${index + 1}`,
        correctAnswer: sentence,
        isCorrect: false,
        points: 0,
        timeSpentSeconds: isTimeout ? 60 : 8,
        errorType: isTimeout ? "timeout" : "typo_or_order",
        errorDetail: isTimeout ? "시간이 종료되었습니다." : "입력한 답이 정답과 다릅니다.",
        explanation: isTimeout ? "시간이 종료되었습니다." : "입력한 답이 정답과 다릅니다.",
        answerStatus: isTimeout ? "timeout" : "answered",
        normalizedUserAnswer: isTimeout ? "" : `틀린답${index + 1}`,
      });
    }
    return makeAnswerRecord({
      questionIndex: index,
      prompt: sentence,
      userAnswer: sentence,
      correctAnswer: sentence,
      isCorrect: true,
      points: 100,
      timeSpentSeconds: 5,
    });
  });

  return {
    difficulty: "beginner",
    totalQuestions: 10,
    answerRecords,
    score: 700,
    correctCount: 7,
    wrongCount: 3,
    startedAt: "2026-07-28T09:50:00.000Z",
    endedAt: "2026-07-28T10:00:00.000Z",
    clientSessionId: "game_session_test_001",
    clientLearningSessionId: "learning_session_test_001",
    ...overrides,
  };
}

// ── LearningSession 가짜 데이터 ────────────────────────────
export function makeLearningSession(overrides = {}) {
  return {
    id: "ls_1",
    session_mode: "single",
    source: "standard",
    game_types: ["typing"],
    difficulty: "beginner",
    total_games: 1,
    completed_games: 1,
    total_questions: 10,
    answered_count: 10,
    correct_count: 7,
    wrong_count: 3,
    skipped_count: 0,
    total_raw_score: 700,
    total_max_score: 1000,
    score_percent: 70,
    ranking_points: 700,
    accuracy_percent: 70,
    started_at: "2026-07-28T09:50:00.000Z",
    ended_at: "2026-07-28T10:00:00.000Z",
    active_duration_seconds: 300,
    elapsed_duration_seconds: 600,
    completion_status: "completed",
    ranking_eligible: false,
    scoring_version: 1,
    schema_version: 1,
    client_learning_session_id: "learning_001",
    created_date: "2026-07-28T10:00:01.000Z",
    ...overrides,
  };
}

/**
 * 통계 테스트용 4개 완료 + 1개 중도종료 세션.
 * - 완료 4개: 총 40문제, 33정답, 3300점, 82.5% 정확도
 */
export function makeStatsTestSessions() {
  return [
    makeLearningSession({
      id: "ls_1",
      total_questions: 10,
      correct_count: 8,
      wrong_count: 2,
      total_raw_score: 800,
      score_percent: 80,
      ranking_points: 800,
      accuracy_percent: 80,
      ended_at: "2026-07-25T10:00:00.000Z",
      created_date: "2026-07-25T10:00:01.000Z",
      client_learning_session_id: "learning_001",
    }),
    makeLearningSession({
      id: "ls_2",
      total_questions: 10,
      correct_count: 7,
      wrong_count: 3,
      total_raw_score: 700,
      score_percent: 70,
      ranking_points: 700,
      accuracy_percent: 70,
      ended_at: "2026-07-26T10:00:00.000Z",
      created_date: "2026-07-26T10:00:01.000Z",
      client_learning_session_id: "learning_002",
    }),
    makeLearningSession({
      id: "ls_3",
      total_questions: 10,
      correct_count: 9,
      wrong_count: 1,
      total_raw_score: 900,
      score_percent: 90,
      ranking_points: 900,
      accuracy_percent: 90,
      ended_at: "2026-07-27T10:00:00.000Z",
      created_date: "2026-07-27T10:00:01.000Z",
      client_learning_session_id: "learning_003",
    }),
    makeLearningSession({
      id: "ls_4",
      total_questions: 10,
      correct_count: 9,
      wrong_count: 1,
      total_raw_score: 900,
      score_percent: 90,
      ranking_points: 900,
      accuracy_percent: 90,
      ended_at: "2026-07-28T10:00:00.000Z",
      created_date: "2026-07-28T10:00:01.000Z",
      client_learning_session_id: "learning_004",
    }),
    // 중도 종료 — 통계에서 제외되어야 함
    makeLearningSession({
      id: "ls_5",
      total_questions: 10,
      correct_count: 3,
      wrong_count: 1,
      total_raw_score: 300,
      score_percent: 30,
      ranking_points: 300,
      accuracy_percent: 30,
      completion_status: "quit",
      ended_at: "2026-07-24T09:00:00.000Z",
      created_date: "2026-07-24T09:00:01.000Z",
      client_learning_session_id: "learning_005",
    }),
  ];
}

// ── GameAnswer entity 가짜 데이터 (오답보기용) ──────────────
export function makeGameAnswerRecord(overrides = {}) {
  return {
    id: "ga_1",
    session_id: "gs_review_1",
    question_index: 1,
    game_type: "typing",
    difficulty: "beginner",
    prompt: "안녕하세요.",
    user_answer: "안녕하세요.",
    correct_answer: "안녕하세요.",
    is_correct: true,
    answer_status: "answered",
    error_type: "none",
    explanation: "정답입니다.",
    points_earned: 100,
    max_points: 100,
    time_spent_seconds: 5,
    answered_at: "2026-07-28T10:00:00.000Z",
    schema_version: 1,
    ...overrides,
  };
}

export function makeReviewTestGameSession() {
  return {
    id: "gs_review_1",
    client_session_id: "test_client_sid",
    game_types: ["typing"],
    difficulty: "beginner",
    raw_score: 700,
    correct_count: 7,
    wrong_count: 3,
    accuracy_percent: 70,
    ended_at: "2026-07-28T10:00:00.000Z",
  };
}

export function makeReviewTestAnswers() {
  return BEGINNER_SENTENCES.map((sentence, index) => {
    const questionIndex = index + 1;
    const isWrong = WRONG_INDICES.includes(index);
    const isTimeout = index === 9;
    if (isWrong) {
      return makeGameAnswerRecord({
        id: `ga_${questionIndex}`,
        question_index: questionIndex,
        prompt: sentence,
        user_answer: isTimeout ? "" : `틀린답${questionIndex}`,
        correct_answer: sentence,
        is_correct: false,
        error_type: isTimeout ? "timeout" : "typo",
        explanation: isTimeout ? "시간이 종료되었습니다." : "입력한 답이 정답과 다릅니다.",
        points_earned: 0,
        answer_status: isTimeout ? "timeout" : "answered",
      });
    }
    return makeGameAnswerRecord({
      id: `ga_${questionIndex}`,
      question_index: questionIndex,
      prompt: sentence,
      user_answer: sentence,
      correct_answer: sentence,
      is_correct: true,
      error_type: "none",
      explanation: "정답입니다.",
      points_earned: 100,
    });
  });
}

// ── Mock Base44 팩토리 ─────────────────────────────────────
/**
 * vi.mock 팩토리용 상태. vi.hoisted로 호이스팅되어
 * vi.mock 팩토리 내부에서 참조 가능.
 */
export function createMockBase44State() {
  return {
    stores: { GameSession: [], GameAnswer: [], LearningSession: [] },
    idCounter: 0,
  };
}

export function buildMockBase44(state) {
  function matchesQuery(record, query) {
    if (!query) return true;
    return Object.entries(query).every(([k, v]) => record[k] === v);
  }

  function sortRecords(records, sort) {
    if (!sort) return records;
    const sorted = [...records];
    if (sort === "-created_date") {
      sorted.sort(
        (a, b) =>
          new Date(b.created_date || 0).getTime() -
          new Date(a.created_date || 0).getTime()
      );
    } else if (sort === "created_date") {
      sorted.sort(
        (a, b) =>
          new Date(a.created_date || 0).getTime() -
          new Date(b.created_date || 0).getTime()
      );
    } else if (sort === "question_index") {
      sorted.sort((a, b) => (a.question_index || 0) - (b.question_index || 0));
    }
    return sorted;
  }

  function makeEntity(storeName) {
    return {
      filter: vi.fn(async (query, sort, limit, skip = 0) => {
        let results = state.stores[storeName].filter((r) =>
          matchesQuery(r, query || {})
        );
        results = sortRecords(results, sort);
        const lim = limit || results.length;
        return results.slice(skip, skip + lim);
      }),
      create: vi.fn(async (payload) => {
        const id = `id_${storeName}_${++state.idCounter}`;
        const record = {
          ...payload,
          id,
          created_date: new Date().toISOString(),
          updated_date: new Date().toISOString(),
          created_by_id: "test-user-id",
        };
        state.stores[storeName].push(record);
        return record;
      }),
      bulkCreate: vi.fn(async (payloads) => {
        return payloads.map((payload) => {
          const id = `id_${storeName}_${++state.idCounter}`;
          const record = {
            ...payload,
            id,
            created_date: new Date().toISOString(),
            updated_date: new Date().toISOString(),
            created_by_id: "test-user-id",
          };
          state.stores[storeName].push(record);
          return record;
        });
      }),
    };
  }

  return {
    entities: {
      GameSession: makeEntity("GameSession"),
      GameAnswer: makeEntity("GameAnswer"),
      LearningSession: makeEntity("LearningSession"),
    },
  };
}

export function resetMockBase44State(state) {
  state.stores.GameSession.length = 0;
  state.stores.GameAnswer.length = 0;
  state.stores.LearningSession.length = 0;
  state.idCounter = 0;
}