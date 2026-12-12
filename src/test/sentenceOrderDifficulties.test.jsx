import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SentenceOrderGamePage from "@/pages/SentenceOrderGamePage";
import SentenceOrderGameBeginner from "@/pages/SentenceOrderGameBeginner";
import SentenceOrderGameIntro from "@/pages/SentenceOrderGameIntro";
import { usePracticeTypingQuestions } from "@/hooks/usePracticeTypingQuestions";
import { getRankingKey, computePersonalBestRecords, computeComprehensiveScore } from "@/lib/rankingUtils";
import { PRACTICE_ROUTES } from "@/lib/practiceConfig";

// 문장 나열 중급·고급 연결 검증.
// 기존 초급 로직·라우트는 변경하지 않으며, 공통 러너를 난이도별로 재사용한다.

vi.mock("@/hooks/usePracticeTypingQuestions", () => ({
  usePracticeTypingQuestions: vi.fn(({ difficulty }) => ({
    status: "ready",
    questions: Array.from({ length: 10 }, (_, i) => ({
      question_code: `sentence_order_korean_${difficulty}_${i}`,
      revision: 1,
      game_type: "sentence_order",
      parts: ["저는", "학교에", "가요."],
      answer: "저는 학교에 가요.",
      accepted_answers: [],
      meaning: "",
      hint: "",
    })),
    availableCount: 10,
    source: "question-bank",
    error: null,
  })),
}));

// 렌더 테스트에서 인증·저장 네트워크 호출을 피하기 위해 저장 훅을 스텁 처리한다.
vi.mock("@/hooks/useGameResultSave", () => ({
  useGameResultSave: () => ({
    isAuthenticated: false,
    saveState: "idle",
    saveResult: () => {},
    retrySave: () => {},
    resetSave: () => {},
  }),
}));

// 인트로(SiteHeader)가 사용하는 useAuth를 스텁 처리한다.
vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    authChecked: true,
    logout: () => {},
  }),
}));

function makeSession({ difficulty, ranking_points, ended_at }) {
  return {
    game_types: ["sentence_order"],
    difficulty,
    ranking_points,
    accuracy_percent: 80,
    active_duration_seconds: 60,
    ended_at,
    created_date: ended_at,
    completion_status: "completed",
    ranking_eligible: true,
    created_by_id: "user-1",
    correct_count: 8,
    total_questions: 10,
  };
}

describe("문장 나열 중급·고급 연결", () => {
  // 1. 초급 라우트 기존 정상 — 위임 후에도 beginner difficulty로 조회
  it("1. 초급 페이지는 difficulty=beginner로 동작한다", () => {
    const { container } = render(
      <MemoryRouter>
        <SentenceOrderGameBeginner />
      </MemoryRouter>
    );
    // usePracticeTypingQuestions mock이 difficulty=beginner로 호출되어 게임 화면이 렌더된다
    expect(container.textContent).toContain("문장을 올바른 순서로 나열하세요");
  });

  // 2. 중급 라우트가 difficulty=intermediate로 조회
  it("2. 중급 페이지는 difficulty=intermediate로 동작한다", () => {
    const { container } = render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="intermediate" />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("문장을 올바른 순서로 나열하세요");
  });

  // 3. 고급 라우트가 difficulty=advanced로 조회
  it("3. 고급 페이지는 difficulty=advanced로 동작한다", () => {
    const { container } = render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="advanced" />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("문장을 올바른 순서로 나열하세요");
  });

  // 13. 난이도별 랭킹 키 분리
  it("13. sentence_order 난이도별 랭킹 키가 분리된다", () => {
    expect(getRankingKey(makeSession({ difficulty: "beginner" }))).toBe("sentence_order|beginner");
    expect(getRankingKey(makeSession({ difficulty: "intermediate" }))).toBe("sentence_order|intermediate");
    expect(getRankingKey(makeSession({ difficulty: "advanced" }))).toBe("sentence_order|advanced");
  });

  // 14. 종합 랭킹에 각 난이도 최고점 한 번씩 합산
  it("14. 종합 점수에 각 난이도 최고점이 한 번씩 합산된다", () => {
    const sessions = [
      makeSession({ difficulty: "beginner", ranking_points: 900, ended_at: "2026-07-01T00:00:00Z" }),
      makeSession({ difficulty: "beginner", ranking_points: 800, ended_at: "2026-07-02T00:00:00Z" }),
      makeSession({ difficulty: "intermediate", ranking_points: 800, ended_at: "2026-07-01T00:00:00Z" }),
      makeSession({ difficulty: "intermediate", ranking_points: 700, ended_at: "2026-07-02T00:00:00Z" }),
      makeSession({ difficulty: "advanced", ranking_points: 700, ended_at: "2026-07-01T00:00:00Z" }),
      makeSession({ difficulty: "advanced", ranking_points: 600, ended_at: "2026-07-02T00:00:00Z" }),
    ];
    const best = computePersonalBestRecords(sessions);
    // 난이도별 개인 최고 한 개만 남는다
    expect(best.size).toBe(3);
    expect(best.get("sentence_order|beginner").ranking_points).toBe(900);
    expect(best.get("sentence_order|intermediate").ranking_points).toBe(800);
    expect(best.get("sentence_order|advanced").ranking_points).toBe(700);
    // 종합 = 90 + 80 + 70 = 240 (반복 플레이 무제한 합산 아님)
    expect(computeComprehensiveScore(best)).toBe(240);
  });

  // 4. 중급에서 한국어 교재만 조회
  it("4. 중급 페이지는 language=korean, gameType=sentence_order로 조회한다", () => {
    vi.mocked(usePracticeTypingQuestions).mockClear();
    render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="intermediate" />
      </MemoryRouter>
    );
    const lastCall = vi.mocked(usePracticeTypingQuestions).mock.calls.at(-1)?.[0];
    expect(lastCall?.gameType).toBe("sentence_order");
    expect(lastCall?.language).toBe("korean");
    expect(lastCall?.difficulty).toBe("intermediate");
  });

  // 5. 고급에서 한국어 교재만 조회
  it("5. 고급 페이지는 language=korean, gameType=sentence_order로 조회한다", () => {
    vi.mocked(usePracticeTypingQuestions).mockClear();
    render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="advanced" />
      </MemoryRouter>
    );
    const lastCall = vi.mocked(usePracticeTypingQuestions).mock.calls.at(-1)?.[0];
    expect(lastCall?.gameType).toBe("sentence_order");
    expect(lastCall?.language).toBe("korean");
    expect(lastCall?.difficulty).toBe("advanced");
  });

  // 6. 중급에서 초급 문제 fallback 금지 — 문제 부족 시 초급 출제 없이 안내 화면
  it("6. 중급에서 문제가 부족하면 초급 fallback 없이 안내 화면을 표시한다", () => {
    vi.mocked(usePracticeTypingQuestions).mockReturnValueOnce({
      status: "insufficient",
      questions: [],
      availableCount: 3,
      source: "none",
      error: "not_enough_active_questions",
    });
    const { container } = render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="intermediate" />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("교재 준비 중");
    expect(container.textContent).not.toContain("문장을 올바른 순서로 나열하세요");
  });

  // 7. 고급에서 초급 문제 fallback 금지
  it("7. 고급에서 문제가 부족하면 초급 fallback 없이 안내 화면을 표시한다", () => {
    vi.mocked(usePracticeTypingQuestions).mockReturnValueOnce({
      status: "insufficient",
      questions: [],
      availableCount: 0,
      source: "none",
      error: "no_active_questions",
    });
    const { container } = render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="advanced" />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("교재 준비 중");
    expect(container.textContent).not.toContain("문장을 올바른 순서로 나열하세요");
  });

  // 8. 문제 10개 미만이면 안내 화면
  it("8. 활성 문제가 10개 미만이면 안내 화면을 표시한다", () => {
    vi.mocked(usePracticeTypingQuestions).mockReturnValueOnce({
      status: "insufficient",
      questions: [],
      availableCount: 5,
      source: "none",
      error: "not_enough_active_questions",
    });
    const { container } = render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="intermediate" />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("활성화된 문제가 10개 이상 등록되면");
  });

  // 9. 문제 없음/오류에서 무한 로딩 없음 — error 상태도 안내 화면
  it("9. 교재 오류 시 무한 로딩 없이 안내 화면을 표시한다", () => {
    vi.mocked(usePracticeTypingQuestions).mockReturnValueOnce({
      status: "error",
      questions: [],
      availableCount: 0,
      source: "none",
      error: "backend_error",
    });
    const { container } = render(
      <MemoryRouter>
        <SentenceOrderGamePage difficulty="advanced" />
      </MemoryRouter>
    );
    expect(container.textContent).toContain("교재를 불러오지 못했습니다");
    expect(container.textContent).not.toContain("교재 문제를 준비하고 있습니다");
  });

  // 11. 인트로에 초급·중급·고급 버튼 표시
  it("11. 인트로에 초급·중급·고급 버튼이 모두 표시된다", () => {
    render(
      <MemoryRouter>
        <SentenceOrderGameIntro />
      </MemoryRouter>
    );
    expect(screen.getByText("초급자")).toBeTruthy();
    expect(screen.getByText("중급자")).toBeTruthy();
    expect(screen.getByText("고급자")).toBeTruthy();
  });

  // 16. PracticeBuilder에서 문장 나열 중급·고급 시작 가능
  it("16. PRACTICE_ROUTES.sentence_order에 세 난이도 경로가 모두 있다", () => {
    expect(PRACTICE_ROUTES.sentence_order.beginner).toBe("/games/sentence-order/beginner");
    expect(PRACTICE_ROUTES.sentence_order.intermediate).toBe("/games/sentence-order/intermediate");
    expect(PRACTICE_ROUTES.sentence_order.advanced).toBe("/games/sentence-order/advanced");
  });

  // 15. 말문클릭에 영어 문장 나열 미표시 — PRACTICE_ROUTES에 영어 문장 나열 없음
  it("15. PRACTICE_ROUTES에 영어 문장 나열 경로가 없다", () => {
    expect(PRACTICE_ROUTES).not.toHaveProperty("english_sentence_order");
    expect(JSON.stringify(PRACTICE_ROUTES)).not.toContain("english");
  });
});