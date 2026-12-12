import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SentenceChainAIGameRunner from "@/features/sentenceChainAI/SentenceChainAIGameRunner";

const invokeMock = vi.fn();
vi.mock("@/api/base44Client", () => ({
  base44: {
    auth: { me: vi.fn().mockResolvedValue({ id: "u1" }) },
    functions: { invoke: (...args) => invokeMock(...args) },
  },
}));

vi.mock("@/hooks/useMobileGameViewport", () => ({
  useMobileGameViewport: () => ({ keyboardOpen: false }),
}));

// 최소 시나리오 2개(난이도별). timer 테스트에 충분.
const SCENARIOS_INT = [
  {
    scenario_id: "M001",
    level: "intermediate",
    kind: "free",
    topic: "주말",
    start: "저는 어제 친구와",
    ai_after_student_1: "그리고",
    ai_after_student_2: "그래서",
    ai_final: "정말 즐거웠어요.",
    sample_answers: ["영화를 봤어요", "맛있는 걸 먹었어요", "기분이 좋았어요"],
  },
  {
    scenario_id: "M002",
    level: "intermediate",
    kind: "free",
    topic: "아침",
    start: "오늘 아침에 일어나니",
    ai_after_student_1: "그래서",
    ai_after_student_2: "그리고",
    ai_final: "하루가 시작됐어요.",
    sample_answers: ["비가 오고 있었어요", "너무 졸렸어요", "일찍 일어났어요"],
  },
];
const SCENARIOS_ADV = [
  {
    scenario_id: "A001",
    level: "advanced",
    kind: "connector",
    topic: "날씨",
    start: "오늘은 날씨가 아주 좋았어요.",
    connector_sequence: ["하지만", "그래서"],
    connector_relations: ["contrast", "cause"],
    ai_final: "기분 좋은 하루였어요.",
    sample_answers: ["너무 더웠어요", "산책을 했어요", "행복했어요"],
  },
  {
    scenario_id: "A002",
    level: "advanced",
    kind: "connector",
    topic: "공부",
    start: "시험 공부를 열심히 했어요.",
    connector_sequence: ["그런데", "그래서"],
    connector_relations: ["contrast", "cause"],
    ai_final: "좋은 결과가 나올 것 같아요.",
    sample_answers: ["어려웠어요", "포기하고 싶었어요", "끝냈어요"],
  },
];

function setupInvoke() {
  invokeMock.mockImplementation(async (fn, payload) => {
    if (fn === "getSentenceChainScenarios") {
      const scenarios = payload.difficulty === "advanced" ? SCENARIOS_ADV : SCENARIOS_INT;
      return { ok: true, scenarios };
    }
    if (fn === "judgeSentenceChainAnswer") {
      return {
        ok: true,
        verdict: "CORRECT",
        next_fragment: "다음 조각",
        judge_source: "fast",
        continuation_source: "preauthored",
      };
    }
    if (fn === "sentenceChainAIAsk") {
      return { ok: true, reply: "힌트입니다", countable: true };
    }
    return { ok: false };
  });
}

function renderRunner() {
  return render(
    <MemoryRouter>
      <SentenceChainAIGameRunner />
    </MemoryRouter>
  );
}

// fake timers 하에서 비동기(auth.me + invoke + setState) flush 헬퍼
async function flush(n = 12) {
  for (let i = 0; i < n; i++) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  }
}

async function startGame(label) {
  fireEvent.click(screen.getByText(label));
  fireEvent.click(screen.getByRole("button", { name: "게임 시작" }));
  await flush();
  // playing 화면 진입 확인 — "나가기" 버튼(헤더)
  expect(screen.getByText("나가기")).toBeInTheDocument();
}

function timerText() {
  // 헤더 타이머: "20.0s" 형태
  const el = screen.queryByText(/^\d+\.\d+s$/);
  return el ? el.textContent : null;
}

beforeEach(() => {
  invokeMock.mockReset();
  setupInvoke();
  // jsdom scrollIntoView 미구현 폴리필(대화 자동 스크롤)
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// TEST A — 초기 제한시간 = 20초
describe("문장 연결 AI timer — TEST A (초기 20초)", () => {
  it("중급 게임 시작 직후 타이머 20.0s", async () => {
    renderRunner();
    await startGame("중급");
    expect(timerText()).toBe("20.0s");
  });
});

// TEST B — 10초 경과 후 문제 유지, timeout 발생 않음
describe("문장 연결 AI timer — TEST B (10초 경과 유지)", () => {
  it("10초 경과 → timeout 미발생, 문제 유지", async () => {
    renderRunner();
    await startGame("중급");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    // timeout 안내 없음
    expect(screen.queryByText("⏰ 시간 초과")).not.toBeInTheDocument();
    // 여전히 playing(나가기 버튼 존재)
    expect(screen.getByText("나가기")).toBeInTheDocument();
  });
});

// TEST C — 20초 경과 후 timeout 처리
describe("문장 연결 AI timer — TEST C (20초 timeout)", () => {
  it("20초 경과 → ⏰ 시간 초과 발생", async () => {
    renderRunner();
    await startGame("중급");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(screen.getByText("⏰ 시간 초과")).toBeInTheDocument();
  });
});

// TEST D — 다음 문제로 이동 시 다시 20초 초기화
describe("문장 연결 AI timer — TEST D (다음 문제 20초 초기화)", () => {
  it("timeout → 다음 시나리오 이동 후 타이머 20.0s 재설정", async () => {
    renderRunner();
    await startGame("중급");
    // 1번 문제 timeout
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(screen.getByText("⏰ 시간 초과")).toBeInTheDocument();
    // 학습형: 자동 이동 없음 → "다음 문제" 버튼 클릭
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    await flush(1);
    // 2/2 진행 중, 타이머 다시 20.0s
    expect(screen.getByText("2/2")).toBeInTheDocument();
    expect(timerText()).toBe("20.0s");
  });
});

// TEST E — AI 질문 기능 사용 후에도 timer 정상 작동
describe("문장 연결 AI timer — TEST E (AI 질문 후 timer 정상)", () => {
  it("AI 질문 사용 후 20초 경과 → timeout 정상 발생", async () => {
    renderRunner();
    await startGame("중급");
    // AI 질문 패널 열기
    fireEvent.click(screen.getByText("AI에게 질문"));
    const askInput = screen.getByPlaceholderText("예: 어떤 상황에서 쓰는 문장이에요?");
    fireEvent.change(askInput, { target: { value: "어떤 상황이에요?" } });
    fireEvent.keyDown(askInput, { key: "Enter" });
    // ask invoke flush
    await flush(4);
    // 질문 응답 표시
    expect(screen.getByText(/A\.\s*힌트입니다/)).toBeInTheDocument();
    // 타이머 여전히 작동 — 20초 후 timeout
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20000);
    });
    expect(screen.getByText("⏰ 시간 초과")).toBeInTheDocument();
  });
});

// TEST F — 모든 난이도에서 동일 20초
describe("문장 연결 AI timer — TEST F (전 난이도 20초)", () => {
  it.each([
    ["중급", "intermediate"],
    ["고급", "advanced"],
  ])("%s 난이도 초기 타이머 20.0s", async (label) => {
    renderRunner();
    await startGame(label);
    expect(timerText()).toBe("20.0s");
    // 10초 경과 후에도 timeout 아님
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(screen.queryByText("⏰ 시간 초과")).not.toBeInTheDocument();
    // 추가 10초(총 20초) → timeout
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10000);
    });
    expect(screen.getByText("⏰ 시간 초과")).toBeInTheDocument();
  });
});