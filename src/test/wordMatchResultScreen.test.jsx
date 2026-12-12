import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import WordMatchResultScreen from "@/components/games/WordMatchResultScreen";
import WordMatchPairReview, {
  buildWordMatchPairRows,
} from "@/components/games/WordMatchPairReview";

function renderScreen(props) {
  return render(
    <MemoryRouter>
      <WordMatchResultScreen {...props} />
    </MemoryRouter>
  );
}

function makeRecord({ points, pairsText = [], wrongPairsText = [], mistakes = 0, timeout = false }) {
  return {
    questionIndex: 0,
    questionCode: "wm_ui_0001",
    prompt: "기본 단어",
    category: "기본 단어",
    points,
    maxPoints: 5,
    mistakes,
    isCorrect: points === 5 && !timeout,
    answerStatus: timeout ? "timeout" : "answered",
    explanation: timeout ? `시간 종료 · ${points}/5 매칭 완료` : `${points}/5 매칭 완료`,
    userAnswer: JSON.stringify({ pairs: [], pairs_text: pairsText, wrong_pairs_text: wrongPairsText, mistakes }),
    pairsText,
    wrongPairsText,
  };
}

const ANSWER_KEY = {
  wm_ui_0001: {
    category: "기본 단어",
    pairs: [
      { english: "apple", korean: "사과" },
      { english: "wake up", korean: "일어나다" },
      { english: "book", korean: "책" },
      { english: "run", korean: "달리다" },
      { english: "milk", korean: "우유" },
    ],
  },
};

const baseProps = {
  answerKeys: ANSWER_KEY,
  answerKeysLoading: false,
  saveState: "saved",
  onRetrySave: undefined,
  difficulty: "beginner",
  onReplay: undefined,
};

// ── A. 결과 화면 문제 카드 색상 ──────────────────────────────
describe("word_match 결과 화면 카드 색상", () => {
  it("5/5 문제 카드는 초록색 배경/테두리", () => {
    renderScreen({ ...baseProps, records: [makeRecord({ points: 5 })] });
    const card = screen.getByText("문제 1").closest(".rounded-2xl");
    expect(card.className).toContain("border-emerald-200");
    expect(card.className).toContain("bg-emerald-50");
  });

  it.each([0, 1, 2, 3, 4])("%d/5 문제 카드는 빨간색 배경/테두리 (점수 %d점 유지)", (points) => {
    renderScreen({ ...baseProps, records: [makeRecord({ points })] });
    const card = screen.getByText("문제 1").closest(".rounded-2xl");
    expect(card.className).toContain("border-red-200");
    expect(card.className).toContain("bg-red-50");
    // 부분점수는 그대로 표시된다
    expect(screen.getByText(`+${points}점`)).toBeTruthy();
  });

  it("총점은 총 50쌍 기준으로 표시한다", () => {
    // 10문제(총 50쌍) 기준 fixture — 합계 7쌍
    const records = [5, 2, 0, 0, 0, 0, 0, 0, 0, 0].map((points) => makeRecord({ points }));
    renderScreen({ ...baseProps, records });
    const bigScore = screen.getByText(
      (content, el) =>
        typeof el?.className === "string" &&
        el.className.includes("text-4xl") &&
        el.textContent.includes("7")
    );
    expect(bigScore.textContent).toContain("7");
    expect(bigScore.textContent).toContain("50점");
  });
});

// ── B. pair별 판정 표시 (O / X / 미완료) ─────────────────────
describe("word_match pair별 판정 표시", () => {
  it("맞은 pair는 초록 O, 잘못 연결 pair는 빨간 X + 정답 안내", () => {
    const rows = buildWordMatchPairRows(
      {
        pairsText: [["apple", "사과"], ["book", "책"]],
        wrongPairsText: [["run", "걷다"]],
      },
      ANSWER_KEY.wm_ui_0001
    );
    render(<WordMatchPairReview rows={rows} />);
    // 맞은 pair — 초록 아이콘 + 정상 표시
    const correctRow = screen.getByText("apple").closest("li");
    expect(correctRow.querySelector(".text-emerald-500")).toBeTruthy();
    expect(correctRow.textContent).toContain("사과");
    // 잘못 연결 pair — 빨간 X + 오답 표시 + 정답 안내
    const wrongRow = screen.getByText("걷다").closest("li");
    expect(wrongRow.querySelector(".text-red-500")).toBeTruthy();
    expect(wrongRow.textContent).toContain("정답: 달리다");
  });

  it("미완료 pair는 주황 △ 미완료 표시 + 정답 안내", () => {
    const rows = buildWordMatchPairRows(
      { pairsText: [["apple", "사과"]], wrongPairsText: [] },
      ANSWER_KEY.wm_ui_0001
    );
    const { container } = render(<WordMatchPairReview rows={rows} />);
    const missedRow = Array.from(container.querySelectorAll("li")).find((li) =>
      li.textContent.includes("일어나다")
    );
    expect(missedRow).toBeTruthy();
    expect(missedRow.textContent).toContain("미완료");
    expect(missedRow.querySelector(".text-amber-500")).toBeTruthy();
  });

  it("결과 화면에 pair별 결과 목록이 렌더링된다", () => {
    renderScreen({
      ...baseProps,
      records: [
        makeRecord({
          points: 3,
          pairsText: [["apple", "사과"], ["book", "책"], ["milk", "우유"]],
          wrongPairsText: [["run", "걷다"]],
        }),
      ],
    });
    expect(screen.getByText("pair별 결과")).toBeTruthy();
    expect(screen.getByText("걷다")).toBeTruthy();
    expect(screen.getByText("미완료")).toBeTruthy();
  });
});