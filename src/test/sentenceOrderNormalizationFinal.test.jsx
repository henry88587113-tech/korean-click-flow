import { describe, it, expect } from "vitest";
import {
  normalizeForJudge,
  judgeSentenceOrder,
  canBuildFromPieces,
  parsePiecesFromQuestion,
} from "@/lib/sentenceOrderUtils";
import {
  parseCsvText,
  validateQuestionCsv,
  QUESTION_CSV_HEADERS,
} from "@/lib/questionCsvUtils";

// Publish 전 최종 판정 정규화 점검 — 띄어쓰기·일반 문장부호 무시가
// 판정과 조각 검증 양쪽에서 동일하게 동작하는지 확인한다.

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

function validateSo(csv) {
  const parsed = parseCsvText(csv);
  return validateQuestionCsv(parsed, {
    gameType: "sentence_order",
    language: "korean",
    difficulty: "beginner",
  });
}

// ============================================================
// 1. 띄어쓰기 무시 판정
// ============================================================
describe("1. 띄어쓰기 무시 판정", () => {
  const ANSWER = "냉장고에 우유가 없어요.";

  it("1-1. 공백을 모두 제거한 답변도 정답", () => {
    expect(normalizeForJudge("냉장고에우유가없어요")).toBe(normalizeForJudge(ANSWER));
    const j = judgeSentenceOrder({
      selectedOrder: ["냉장고에", "우유가", "없어요."],
      correctAnswer: ANSWER,
    });
    expect(j.isCorrect).toBe(true);
  });

  it("1-2. 연속 공백 답변도 정답", () => {
    expect(normalizeForJudge("냉장고에  우유가   없어요.")).toBe(normalizeForJudge(ANSWER));
  });

  it("1-3. 앞뒤 공백 답변도 정답", () => {
    expect(normalizeForJudge(" 냉장고에 우유가 없어요. ")).toBe(normalizeForJudge(ANSWER));
  });

  it("1-4. 판정 비교 시 모든 일반 공백 차이를 무시한다", () => {
    expect(normalizeForJudge("냉장고에우유가없어요")).toBe("냉장고에우유가없어요");
    expect(normalizeForJudge("냉장고에 우유가 없어요.")).toBe("냉장고에우유가없어요");
    expect(normalizeForJudge("냉장고에  우유가   없어요.")).toBe("냉장고에우유가없어요");
  });
});

// ============================================================
// 2. 일반 문장부호 무시 판정
// ============================================================
describe("2. 일반 문장부호 무시 판정", () => {
  const ANSWER = "냉장고에 우유가 없어요.";

  it("2-1. 마침표 없는 답변도 정답", () => {
    expect(normalizeForJudge("냉장고에 우유가 없어요")).toBe(normalizeForJudge(ANSWER));
  });

  it("2-2. 느낌표 답변도 정답", () => {
    expect(normalizeForJudge("냉장고에 우유가 없어요!")).toBe(normalizeForJudge(ANSWER));
  });

  it("2-3. 물음표 답변도 정답", () => {
    expect(normalizeForJudge("냉장고에 우유가 없어요?")).toBe(normalizeForJudge(ANSWER));
  });

  it("2-4. 글자 누락은 오답", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["우유가", "없어요."],
      correctAnswer: ANSWER,
    });
    // 2조각만 선택 → 빈 정규화가 아니지만 answer와 다름 → 오답
    expect(j.isCorrect).toBe(false);
  });

  it("2-5. 글자 추가는 오답", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["냉장고에", "우유가", "많이", "없어요."],
      correctAnswer: ANSWER,
    });
    expect(j.isCorrect).toBe(false);
  });

  it("2-6. 오타(글자 변경)는 오답", () => {
    // "있어요." 가 "없어요." 로 바뀐 조각을 가정한 판정
    const j = judgeSentenceOrder({
      selectedOrder: ["냉장고에", "우유가", "있어요."],
      correctAnswer: ANSWER,
    });
    expect(j.isCorrect).toBe(false);
  });

  it("2-7. 어순 변경은 오답", () => {
    const j = judgeSentenceOrder({
      selectedOrder: ["없어요.", "우유가", "냉장고에"],
      correctAnswer: ANSWER,
    });
    expect(j.isCorrect).toBe(false);
  });
});

// ============================================================
// 3. 추가 인정 정답 판정
// ============================================================
describe("3. 추가 인정 정답 판정", () => {
  it("3-1. 예시 A — 네 가지 모두 정답", () => {
    const PIECES = ["우유가", "냉장고에", "없어요."];
    const ANSWER = "냉장고에 우유가 없어요.";
    const ACCEPTED = ["우유가 냉장고에 없어요."];
    expect(judgeSentenceOrder({ selectedOrder: ["냉장고에", "우유가", "없어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect).toBe(true);
    expect(judgeSentenceOrder({ selectedOrder: ["우유가", "냉장고에", "없어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect).toBe(true);
    // accepted answer 공백 제거·문장부호 변경도 동일 정규화 기준으로 정답
    expect(normalizeForJudge("우유가냉장고에없어요")).toBe(normalizeForJudge("우유가 냉장고에 없어요."));
    expect(normalizeForJudge("우유가 냉장고에 없어요!")).toBe(normalizeForJudge("우유가 냉장고에 없어요."));
  });

  it("3-2. 예시 B — 두 문장 모두 정답", () => {
    const PIECES = ["여기서", "멀어요.", "공항이"];
    const ANSWER = "공항이 여기서 멀어요.";
    const ACCEPTED = ["여기서 공항이 멀어요."];
    expect(judgeSentenceOrder({ selectedOrder: ["공항이", "여기서", "멀어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect).toBe(true);
    expect(judgeSentenceOrder({ selectedOrder: ["여기서", "공항이", "멀어요."], correctAnswer: ANSWER, acceptedAnswers: ACCEPTED }).isCorrect).toBe(true);
  });

  it("3-3. accepted answer의 공백 차이 정답", () => {
    const ANSWER = "공항이 여기서 멀어요.";
    const ACCEPTED = ["여기서 공항이 멀어요."];
    // accepted를 공백 없이 입력해도 정규화 기준 일치
    expect(normalizeForJudge("여기서공항이멀어요")).toBe(normalizeForJudge("여기서 공항이 멀어요."));
  });

  it("3-4. accepted answer의 문장부호 차이 정답", () => {
    const ACCEPTED = "여기서 공항이 멀어요.";
    expect(normalizeForJudge("여기서 공항이 멀어요!")).toBe(normalizeForJudge(ACCEPTED));
    expect(normalizeForJudge("여기서 공항이 멀어요")).toBe(normalizeForJudge(ACCEPTED));
  });
});

// ============================================================
// 4. accepted_answers 조각 검증 (canBuildFromPieces 동일 기준)
// ============================================================
describe("4. accepted_answers 조각 검증", () => {
  const PIECES = ["우유가", "냉장고에", "없어요."];

  it("4-1. 공백 제거 accepted answer도 조각 검증 통과", () => {
    expect(canBuildFromPieces(PIECES, "우유가냉장고에없어요")).toBe(true);
    expect(canBuildFromPieces(PIECES, "냉장고에우유가없어요")).toBe(true);
  });

  it("4-2. 문장부호 변경 accepted answer도 조각 검증 통과", () => {
    expect(canBuildFromPieces(PIECES, "우유가 냉장고에 없어요!")).toBe(true);
    expect(canBuildFromPieces(PIECES, "우유가 냉장고에 없어요")).toBe(true);
  });

  it("4-3. 원래 조각 글자 변경은 검증 오류", () => {
    expect(canBuildFromPieces(PIECES, "우유는 냉장고에 없어요.")).toBe(false);
  });

  it("4-4. 조각 누락은 검증 오류", () => {
    expect(canBuildFromPieces(PIECES, "냉장고에 우유가")).toBe(false);
  });

  it("4-5. 조각 추가는 검증 오류", () => {
    expect(canBuildFromPieces(PIECES, "우유가 냉장고에 정말 없어요.")).toBe(false);
  });

  it("4-6. 같은 조각 과다 사용은 검증 오류", () => {
    expect(canBuildFromPieces(PIECES, "우유가 우유가 냉장고에 없어요.")).toBe(false);
  });

  it("4-7. 원래 조각에 없는 단어 추가는 검증 오류", () => {
    expect(canBuildFromPieces(PIECES, "우유가 냉장고에 많이 없어요.")).toBe(false);
  });

  it("4-8. CSV accepted_answers 조각 검증도 동일 기준 사용 (공백 제거 통과)", () => {
    const result = validateSo(makeSoCsv({ accepted: "우유가냉장고에없어요" }));
    expect(result.ok).toBe(true);
  });

  it("4-9. CSV accepted_answers 조각 검증 — 문장부호 변경 통과", () => {
    const result = validateSo(makeSoCsv({ accepted: "우유가 냉장고에 없어요!" }));
    expect(result.ok).toBe(true);
  });

  it("4-10. CSV accepted_answers 조각 검증 — 글자 변경은 오류", () => {
    const result = validateSo(makeSoCsv({ accepted: "우유는 냉장고에 없어요." }));
    expect(result.ok).toBe(false);
  });
});

// ============================================================
// 5. 판정과 조각 검증 동일 기준 확인
// ============================================================
describe("5. 판정과 조각 검증 동일 기준", () => {
  it("5-1. judgeSentenceOrder와 canBuildFromPieces는 같은 normalizeForJudge를 사용한다", () => {
    const PIECES = ["우유가", "냉장고에", "없어요."];
    const ANSWER = "냉장고에 우유가 없어요.";
    const CANDIDATES = [
      "우유가 냉장고에 없어요.",
      "우유가냉장고에없어요",
      "우유가 냉장고에 없어요!",
      "우유가 냉장고에 없어요",
    ];
    for (const c of CANDIDATES) {
      const built = canBuildFromPieces(PIECES, c);
      const j = judgeSentenceOrder({
        selectedOrder: parsePiecesFromQuestion("우유가 / 냉장고에 / 없어요."),
        correctAnswer: ANSWER,
        acceptedAnswers: [c],
      });
      // 조각으로 만들 수 있으면 판정에서도 accepted 정답이어야 한다
      if (built) {
        expect(j.isCorrect).toBe(true);
      }
    }
  });

  it("5-2. 정규화는 한글 글자·순서를 변경하지 않는다", () => {
    expect(normalizeForJudge("냉장고에우유가없어요")).toBe("냉장고에우유가없어요");
    expect(normalizeForJudge("없어요우유가냉장고에")).toBe("없어요우유가냉장고에");
    // 순서가 다르면 정규화 결과도 다르다 → 오답 유지
    expect(normalizeForJudge("냉장고에우유가없어요")).not.toBe(normalizeForJudge("없어요우유가냉장고에"));
  });
});