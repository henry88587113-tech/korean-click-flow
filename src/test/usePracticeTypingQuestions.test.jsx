import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { usePracticeTypingQuestions } from "@/hooks/usePracticeTypingQuestions";

// fetchPracticeTypingQuestions를 호이스팅된 mock으로 교체
const mockFetch = vi.hoisted(() => ({
  fn: async () => ({ ok: true, questions: [], availableCount: 0 }),
}));

vi.mock("@/services/questionMaterialService", () => ({
  fetchPracticeTypingQuestions: (...args) => mockFetch.fn(...args),
}));

function makeQuestions(n) {
  return Array.from({ length: n }, (_, i) => ({
    question_code: `q_${i + 1}`,
    sentence: `문장${i + 1}`,
    meaning: "",
    pronunciation: "",
    pronunciation_symbol: "",
  }));
}

// 모듈 수준 안정 참조 (renderHook 콜백 안에서 새 배열을 만들면 useEffect가 무한 재실행됨)
const STABLE_FALLBACK = makeQuestions(10);
const STABLE_EMPTY = [];

beforeEach(() => {
  mockFetch.fn = async () => ({ ok: true, questions: [], availableCount: 0 });
  vi.unstubAllEnvs();
});

describe("usePracticeTypingQuestions 출제 규칙", () => {
  it("1. active CSV 10개 이상 → CSV 10문제 출제", async () => {
    mockFetch.fn = async () => ({ ok: true, questions: makeQuestions(10), availableCount: 10 });
    const { result } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "typing",
        difficulty: "beginner",
        count: 10,
        fallbackQuestions: STABLE_FALLBACK,
      })
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.source).toBe("question-bank");
    expect(result.current.questions).toHaveLength(10);
  });

  it("2. active CSV 1~9개 → 게임 차단, 하드코딩 fallback 금지", async () => {
    mockFetch.fn = async () => ({
      ok: true,
      questions: [],
      availableCount: 5,
      error: "not_enough_active_questions",
    });
    const { result } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "typing",
        difficulty: "beginner",
        count: 10,
        fallbackQuestions: STABLE_FALLBACK,
      })
    );
    await waitFor(() => expect(result.current.status).toBe("insufficient"));
    expect(result.current.availableCount).toBe(5);
    expect(result.current.questions).toHaveLength(0);
    expect(result.current.source).toBe("none");
  });

  it("3. active CSV 0개 → 일반 타이핑 하드코딩 fallback 허용", async () => {
    mockFetch.fn = async () => ({ ok: true, questions: [], availableCount: 0 });
    const { result } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "typing",
        difficulty: "beginner",
        count: 10,
        fallbackQuestions: STABLE_FALLBACK,
      })
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(result.current.source).toBe("fallback");
    expect(result.current.questions).toHaveLength(10);
  });

  it("3b. active CSV 0개 + 동사 타이핑 → fallback 금지, 부족 안내", async () => {
    mockFetch.fn = async () => ({ ok: true, questions: [], availableCount: 0 });
    const { result } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "verb_typing",
        difficulty: "beginner",
        count: 10,
        fallbackQuestions: STABLE_EMPTY,
      })
    );
    await waitFor(() => expect(result.current.status).toBe("insufficient"));
    expect(result.current.questions).toHaveLength(0);
  });

  it("4. Backend 논리 오류(ok:false) → 오류 표시, fallback 금지", async () => {
    mockFetch.fn = async () => ({ ok: false, error: "internal_error" });
    const { result } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "typing",
        difficulty: "beginner",
        count: 10,
        fallbackQuestions: STABLE_FALLBACK,
      })
    );
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.questions).toHaveLength(0);
    expect(result.current.source).toBe("none");
  });

  describe("통신 오류(throw) 처리", () => {
    const networkError = async () => {
      throw new Error("network");
    };

    it("4b-1. 개발 환경 + 일반 타이핑 + throw → fallback 사용", async () => {
      vi.stubEnv("DEV", true);
      mockFetch.fn = networkError;
      const { result } = renderHook(() =>
        usePracticeTypingQuestions({
          gameType: "typing",
          difficulty: "beginner",
          count: 10,
          fallbackQuestions: STABLE_FALLBACK,
        })
      );
      await waitFor(() => expect(result.current.status).toBe("ready"));
      expect(result.current.source).toBe("fallback");
      expect(result.current.questions).toHaveLength(10);
    });

    it("4b-2. 운영 환경 + 일반 타이핑 + throw → error, fallback 금지", async () => {
      vi.stubEnv("DEV", false);
      mockFetch.fn = networkError;
      const { result } = renderHook(() =>
        usePracticeTypingQuestions({
          gameType: "typing",
          difficulty: "beginner",
          count: 10,
          fallbackQuestions: STABLE_FALLBACK,
        })
      );
      await waitFor(() => expect(result.current.status).toBe("error"));
      expect(result.current.source).toBe("none");
      expect(result.current.questions).toHaveLength(0);
    });

    it("4b-3. 개발 환경 + 동사 타이핑 + throw → error", async () => {
      vi.stubEnv("DEV", true);
      mockFetch.fn = networkError;
      const { result } = renderHook(() =>
        usePracticeTypingQuestions({
          gameType: "verb_typing",
          difficulty: "beginner",
          count: 10,
          fallbackQuestions: STABLE_EMPTY,
        })
      );
      await waitFor(() => expect(result.current.status).toBe("error"));
      expect(result.current.questions).toHaveLength(0);
    });

    it("4b-4. 운영 환경 + 동사 타이핑 + throw → error", async () => {
      vi.stubEnv("DEV", false);
      mockFetch.fn = networkError;
      const { result } = renderHook(() =>
        usePracticeTypingQuestions({
          gameType: "verb_typing",
          difficulty: "beginner",
          count: 10,
          fallbackQuestions: STABLE_EMPTY,
        })
      );
      await waitFor(() => expect(result.current.status).toBe("error"));
      expect(result.current.questions).toHaveLength(0);
    });
  });

  it("5. 한 세션에서 문제 중복 없음", async () => {
    const qs = makeQuestions(10);
    mockFetch.fn = async () => ({ ok: true, questions: qs, availableCount: 10 });
    const { result } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "typing",
        difficulty: "beginner",
        count: 10,
        fallbackQuestions: STABLE_FALLBACK,
      })
    );
    await waitFor(() => expect(result.current.status).toBe("ready"));
    const codes = result.current.questions.map((q) => q.question_code);
    expect(new Set(codes).size).toBe(10);
  });
});

describe("usePracticeTypingQuestions 무한 로딩 방지 (fallbackQuestions 안정 참조)", () => {
  it("6-1. fallbackQuestions 미전달(sentence_order) → Backend 요청 정확히 1회", async () => {
    const fetchSpy = vi.fn();
    fetchSpy.mockResolvedValue({ ok: true, questions: makeQuestions(10), availableCount: 10 });
    mockFetch.fn = fetchSpy;

    const { result, rerender } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "sentence_order",
        difficulty: "beginner",
        count: 10,
      })
    );

    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // 리렌더링 후에도 요청이 다시 실행되지 않음 (동일 참조 유지)
    rerender();
    rerender();
    await new Promise((r) => setTimeout(r, 10));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("ready");
    expect(result.current.questions).toHaveLength(10);
  });

  it("6-2. 리렌더링 후 요청이 다시 취소되지 않음 (ready 상태 유지)", async () => {
    const fetchSpy = vi.fn();
    fetchSpy.mockResolvedValue({ ok: true, questions: makeQuestions(10), availableCount: 10 });
    mockFetch.fn = fetchSpy;

    const { result, rerender } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "sentence_order",
        difficulty: "beginner",
        count: 10,
      })
    );

    await waitFor(() => expect(result.current.status).toBe("ready"));
    const firstStatus = result.current.status;
    const firstQuestions = result.current.questions;

    rerender();
    await new Promise((r) => setTimeout(r, 10));

    expect(result.current.status).toBe(firstStatus);
    expect(result.current.questions).toBe(firstQuestions);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("6-3. 문제 10개 미만이면 insufficient 유지", async () => {
    const fetchSpy = vi.fn();
    fetchSpy.mockResolvedValue({ ok: true, questions: [], availableCount: 7 });
    mockFetch.fn = fetchSpy;

    const { result, rerender } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "sentence_order",
        difficulty: "beginner",
        count: 10,
      })
    );

    await waitFor(() => expect(result.current.status).toBe("insufficient"));
    expect(result.current.availableCount).toBe(7);
    rerender();
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.status).toBe("insufficient");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("6-4. Backend 오류면 error 유지", async () => {
    const fetchSpy = vi.fn();
    fetchSpy.mockResolvedValue({ ok: false, error: "internal_error" });
    mockFetch.fn = fetchSpy;

    const { result, rerender } = renderHook(() =>
      usePracticeTypingQuestions({
        gameType: "sentence_order",
        difficulty: "beginner",
        count: 10,
      })
    );

    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.source).toBe("none");
    rerender();
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.status).toBe("error");
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});