import { describe, expect, it } from "vitest";
import {
  parseCsvText,
  validateQuestionCsv,
} from "@/lib/questionCsvUtils";

const HEADERS = [
  "language_type", "level", "game_type", "usage_type", "question", "answer",
  "wrong1", "wrong2", "wrong3", "meaning", "pronunciation", "example",
  "example_translation", "hint", "file_name", "image_url", "is_active",
];

function makeCsv(question = "물", meaning = "water", pronunciation = "mul") {
  const row = [
    "korean", "beginner", "general_typing", "practice", question, question,
    "", "", "", meaning, pronunciation, "", "", "", "sample.csv", "", "true",
  ];
  return `\uFEFF${HEADERS.join(",")}\n${row.map((value) => /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value).join(",")}\n`;
}

describe("questionCsvUtils", () => {
  it("UTF-8 BOM과 17열 CSV를 읽는다", () => {
    const parsed = parseCsvText(makeCsv());
    expect(parsed.ok).toBe(true);
    expect(parsed.headers).toHaveLength(17);
    expect(parsed.rows).toHaveLength(1);
  });

  it("따옴표 안 쉼표와 이중 따옴표를 보존한다", () => {
    const parsed = parseCsvText(makeCsv('문장, "확인"'));
    expect(parsed.rows[0].question).toBe('문장, "확인"');
  });

  it("general_typing을 typing으로 변환해 검증한다", () => {
    const parsed = parseCsvText(makeCsv());
    const result = validateQuestionCsv(parsed, {
      gameType: "typing",
      language: "korean",
      difficulty: "beginner",
    });
    expect(result.ok).toBe(true);
    expect(result.rows[0].game_type).toBe("typing");
    expect(result.rows[0].usage_type).toBe("practice");
  });

  it("같은 파일 안 중복 문제를 차단한다", () => {
    const one = makeCsv().trimEnd();
    const duplicateRow = one.split("\n")[1];
    const parsed = parseCsvText(`${one}\n${duplicateRow}\n`);
    const result = validateQuestionCsv(parsed, {
      gameType: "typing",
      language: "korean",
      difficulty: "beginner",
    });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.message.includes("중복"))).toBe(true);
  });

  it("뜻과 발음은 값이 있을 때 정규화해서 유지한다", () => {
    const parsed = parseCsvText(makeCsv("학교", "school", "hakgyo"));
    const result = validateQuestionCsv(parsed, {
      gameType: "typing",
      language: "korean",
      difficulty: "beginner",
    });
    expect(result.rows[0].meaning).toBe("school");
    expect(result.rows[0].pronunciation).toBe("hakgyo");
  });

  // ===== tikitaka pronunciation 정책 (백엔드 importQuestionMaterial과 정책 일치) =====
  function makeTikitakaCsv(question, answer, wrong1, wrong2, wrong3, meaning, pronunciation = "", pronunciationSymbol = "") {
    const headers = [...HEADERS, "pronunciation_symbol"];
    const row = [
      "korean", "advanced", "tikitaka", "practice", question, answer,
      wrong1, wrong2, wrong3, meaning, pronunciation, "", "", "", "tikitaka.csv", "", "true", pronunciationSymbol,
    ];
    const esc = (v) => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v;
    return `\uFEFF${headers.map(esc).join(",")}\n${row.map(esc).join(",")}\n`;
  }

  it("A: tikitaka pronunciation 빈값은 VALID(초안 등록 허용)", () => {
    const parsed = parseCsvText(makeTikitakaCsv(
      "가: 처음 만난 사람에게 반말을 써도 될까요?\n나: ___",
      "처음에는 존댓말을 쓰세요.",
      "그냥 반말로 말하세요.",
      "상대방이 먼저 반말하면 따라 하세요.",
      "반말이 친근해 보이니까 괜찮아요.",
      "Use polite speech at first.",
      "", // pronunciation 빈값
    ));
    const result = validateQuestionCsv(parsed, { gameType: "tikitaka", language: "korean", difficulty: "advanced" });
    expect(result.ok).toBe(true);
    // pronunciation 빈값은 warning이지 error가 아님
    expect(result.errors.some((e) => /pronunciation/i.test(e.message))).toBe(false);
  });

  it("C: sentence_order pronunciation 빈값은 기존처럼 VALID", () => {
    const csv = `\uFEFF${HEADERS.join(",")}\nkorean,beginner,sentence_order,practice,"우유가 / 냉장고에 / 없어요.","냉장고에 우유가 없어요.",,,,"There is no milk in the fridge.",,,,"힌트","so.csv",,"true"\n`;
    const parsed = parseCsvText(csv);
    const result = validateQuestionCsv(parsed, { gameType: "sentence_order", language: "korean", difficulty: "beginner" });
    expect(result.ok).toBe(true);
    expect(result.errors.some((e) => /pronunciation/i.test(e.message))).toBe(false);
  });
});