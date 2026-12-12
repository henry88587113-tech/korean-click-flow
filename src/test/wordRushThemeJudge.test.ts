import { describe, expect, it } from "vitest";
import {
  judgeFoodTheme,
  judgeFoodThemeDetailed,
} from "../../base44/shared/wordRushThemeJudge.ts";
import { getVerifiedDictionaryLookupCandidates } from "../../base44/shared/wordRushDictionaryAliases.ts";

function match(word: string, definition: string) {
  return {
    target_code: `${word}-1`,
    word,
    normalized_word: word,
    pos: "명사",
    origin: "",
    type: "일반어",
    category: "",
    senses: [
      {
        definition,
        sense_order: 1,
        type: "일반어",
        category: "",
        examples: [],
      },
    ],
  };
}

describe("word rush 음식 테마 판정", () => {
  it.each([
    ["김치찌개", "김치와 돼지고기 따위를 넣고 끓인 찌개."],
    ["감자탕", "돼지의 등뼈와 감자, 우거지 따위를 넣고 끓인 탕."],
    ["순댓국", "순대를 넣고 끓인 국."],
    ["소주", "곡주나 고구마주 따위를 달여서 얻는 증류식 술."],
    ["잡채", "채소와 고기를 볶은 뒤 삶은 당면과 함께 무친 음식."],
    ["짜장면", "춘장에 고기와 채소를 볶아 만든 양념을 국수에 비벼 먹는 음식."],
    ["볶음밥", "밥에 고기나 채소 따위를 넣고 볶은 음식."],
    ["반찬", "밥에 곁들여 먹는 음식."],
    ["육개장", "쇠고기와 파 따위를 넣고 매운 양념으로 끓인 국."],
    ["떡볶이", "가래떡과 양념을 함께 볶거나 끓여 만든 음식."],
  ])("%s를 음식으로 인정한다", (word, definition) => {
    expect(judgeFoodTheme([match(word, definition)])).toBe("theme_accepted");
  });

  it.each([
    ["컴퓨터", "전자 회로를 이용하여 자료를 자동으로 처리하는 기계."],
    ["자동차", "원동기를 장치하여 도로 위를 달리는 차."],
    ["선물", "남에게 인사나 정을 나타내는 뜻으로 주는 물건."],
  ])("%s를 다른 테마로 판정한다", (word, definition) => {
    expect(judgeFoodTheme([match(word, definition)])).toBe("theme_rejected");
  });

  it("동음이의어 중 음식 뜻이 하나라도 있으면 인정한다", () => {
    const matches = [
      match("소주", "작은 배."),
      match("소주", "곡주 따위를 달여서 얻는 증류식 술."),
    ];
    const decision = judgeFoodThemeDetailed(matches);
    expect(decision.verdict).toBe("theme_accepted");
    expect(["high", "medium"]).toContain(decision.confidence);
  });

  it("뜻풀이가 없으면 보수적으로 추가 확인으로 남긴다", () => {
    const noSense = { ...match("가상단어", ""), senses: [] };
    expect(judgeFoodTheme([noSense])).toBe("theme_uncertain");
  });
});

describe("word rush 검증된 사전 별칭", () => {
  it("순대국 검색 시 순댓국을 두 번째 후보로 사용한다", () => {
    expect(getVerifiedDictionaryLookupCandidates("순대국")).toEqual(["순대국", "순댓국"]);
  });

  it("김취를 김치로 임의 교정하지 않는다", () => {
    expect(getVerifiedDictionaryLookupCandidates("김취")).toEqual(["김취"]);
  });
});

function multiSenseMatch(word: string, definitions: string[]) {
  return {
    target_code: `${word}-1`,
    word,
    normalized_word: word,
    pos: "명사",
    origin: "",
    type: "일반어",
    category: "",
    senses: definitions.map((definition, i) => ({
      definition,
      sense_order: i + 1,
      type: "일반어",
      category: "",
      examples: [],
    })),
  };
}

describe("word rush 음식 테마 경계 단어(실제 사전 정의)", () => {
  it.each([
    [
      "선물",
      [
        "과일, 푸성귀, 해산물 따위에서 그 해의 맨 처음에 나는 것.",
        "장래의 일정한 시기에 현품을 넘겨준다는 조건으로 매매 계약을 하는 거래 종목.",
        "남에게 어떤 물건 따위를 선사함. 또는 그 물건.",
      ],
    ],
    [
      "그릇",
      [
        "음식이나 물건 따위를 담는 기구를 통틀어 이르는 말. 세는 단위는 개, 벌, 접 따위가 있다.",
        "어떤 일이 사리에 맞지 아니하게.",
      ],
    ],
    ["냄비", ["음식을 끓이거나 삶는 데 쓰는 용구의 하나. 보통 증보다는 운두가 낮고 뚜껑과 손잡이가 있다."]],
    ["식탁", ["음식을 차려 놓고 둘러앉아 먹게 만든 탁자."]],
    [
      "숟가락",
      [
        "밥이나 국물 따위를 떠먹는 기구. 은·백통·놋쇠 따위로 만들며, 생김새는 우묵하고 길둥근 바닥에 자루가 달려 있다.",
      ],
    ],
    ["요리사", ["요리를 전문으로 하는 사람."]],
    [
      "첫물",
      [
        "그해에 처음으로 나는 홍수.",
        "옷을 새로 지어 입고 처음으로 빨 때까지의 동안.",
        "→ 뗀물.",
      ],
    ],
  ])("%s를 음식이 아닌 것으로 판정한다(예시 음식 단어는 인정하지 않는다)", (word, defs) => {
    expect(judgeFoodTheme([multiSenseMatch(word, defs)])).toBe("theme_rejected");
  });

  it("햇과일은 음식으로 인정한다", () => {
    expect(judgeFoodTheme([multiSenseMatch("햇과일", ["당해에 새로 난 과일."])])).toBe("theme_accepted");
  });
});