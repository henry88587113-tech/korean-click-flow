import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import {
  parseAcceptedAnswersCell,
  normalizeAcceptedAnswers,
  canBuildFromPieces,
  judgeSentenceOrder,
} from "@/lib/sentenceOrderUtils";
import {
  parseCsvText,
  validateQuestionCsv,
  QUESTION_CSV_HEADERS,
} from "@/lib/questionCsvUtils";
import SentenceOrderGameRunner from "@/components/games/SentenceOrderGameRunner";

// ── Hook Mock ──────────────────────────────────────────────
const saveResultMock = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useGameResultSave", () => ({
  useGameResultSave: () => ({
    isAuthenticated: true,
    saveState: "idle",
    saveResult: saveResultMock,
    retrySave: () => {},
    resetSave: () => {},
  }),
}));

// ── Helpers ────────────────────────────────────────────────
function makeSoCsv(options = {}) {
  const {
    question = "우유가 / 냉장고에 / 없어요.",
    answer = "냉장고에 우유가 없어요.",
    accepted = "",
    meaning = "우유 없음",
  } = options;
  const headers = [...QUESTION_CSV_HEADERS, "accepted_answers"];
  const row = [
    "korean", "beginner", "sentence_order", "practice", question, answer,
    "", "", "", meaning, "mul", "", "", "", "", "", "true", accepted,
  ];
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${headers.map(esc).join(",")}\n${row.map(esc).join(",")}\n`;
}

function makeSoCsvLegacy(options = {}) {
  // 기존 17열 CSV (accepted_answers 열 없음)
  const {
    question = "우유가 / 냉장고에 / 없어요.",
    answer = "냉장고에 우유가 없어요.",
    meaning = "우유 없음",
  } = options;
  const row = [
    "korean", "beginner", "sentence_order", "practice", question, answer,
    "", "", "", meaning, "mul", "", "", "", "", "", "true",
  ];
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${QUESTION_CSV_HEADERS.map(esc).join(",")}\n${row.map(esc).join(",")}\n`;
}

function validateSo(csv) {
  const parsed = parseCsvText(csv);
  return validateQuestionCsv(parsed, {
    gameType: "sentence_order",
    language: "korean",
    difficulty: "beginner",
  });
}

function renderGame(config) {
  return render(
    <MemoryRouter>
      <SentenceOrderGameRunner config={config} />
    </MemoryRouter>
  );
}
function selectAllInOrder(parts) {
  for (const text of parts) fireEvent.click(screen.getByText(text));
}
function selectOrder(texts) {
  for (const text of texts) fireEvent.click(screen.getByText(text));
}
function advance(ms) {
  act(() => { vi.advanceTimersByTime(ms); });
}

beforeEach(() => {
  vi.useFakeTimers();
  saveResultMock.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

// ── 순수 함수: 파싱 ─────────────────────────────────────────
describe("accepted_answers 파싱", () => {
  it("1. || 구분자로 여러 정답을 파싱한다", () => {
    expect(parseAcceptedAnswersCell("우유가 냉장고에 없어요.||냉장고에는 우유가 없어요.")).toEqual([
      "우유가 냉장고에 없어요.",
      "냉장고에는 우유가 없어요.",
    ]);
  });

  it("2. 앞뒤 공백을 제거한다", () => {
    expect(parseAcceptedAnswersCell("  우유가 냉장고에 없어요.  ||  ")).toEqual(["우유가 냉장고에 없어요."]);
  });

  it("3. 빈 항목을 제거한다", () => {
    expect(parseAcceptedAnswersCell("||우유가 냉장고에 없어요.||||")).toEqual(["우유가 냉장고에 없어요."]);
  });

  it("4. 빈 셀은 빈 배열을 반환한다", () => {
    expect(parseAcceptedAnswersCell("")).toEqual([]);
    expect(parseAcceptedAnswersCell(null)).toEqual([]);
  });
});

// ── 순수 함수: 중복 제거 ─────────────────────────────────────
describe("accepted_answers 중복 제거", () => {
  it("5. 서로 중복되는 정답을 제거한다", () => {
    expect(
      normalizeAcceptedAnswers("냉장고에 우유가 없어요.", [
        "우유가 냉장고에 없어요.",
        "우유가 냉장고에 없어요.",
      ])
    ).toEqual(["우유가 냉장고에 없어요."]);
  });

  it("6. answer와 같은 정답은 추가 목록에서 제거한다", () => {
    expect(
      normalizeAcceptedAnswers("냉장고에 우유가 없어요.", [
        "냉장고에 우유가 없어요.",
        "우유가 냉장고에 없어요.",
      ])
    ).toEqual(["우유가 냉장고에 없어요."]);
  });

  it("7. 띄어쓰기 차이만 나는 중복도 정규화 기준으로 제거한다", () => {
    expect(
      normalizeAcceptedAnswers("냉장고에 우유가 없어요.", [
        "우유가  냉장고에  없어요.",
        "우유가 냉장고에 없어요.",
      ])
    ).toEqual(["우유가  냉장고에  없어요."]);
  });
});

// ── 순수 함수: 조각 검증 ─────────────────────────────────────
describe("canBuildFromPieces 조각 검증", () => {
  const PIECES = ["우유가", "냉장고에", "없어요."];

  it("8. 조각으로 만들 수 있는 정답은 true", () => {
    expect(canBuildFromPieces(PIECES, "우유가 냉장고에 없어요.")).toBe(true);
    expect(canBuildFromPieces(PIECES, "냉장고에 우유가 없어요.")).toBe(true);
  });

  it("9. 원래 조각에 없는 글자/단어가 추가되면 false", () => {
    expect(canBuildFromPieces(PIECES, "우유가 냉장고에 많이 없어요.")).toBe(false);
  });

  it("10. 조각을 누락하면 false", () => {
    expect(canBuildFromPieces(PIECES, "냉장고에 우유가")).toBe(false);
    expect(canBuildFromPieces(PIECES, "없어요.")).toBe(false);
  });

  it("11. 같은 조각을 중복 사용하면 false", () => {
    expect(canBuildFromPieces(PIECES, "우유가 우유가 냉장고에 없어요.")).toBe(false);
  });

  it("12. 조각 내용을 변경하면 false", () => {
    expect(canBuildFromPieces(PIECES, "우유는 냉장고에 없어요.")).toBe(false);
    expect(canBuildFromPieces(PIECES, "냉장고에 우유가 있어요.")).toBe(false);
  });

  it("13. 조각이 2개 미만이면 false", () => {
    expect(canBuildFromPieces(["한조각"], "한조각")).toBe(false);
  });

  it("14. 빈 후보는 false", () => {
    expect(canBuildFromPieces(PIECES, "")).toBe(false);
    expect(canBuildFromPieces(PIECES, "   ")).toBe(false);
  });

  it("15. 동일 조각이 중복된 문장도 인스턴스 단위 사용 횟수로 정확 판정한다", () => {
    const dupPieces = ["저는", "저는", "갑니다."];
    expect(canBuildFromPieces(dupPieces, "저는 저는 갑니다.")).toBe(true);
    expect(canBuildFromPieces(dupPieces, "저는 갑니다.")).toBe(false);
  });
});

// ── 순수 함수: 판정 ─────────────────────────────────────────
describe("judgeSentenceOrder 복수 정답 판정", () => {
  const ANSWER = "냉장고에 우유가 없어요.";
  const ACCEPTED = ["우유가 냉장고에 없어요."];

  it("16. 공식 answer와 일치하면 정답(primary)", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["냉장고에", "우유가", "없어요."],
      correctAnswer: ANSWER,
      acceptedAnswers: ACCEPTED,
    });
    expect(j.isCorrect).toBe(true);
    expect(j.matched_answer_type).toBe("primary");
    expect(j.matched_answer).toBe(ANSWER);
  });

  it("17. 첫 번째 accepted answer와 일치하면 정답(accepted)", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["우유가", "냉장고에", "없어요."],
      correctAnswer: ANSWER,
      acceptedAnswers: ACCEPTED,
    });
    expect(j.isCorrect).toBe(true);
    expect(j.matched_answer_type).toBe("accepted");
    expect(j.matched_answer).toBe("우유가 냉장고에 없어요.");
  });

  it("18. 두 번째 accepted answer와 일치해도 정답(accepted)", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["우유가", "냉장고에", "없어요."],
      correctAnswer: ANSWER,
      acceptedAnswers: ["다른 문장", "우유가 냉장고에 없어요."],
    });
    expect(j.isCorrect).toBe(true);
    expect(j.matched_answer_type).toBe("accepted");
    expect(j.matched_answer).toBe("우유가 냉장고에 없어요.");
  });

  it("19. 인정되지 않은 순서는 오답", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["없어요.", "우유가", "냉장고에"],
      correctAnswer: ANSWER,
      acceptedAnswers: ACCEPTED,
    });
    expect(j.isCorrect).toBe(false);
    expect(j.matched_answer_type).toBe("none");
  });

  it("20. 띄어쓰기 차이는 정답으로 인정", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["냉장고에", "우유가", "없어요."],
      correctAnswer: "냉장고에  우유가  없어요.",
      acceptedAnswers: [],
    });
    expect(j.isCorrect).toBe(true);
    expect(j.matched_answer_type).toBe("primary");
  });

  it("21. 일반 문장부호 차이는 정답으로 인정", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["냉장고에", "우유가", "없어요."],
      correctAnswer: "냉장고에 우유가 없어요 .",
      acceptedAnswers: [],
    });
    expect(j.isCorrect).toBe(true);
  });

  it("22. 글자 추가·누락·오타는 오답", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["우유가", "냉장고에", "없어요."],
      correctAnswer: "냉장고에 우유가 없어요",
      acceptedAnswers: ["우유가 냉장고에 없었어요."],
    });
    expect(j.isCorrect).toBe(false);
  });

  it("23. acceptedAnswers가 없으면 기존 단일 정답 방식 유지", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["냉장고에", "우유가", "없어요."],
      correctAnswer: ANSWER,
    });
    expect(j.isCorrect).toBe(true);
    expect(j.matched_answer_type).toBe("primary");
  });
});

// ── CSV 검증 ───────────────────────────────────────────────
describe("accepted_answers CSV 검증", () => {
  it("24. 기존 17열 CSV도 오류 없이 통과한다", () => {
    const result = validateSo(makeSoCsvLegacy());
    expect(result.ok).toBe(true);
  });

  it("25. accepted_answers 열이 있는 CSV도 오류 없이 통과한다", () => {
    const result = validateSo(makeSoCsv({ accepted: "우유가 냉장고에 없어요." }));
    expect(result.ok).toBe(true);
  });

  it("26. 빈 accepted_answers는 허용한다", () => {
    const result = validateSo(makeSoCsv({ accepted: "" }));
    expect(result.ok).toBe(true);
  });

  it("27. || 구분자로 여러 정답을 받아도 모두 유효하면 통과", () => {
    const result = validateSo(
      makeSoCsv({ accepted: "우유가 냉장고에 없어요.||냉장고에 우유가 없어요." })
    );
    // 냉장고에 우유가 없어요.는 answer와 같아 제외되지만 오류는 아님
    expect(result.ok).toBe(true);
  });

  it("28. 조각으로 만들 수 없는 인정 정답은 검증 오류", () => {
    const result = validateSo(makeSoCsv({ accepted: "냉장고에 우유는 없어요." }));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("인정 정답") && e.message.includes("만들 수 없습니다"))).toBe(true);
  });

  it("29. 조각을 누락한 인정 정답은 검증 오류", () => {
    const result = validateSo(makeSoCsv({ accepted: "냉장고에 우유가" }));
    expect(result.ok).toBe(false);
  });

  it("30. 추가 조각을 사용한 인정 정답은 검증 오류", () => {
    const result = validateSo(makeSoCsv({ accepted: "우유가 냉장고에 정말 없어요." }));
    expect(result.ok).toBe(false);
  });

  it("31. 중복 인정 정답은 조용히 제거되고 오류가 아니다", () => {
    const result = validateSo(
      makeSoCsv({ accepted: "우유가 냉장고에 없어요.||우유가 냉장고에 없어요." })
    );
    expect(result.ok).toBe(true);
  });

  it("32. answer와 같은 인정 정답은 제거되고 오류가 아니다", () => {
    const result = validateSo(
      makeSoCsv({ accepted: "냉장고에 우유가 없어요.||우유가 냉장고에 없어요." })
    );
    expect(result.ok).toBe(true);
  });
});

// ── 예시 시나리오 ───────────────────────────────────────────
describe("예시 시나리오", () => {
  it("예시 A: 우유가/냉장고에/없어요. — 두 문장 모두 정답", () => {
    const PIECES = ["우유가", "냉장고에", "없어요."];
    const ANSWER = "냉장고에 우유가 없어요.";
    const ACCEPTED = ["우유가 냉장고에 없어요."];
    expect(
      judgeSentenceOrder({ selectedOrder: ["냉장고에", "우유가", "없어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect
    ).toBe(true);
    expect(
      judgeSentenceOrder({ selectedOrder: ["우유가", "냉장고에", "없어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect
    ).toBe(true);
    expect(canBuildFromPieces(PIECES, "우유가 냉장고에 없어요.")).toBe(true);
    expect(canBuildFromPieces(PIECES, "냉장고에 우유가 없어요.")).toBe(true);
  });

  it("예시 B: 여기서/멀어요./공항이 — 두 문장 모두 정답", () => {
    const PIECES = ["여기서", "멀어요.", "공항이"];
    const ANSWER = "공항이 여기서 멀어요.";
    const ACCEPTED = ["여기서 공항이 멀어요."];
    expect(
      judgeSentenceOrder({ selectedOrder: ["공항이", "여기서", "멀어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect
    ).toBe(true);
    expect(
      judgeSentenceOrder({ selectedOrder: ["여기서", "공항이", "멀어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect
    ).toBe(true);
    expect(canBuildFromPieces(PIECES, "여기서 공항이 멀어요.")).toBe(true);
    expect(canBuildFromPieces(PIECES, "공항이 여기서 멀어요.")).toBe(true);
  });
});

// ── 러너 통합 ───────────────────────────────────────────────
describe("러너 복수 정답 통합", () => {
  const ACCEPTED_Q = {
    level: "beginner",
    questions: [
      {
        parts: ["우유가", "냉장고에", "없어요."],
        answer: "냉장고에 우유가 없어요.",
        accepted_answers: ["우유가 냉장고에 없어요."],
        meaning: "우유 없음",
        question_code: "q1",
      },
    ],
  };

  it("33. 추가 인정 정답으로 맞혀도 정답 수·점수가 증가한다", () => {
    renderGame(ACCEPTED_Q);
    // accepted 순서로 배열 = parts 순서
    selectAllInOrder(["우유가", "냉장고에", "없어요."]);
    advance(280);
    expect(screen.getByText("정답 1개")).toBeInTheDocument();
    expect(screen.getByText("10점")).toBeInTheDocument();
    expect(screen.queryByText("오답 1개")).not.toBeInTheDocument();
  });

  it("34. 추가 인정 정답으로 맞혀도 오답 목록에 나타나지 않는다", () => {
    renderGame(ACCEPTED_Q);
    selectAllInOrder(["우유가", "냉장고에", "없어요."]);
    advance(280);
    // 자동 이동 없음 — 2초 경과 후에도 같은 문제 유지
    advance(2000);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
    // "결과 보기" 버튼 클릭으로 결과 화면 이동
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    // 결과 화면 — 오답만 보기가 기본이며, 틀린 문제 없음 메시지
    expect(screen.getByText("틀린 문제가 없습니다. 모든 문제를 맞혔습니다!")).toBeInTheDocument();
  });

  it("35. 추가 인정 정답으로 맞힌 경우 결과 화면에 인정 정답 표시가 나타난다", () => {
    renderGame({
      level: "beginner",
      questions: [
        {
          parts: ["우유가", "냉장고에", "없어요."],
          answer: "냉장고에 우유가 없어요.",
          accepted_answers: ["우유가 냉장고에 없어요."],
          meaning: "우유 없음",
          question_code: "q1",
        },
        {
          parts: ["감사", "합니다"],
          answer: "감사 합니다",
          meaning: "고마움",
          question_code: "q2",
        },
      ],
    });
    // Q1 accepted 정답
    selectAllInOrder(["우유가", "냉장고에", "없어요."]);
    advance(280);
    // 자동 이동 없음 — "다음 문제" 버튼 클릭으로 Q2 이동
    advance(2000);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /다음 문제/ }));
    // Q2 오답
    selectOrder(["합니다", "감사"]);
    advance(280);
    // 자동 이동 없음 — "결과 보기" 버튼 클릭으로 결과 화면 이동
    advance(1200);
    expect(screen.getByText("오답입니다.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    // 전체 답변 보기로 전환
    fireEvent.click(screen.getByRole("button", { name: /전체 답변 보기/ }));
    // accepted 정답으로 맞힌 경우 결과 화면에 인정 정답 배지가 표시된다.
    // 현재 i18n(p2.review.correctSentence) 한국어 라벨 = "올바른 문장" 이며,
    // 정답 라벨(모든 카드)과 인정 배지(accepted 매칭 카드만)가 같은 텍스트를 공유하므로
    // 인정 배지(rounded-full span)가 정확히 1개 존재하는지로 accepted 매칭 표시를 검증한다.
    const correctSentenceNodes = screen.getAllByText("올바른 문장");
    const acceptedBadges = correctSentenceNodes.filter(
      (el) => el.tagName === "SPAN" && el.className.includes("rounded-full")
    );
    expect(acceptedBadges).toHaveLength(1);
  });

  it("36. accepted_answers가 학생 진행 화면에 사전 노출되지 않는다", () => {
    renderGame(ACCEPTED_Q);
    // 진행 화면에 "우유가 냉장고에 없어요."(추가 정답) 전체 문장이 보이면 안 됨
    expect(screen.queryByText("우유가 냉장고에 없어요.")).not.toBeInTheDocument();
  });

  it("37. 자동 제출·수동 진행·1회 판정은 복수 정답에서도 유지된다", () => {
    renderGame(ACCEPTED_Q);
    selectAllInOrder(["우유가", "냉장고에", "없어요."]);
    expect(screen.queryByText("정답입니다!")).toBeNull();
    advance(280);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
    // 자동 이동 없음 — 2초 경과 후에도 같은 문제 유지
    advance(2000);
    expect(screen.getByText("정답입니다!")).toBeInTheDocument();
    // "결과 보기" 버튼 클릭으로 결과 화면 이동
    fireEvent.click(screen.getByRole("button", { name: /결과 보기/ }));
    // 1문제 게임 → 결과 화면
    expect(screen.getByRole("button", { name: /다시 하기/ })).toBeInTheDocument();
  });
});