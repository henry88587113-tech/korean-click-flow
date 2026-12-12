import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import InitialConsonantAIGameRunner from "@/features/initialConsonantAI/InitialConsonantAIGameRunner";

// base44.functions.invoke mock — per-test 커스터마이즈 가능
const invokeMock = vi.fn();
vi.mock("@/api/base44Client", () => ({
  base44: {
    auth: { me: vi.fn().mockResolvedValue({ id: "u1" }) },
    functions: { invoke: (...args) => invokeMock(...args) },
  },
}));

vi.mock("@/hooks/useSpeechSynthesis", () => ({
  useSpeechSynthesis: () => ({
    supported: true,
    koVoiceAvailable: true,
    speaking: false,
    speak: vi.fn(),
    cancel: vi.fn(),
  }),
}));

vi.mock("@/hooks/useMobileGameViewport", () => ({
  useMobileGameViewport: () => ({ keyboardOpen: false }),
}));

// BEGINNER 3문제 / ADVANCED_COMBINED 3문제 (초성만 사용)
const Q_BEG = [
  { question_code: "ICB001", initial_consonants: "ㄱㄹ", difficulty: "BEGINNER" },
  { question_code: "ICB002", initial_consonants: "ㄴㄹ", difficulty: "BEGINNER" },
  { question_code: "ICB003", initial_consonants: "ㅁㄹ", difficulty: "BEGINNER" },
];
const Q_ADV = [
  { question_code: "ICA001", initial_consonants: "ㄱㄴ", difficulty: "ADVANCED_COMBINED" },
  { question_code: "ICA002", initial_consonants: "ㄷㄹ", difficulty: "ADVANCED_COMBINED" },
  { question_code: "ICA003", initial_consonants: "ㅅㅇ", difficulty: "ADVANCED_COMBINED" },
];

function setupStart() {
  invokeMock.mockImplementation(async (fn, payload) => {
    if (fn === "initialConsonantAIStart") {
      const questions = payload.difficulty === "ADVANCED_COMBINED" ? Q_ADV : Q_BEG;
      return { ok: true, questions };
    }
    if (fn === "initialConsonantAIAsk") {
      return { ok: true, reply: "네, 사람이 쓰는 물건이에요.", countable: true };
    }
    if (fn === "initialConsonantAIJudge") {
      // 항상 오답 — feedback=wrong, answerRecord 생성
      return { ok: true, is_correct: false, judge_version: "test" };
    }
    return { ok: false };
  });
}

function renderRunner() {
  return render(
    <MemoryRouter>
      <InitialConsonantAIGameRunner />
    </MemoryRouter>
  );
}

async function startDifficulty(label) {
  fireEvent.click(screen.getByText(label));
  fireEvent.click(screen.getByRole("button", { name: "게임 시작" }));
  await waitFor(() => expect(screen.getByText("초성 퀴즈")).toBeInTheDocument());
}

async function submitAnswer(ans) {
  const input = screen.getByPlaceholderText("단어를 입력하세요");
  fireEvent.change(input, { target: { value: ans } });
  fireEvent.click(screen.getByRole("button", { name: "제출" }));
}

async function askAI(q) {
  const input = screen.getByPlaceholderText("예: 사람이 쓰는 물건인가요?");
  fireEvent.change(input, { target: { value: q } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() =>
    expect(screen.getByText(/A\.\s*네, 사람이 쓰는 물건이에요/)).toBeInTheDocument()
  );
}

beforeEach(() => {
  invokeMock.mockReset();
  setupStart();
});

// TEST A — BEGINNER → 난이도 변경 → 난이도 선택 화면
describe("초성 AI 난이도 변경 — TEST A (BEGINNER)", () => {
  it("BEGINNER 게임 시작 → 난이도 변경 → 난이도 선택 화면 표시", async () => {
    renderRunner();
    await startDifficulty("초보자");
    fireEvent.click(screen.getByRole("button", { name: "난이도 변경" }));
    await waitFor(() => expect(screen.getByText("난이도 선택")).toBeInTheDocument());
    // 선택 화면 요소: 게임 시작 버튼(비활성, selectedDiff 초기화)
    expect(screen.getByRole("button", { name: "게임 시작" })).toBeDisabled();
    // 초보자/중·고급자 카드 존재
    expect(screen.getByText("초보자")).toBeInTheDocument();
    expect(screen.getByText("중·고급자")).toBeInTheDocument();
  });
});

// TEST B — ADVANCED_COMBINED → 난이도 변경 → 난이도 선택 화면
describe("초성 AI 난이도 변경 — TEST B (ADVANCED_COMBINED)", () => {
  it("ADVANCED_COMBINED 게임 시작 → 난이도 변경 → 난이도 선택 화면 표시", async () => {
    renderRunner();
    await startDifficulty("중·고급자");
    fireEvent.click(screen.getByRole("button", { name: "난이도 변경" }));
    await waitFor(() => expect(screen.getByText("난이도 선택")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "게임 시작" })).toBeDisabled();
  });
});

// TEST C — 게임 중 답변/AI 질문 후 난이도 변경 → 다른 난이도 시작 → 첫 문제
describe("초성 AI 난이도 변경 — TEST C (다른 난이도 → 첫 문제)", () => {
  it("BEGINNER 풀다가 난이도 변경 → ADVANCED_COMBINED 시작 → 1/3 첫 문제", async () => {
    renderRunner();
    await startDifficulty("초보자");
    await submitAnswer("틀린답");
    await waitFor(() => expect(screen.getByText(/오답입니/)).toBeInTheDocument());
    await askAI("사람이 쓰는 물건인가요?");
    fireEvent.click(screen.getByRole("button", { name: "난이도 변경" }));
    await waitFor(() => expect(screen.getByText("난이도 선택")).toBeInTheDocument());
    // 다른 난이도 시작
    fireEvent.click(screen.getByText("중·고급자"));
    fireEvent.click(screen.getByRole("button", { name: "게임 시작" }));
    await waitFor(() => expect(screen.getByText("초성 퀴즈")).toBeInTheDocument());
    // 첫 문제
    expect(screen.getByText("1/3")).toBeInTheDocument();
  });
});

// TEST D — 이전 answer/feedback/qaLog/answerRecords 초기화
describe("초성 AI 난이도 변경 — TEST D (이전 기록 초기화)", () => {
  it("난이도 변경 후 이전 feedback/qaLog 남지 않고 answerRecords 초기화(결과 카드 수=신규 게임만)", async () => {
    renderRunner();
    await startDifficulty("초보자");
    await submitAnswer("틀린답");
    await waitFor(() => expect(screen.getByText(/오답입니/)).toBeInTheDocument());
    await askAI("사람이 쓰는 물건인가요?");
    // 이전 데이터 존재 확인
    expect(screen.getByText(/오답입니/)).toBeInTheDocument();
    expect(screen.getByText(/A\.\s*네, 사람이 쓰는 물건이에요/)).toBeInTheDocument();
    // 난이도 변경
    fireEvent.click(screen.getByRole("button", { name: "난이도 변경" }));
    await waitFor(() => expect(screen.getByText("난이도 선택")).toBeInTheDocument());
    // 새 게임 시작(다른 난이도)
    fireEvent.click(screen.getByText("중·고급자"));
    fireEvent.click(screen.getByRole("button", { name: "게임 시작" }));
    await waitFor(() => expect(screen.getByText("초성 퀴즈")).toBeInTheDocument());
    // 이전 feedback/qaLog 남지 않음
    expect(screen.queryByText(/오답입니/)).not.toBeInTheDocument();
    expect(screen.queryByText(/A\.\s*네, 사람이 쓰는 물건이에요/)).not.toBeInTheDocument();
    // 첫 문제
    expect(screen.getByText("1/3")).toBeInTheDocument();
    // answerRecords 초기화 확인: 새 게임 3문제 모두 건너뛰기 → 결과 카드 수 = 3 (이전 누적 X)
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: "건너뛰기" }));
    }
    await waitFor(
      () => expect(screen.getByText("초성 AI 파일럿 완료")).toBeInTheDocument(),
      { timeout: 3000 }
    );
    fireEvent.click(screen.getByRole("button", { name: "모든 문제 보기" }));
    // 신규 게임 3개만 (이전 BEGINNER 1개 누적되지 않음)
    expect(screen.getAllByText(/문제 \d/).length).toBe(3);
  });
});