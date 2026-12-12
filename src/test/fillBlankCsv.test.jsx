import { describe, expect, it } from "vitest";
import {
  parseCsvText,
  validateQuestionCsv,
  QUESTION_CSV_GAME_OPTIONS,
  QUESTION_CSV_DIFFICULTY_OPTIONS,
} from "@/lib/questionCsvUtils";

const HEADERS = [
  "language_type", "level", "game_type", "usage_type", "question", "answer",
  "wrong1", "wrong2", "wrong3", "meaning", "pronunciation", "example",
  "example_translation", "hint", "file_name", "image_url", "is_active",
];

function makeFillBlankCsv(rows) {
  const escape = (value) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const body = rows.map((row) => row.map(escape).join(",")).join("\n");
  return `\uFEFF${HEADERS.join(",")}\n${body}\n`;
}

const baseRow = (overrides = {}) => [
  overrides.language_type ?? "korean",
  overrides.level ?? "beginner",
  overrides.game_type ?? "fill_blank",
  overrides.usage_type ?? "practice",
  overrides.question ?? "저는 ___ 학교에 가요.",
  overrides.answer ?? "매일",
  overrides.wrong1 ?? "가끔",
  overrides.wrong2 ?? "전혀",
  overrides.wrong3 ?? "다시",
  overrides.meaning ?? "I go to school every day.",
  overrides.pronunciation ?? "",
  overrides.example ?? "",
  overrides.example_translation ?? "",
  overrides.hint ?? "",
  overrides.file_name ?? "sample.csv",
  overrides.image_url ?? "",
  overrides.is_active ?? "true",
];

const META = (difficulty = "beginner") => ({
  gameType: "fill_blank",
  language: "korean",
  difficulty,
});

describe("빈칸 채우기 CSV 업로드", () => {
  it("1. 드롭다운에 빈칸 채우기(fill_blank) 옵션이 존재한다", () => {
    expect(QUESTION_CSV_GAME_OPTIONS.some((o) => o.value === "fill_blank" && o.label === "빈칸 채우기")).toBe(true);
  });

  it("2. 한국어 초·중·고급 난이도 옵션이 모두 존재한다", () => {
    const values = QUESTION_CSV_DIFFICULTY_OPTIONS.map((o) => o.value);
    expect(values).toEqual(["beginner", "intermediate", "advanced"]);
  });

  it("3. 정상 fill_blank CSV는 검증을 통과한다", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow()]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(true);
    expect(result.rows[0].game_type).toBe("fill_blank");
  });

  it("4. question과 answer가 같으면 차단한다", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow({ question: "매일", answer: "매일" })]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("같으면 안 됩니다"))).toBe(true);
  });

  it("5. wrong 선택지 3개가 모두 없으면 차단한다", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow({ wrong1: "", wrong2: "", wrong3: "" })]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("오답 선택지 3개가 모두 필요"))).toBe(true);
  });

  it("6. 오답이 정답과 같으면 차단한다", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow({ wrong1: "매일" })]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("오답 선택지가 정답과 같습니다"))).toBe(true);
  });

  it("7. 게임 선택(fill_blank)과 CSV game_type이 다르면 차단한다 (typing 선택 + fill_blank CSV)", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow()]));
    const result = validateQuestionCsv(parsed, { gameType: "typing", language: "korean", difficulty: "beginner" });
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("선택한 게임") && e.message.includes("fill_blank"))).toBe(true);
  });

  it("8. 한국어 중급·고급 선택으로도 검증 통과한다", () => {
    for (const level of ["intermediate", "advanced"]) {
      const parsed = parseCsvText(makeFillBlankCsv([baseRow({ level })]));
      const result = validateQuestionCsv(parsed, META(level));
      expect(result.ok).toBe(true);
    }
  });

  it("9. fill_blank는 영어 전용 게임 옵션에 노출되지 않는다 (영어 게임 코드 미존재)", () => {
    expect(QUESTION_CSV_GAME_OPTIONS.some((o) => o.value === "english_fill_blank")).toBe(false);
  });

  it("10. 기존 타이핑 업로드 검증이 유지된다 (general_typing → typing)", () => {
    const typingRow = ["korean", "beginner", "general_typing", "practice", "물", "물", "", "", "", "water", "mul", "", "", "", "sample.csv", "", "true"];
    const parsed = parseCsvText(makeFillBlankCsv([typingRow]));
    const result = validateQuestionCsv(parsed, { gameType: "typing", language: "korean", difficulty: "beginner" });
    expect(result.ok).toBe(true);
    expect(result.rows[0].game_type).toBe("typing");
  });

  it("11. 오답 선택지끼리 서로 같으면 차단한다", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow({ wrong1: "가끔", wrong2: "가끔", wrong3: "다시" })]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("오답 선택지끼리 서로 같습니다"))).toBe(true);
  });

  it("12. 문장 중간 빈칸은 검증을 통과한다", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow({ question: "목이 말라요. ___ 마셔요.", answer: "물을" })]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(true);
  });

  it("13. 문장 끝 빈칸은 검증을 통과한다", () => {
    const parsed = parseCsvText(makeFillBlankCsv([baseRow({ question: "물을 ___.", answer: "마셔요" })]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(true);
  });

  it("14. 빈칸 위치가 임의로 변경되지 않고 wrong1~3이 그대로 보존된다", () => {
    const middle = "목이 말라요. ___ 마셔요.";
    const end = "물을 ___.";
    const parsed = parseCsvText(makeFillBlankCsv([
      baseRow({ question: middle, answer: "물을", wrong1: "가끔", wrong2: "전혀", wrong3: "다시" }),
      baseRow({ question: end, answer: "마셔요", wrong1: "먹어요", wrong2: "사요", wrong3: "봐요" }),
    ]));
    const result = validateQuestionCsv(parsed, META("beginner"));
    expect(result.ok).toBe(true);
    expect(result.rows[0].question).toBe(middle);
    expect(result.rows[1].question).toBe(end);
    expect(result.rows[0].wrong1).toBe("가끔");
    expect(result.rows[0].wrong2).toBe("전혀");
    expect(result.rows[0].wrong3).toBe("다시");
    expect(result.rows[1].wrong1).toBe("먹어요");
    expect(result.rows[1].wrong2).toBe("사요");
    expect(result.rows[1].wrong3).toBe("봐요");
  });
});