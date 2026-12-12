import { describe, it, expect } from "vitest";
import { judgeSentenceOrder } from "@/lib/sentenceOrderUtils";

/**
 * 한국어 sentence_order 유연 어순(flexible) 채점 단위 테스트.
 * runtime 보수 규칙만 검증 — CSV/QuestionBank/accepted_answers는 건드리지 않는다.
 */

function judge({ selectedOrder, pieces, correctAnswer, acceptedAnswers, language = "korean", gameType = "sentence_order" }) {
  return judgeSentenceOrder({ selectedOrder, correctAnswer, acceptedAnswers, pieces, language, gameType });
}

describe("한국어 sentence_order flexible 채점", () => {
  // ===== TRUE =====
  it("A: 신발을/지금/신어 보고 있어요 → 지금 신발을 신어 보고 있어요 (TRUE flexible)", () => {
    const pieces = ["신발을", "지금", "신어 보고 있어요."];
    const res = judge({ selectedOrder: ["지금", "신발을", "신어 보고 있어요."], pieces, correctAnswer: "신발을 지금 신어 보고 있어요." });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("flexible");
  });

  it("B: 간호사가/지금/혈압을 재고 있어요 → 지금 간호사가 혈압을 재고 있어요 (TRUE flexible)", () => {
    const pieces = ["간호사가", "지금", "혈압을 재고 있어요."];
    const res = judge({ selectedOrder: ["지금", "간호사가", "혈압을 재고 있어요."], pieces, correctAnswer: "간호사가 지금 혈압을 재고 있어요." });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("flexible");
  });

  it("C: 저는/학교에/가요 → 학교에 저는 가요 (TRUE flexible)", () => {
    const pieces = ["저는", "학교에", "가요."];
    const res = judge({ selectedOrder: ["학교에", "저는", "가요."], pieces, correctAnswer: "저는 학교에 가요." });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("flexible");
  });

  it("기존 exact 정답 순서는 primary TRUE (flexible 아님)", () => {
    const pieces = ["신발을", "지금", "신어 보고 있어요."];
    const res = judge({ selectedOrder: ["신발을", "지금", "신어 보고 있어요."], pieces, correctAnswer: "신발을 지금 신어 보고 있어요." });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("primary");
  });

  it("기존 accepted_answers 일치는 accepted TRUE", () => {
    const pieces = ["저는", "학교에", "가요."];
    const res = judge({
      selectedOrder: ["학교에", "저는", "가요."],
      pieces,
      correctAnswer: "저는 학교에 가요.",
      acceptedAnswers: ["학교에 저는 가요."],
    });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("accepted");
  });

  // ===== FALSE =====
  it("D: predicate가 앞으로 이동 → FALSE (final 위반)", () => {
    const pieces = ["저는", "학교에", "가요."];
    const res = judge({ selectedOrder: ["가요.", "저는", "학교에"], pieces, correctAnswer: "저는 학교에 가요." });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("E: 종속절(-어서) 이동 → FALSE (clause fail-closed)", () => {
    const pieces = ["알람을 못 들어서", "온라인 수업에", "늦게 들어갔어요."];
    const res = judge({
      selectedOrder: ["온라인 수업에", "알람을 못 들어서", "늦게 들어갔어요."],
      pieces,
      correctAnswer: "알람을 못 들어서 온라인 수업에 늦게 들어갔어요.",
    });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("F: 조각 누락 → FALSE (multiset 위반)", () => {
    const pieces = ["신발을", "지금", "신어 보고 있어요."];
    const res = judge({ selectedOrder: ["신발을", "신어 보고 있어요."], pieces, correctAnswer: "신발을 지금 신어 보고 있어요." });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("G: 원본에 없는 조각 추가 → FALSE (multiset 위반)", () => {
    const pieces = ["신발을", "지금", "신어 보고 있어요."];
    const res = judge({
      selectedOrder: ["신발을", "지금", "없는단어", "신어 보고 있어요."],
      pieces,
      correctAnswer: "신발을 지금 신어 보고 있어요.",
    });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("H: 연결절 상대 순서 뒤집기 → FALSE (clause 다수 fail-closed)", () => {
    const pieces = ["비가 와서", "길이 막혀서", "늦었어요."];
    const res = judge({
      selectedOrder: ["길이 막혀서", "비가 와서", "늦었어요."],
      pieces,
      correctAnswer: "비가 와서 길이 막혀서 늦었어요.",
    });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("축약형 -서 clause(길이 막혀서) 이동 → FALSE (clause fail-closed)", () => {
    const pieces = ["길이 막혀서", "회사에", "조금 늦게 도착했어요."];
    const res = judge({
      selectedOrder: ["회사에", "길이 막혀서", "조금 늦게 도착했어요."],
      pieces,
      correctAnswer: "길이 막혀서 회사에 조금 늦게 도착했어요.",
    });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("축약형 -라고 해서 clause 이동 → FALSE (clause fail-closed)", () => {
    const pieces = ["경험이 많다고 해서", "성공하는 것은", "아니에요."];
    const res = judge({
      selectedOrder: ["성공하는 것은", "경험이 많다고 해서", "아니에요."],
      pieces,
      correctAnswer: "경험이 많다고 해서 성공하는 것은 아니에요.",
    });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("-에서 처소격 명사구 이동은 flexible 허용 (clause 오인 않함) → TRUE flexible", () => {
    const pieces = ["저는", "집에서", "공부해요."];
    const res = judge({
      selectedOrder: ["집에서", "저는", "공부해요."],
      pieces,
      correctAnswer: "저는 집에서 공부해요.",
    });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("flexible");
  });

  it("조각 내부 문자열 변경 → FALSE (multiset 위반)", () => {
    const pieces = ["저는", "학교에", "가요."];
    const res = judge({ selectedOrder: ["학교", "저는", "가요."], pieces, correctAnswer: "저는 학교에 가요." });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("동일 조각 중복 사용 → FALSE (multiset 위반)", () => {
    const pieces = ["저는", "학교에", "가요."];
    const res = judge({ selectedOrder: ["저는", "저는", "가요."], pieces, correctAnswer: "저는 학교에 가요." });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  // ===== 오탐 방지 (사고/달러 단일 명사) =====
  it("사고(-고) 단일 명사 조각은 clause로 오탐하지 않는다", () => {
    // pieces: 나는 / 사고 / 냈어요. → "사고"는 명사( accident ) → clause 아님 → flexible 허용 가능
    const pieces = ["나는", "사고", "냈어요."];
    const res = judge({ selectedOrder: ["사고", "나는", "냈어요."], pieces, correctAnswer: "나는 사고 냈어요." });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("flexible");
  });

  it("달러(-러) 단일 명사 조각은 clause로 오탐하지 않는다", () => {
    const pieces = ["이것은", "달러", "입니다."];
    const res = judge({ selectedOrder: ["달러", "이것은", "입니다."], pieces, correctAnswer: "이것은 달러 입니다." });
    expect(res.isCorrect).toBe(true);
    expect(res.matched_answer_type).toBe("flexible");
  });

  // ===== 회귀: 영어 / 다른 game_type / legacy 호출 =====
  it("I: 영어 sentence_order는 flexible 미적용 → 기존 판정 유지", () => {
    const pieces = ["I", "go", "to school."];
    const res = judge({
      selectedOrder: ["go", "I", "to school."],
      pieces,
      correctAnswer: "I go to school.",
      language: "english",
      gameType: "sentence_order",
    });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("J: gameType이 sentence_order가 아니면 flexible 미적용", () => {
    const pieces = ["신발을", "지금", "신어 보고 있어요."];
    const res = judge({
      selectedOrder: ["지금", "신발을", "신어 보고 있어요."],
      pieces,
      correctAnswer: "신발을 지금 신어 보고 있어요.",
      language: "korean",
      gameType: "typing",
    });
    expect(res.isCorrect).toBe(false);
    expect(res.matched_answer_type).toBe("none");
  });

  it("K: pieces/language/gameType 미전달(legacy)은 flexible 미적용 → 기존 판정과 동일", () => {
    // 정답 순서
    const exact = judgeSentenceOrder({ selectedOrder: ["신발을", "지금", "신어 보고 있어요."], correctAnswer: "신발을 지금 신어 보고 있어요." });
    expect(exact.isCorrect).toBe(true);
    expect(exact.matched_answer_type).toBe("primary");
    // 오답 순서 — legacy라면 flexible 없이 FALSE
    const wrong = judgeSentenceOrder({ selectedOrder: ["지금", "신발을", "신어 보고 있어요."], correctAnswer: "신발을 지금 신어 보고 있어요." });
    expect(wrong.isCorrect).toBe(false);
    expect(wrong.matched_answer_type).toBe("none");
  });

  it("빈 선택은 empty 오답", () => {
    const res = judgeSentenceOrder({ selectedOrder: [], correctAnswer: "저는 학교에 가요." });
    expect(res.isCorrect).toBe(false);
    expect(res.errorType).toBe("empty");
    expect(res.matched_answer_type).toBe("none");
  });
});