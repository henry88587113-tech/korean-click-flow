import { describe, it, expect } from "vitest";
import { generateChoseongHint, CHOSEONG_COMPAT } from "@/lib/koreanHint";

describe("generateChoseongHint", () => {
  it("필수 기대값 30개가 정확히 일치한다", () => {
    const cases = [
      ["사과", "ㅅㄱ"],
      ["포도", "ㅍㄷ"],
      ["수박", "ㅅㅂ"],
      ["참외", "ㅊㅇ"],
      ["딸기", "ㄸㄱ"],
      ["바나나", "ㅂㄴㄴ"],
      ["복숭아", "ㅂㅅㅇ"],
      ["오렌지", "ㅇㄹㅈ"],
      ["레몬", "ㄹㅁ"],
      ["토마토", "ㅌㅁㅌ"],
      ["양파", "ㅇㅍ"],
      ["마늘", "ㅁㄴ"],
      ["오이", "ㅇㅇ"],
      ["우유", "ㅇㅇ"],
      ["김치", "ㄱㅊ"],
      ["떡볶이", "ㄸㅂㅇ"],
      ["비빔밥", "ㅂㅂㅂ"],
      ["아침밥", "ㅇㅊㅂ"],
      ["저녁밥", "ㅈㄴㅂ"],
      ["식용유", "ㅅㅇㅇ"],
      ["튀기다", "ㅌㄱㄷ"],
      ["미역국", "ㅁㅇㄱ"],
      ["붕어빵", "ㅂㅇㅃ"],
      ["설렁탕", "ㅅㄹㅌ"],
      ["육개장", "ㅇㄱㅈ"],
      ["김치찌개", "ㄱㅊㅉㄱ"],
      ["된장찌개", "ㄷㅈㅉㄱ"],
      ["감자탕", "ㄱㅈㅌ"],
      ["순댓국", "ㅅㄷㄱ"],
      ["햄버거", "ㅎㅂㄱ"],
    ];
    for (const [word, expected] of cases) {
      expect(generateChoseongHint(word)).toBe(expected);
    }
  });

  it("쌍자음 단어: ㄸ/ㅃ/ㅉ 초성을 사용한다", () => {
    expect(generateChoseongHint("딸기")).toBe("ㄸㄱ");
    expect(generateChoseongHint("빵")).toBe("ㅃ");
    expect(generateChoseongHint("떡볶이")).toBe("ㄸㅂㅇ");
    expect(generateChoseongHint("짜장면")).toBe("ㅉㅈㅁ");
  });

  it("모음 시작 단어: ㅇ 초성을 사용한다", () => {
    expect(generateChoseongHint("오렌지")).toBe("ㅇㄹㅈ");
    expect(generateChoseongHint("오이")).toBe("ㅇㅇ");
    expect(generateChoseongHint("우유")).toBe("ㅇㅇ");
    expect(generateChoseongHint("아침밥")).toBe("ㅇㅊㅂ");
  });

  it("받침 포함 단어: 종성을 무시하고 초성만 사용한다", () => {
    expect(generateChoseongHint("수박")).toBe("ㅅㅂ");
    expect(generateChoseongHint("김치")).toBe("ㄱㅊ");
    expect(generateChoseongHint("설렁탕")).toBe("ㅅㄹㅌ");
  });

  it("여러 음절 단어: 음절 수만큼 초성을 생성한다", () => {
    expect(generateChoseongHint("김치찌개")).toBe("ㄱㅊㅉㄱ");
    expect(generateChoseongHint("순댓국")).toBe("ㅅㄷㄱ");
    expect(generateChoseongHint("햄버거")).toBe("ㅎㅂㄱ");
  });

  it("공백·문장부호·라틴 문자는 제외한다", () => {
    expect(generateChoseongHint("된장 찌개")).toBe("ㄷㅈㅉㄱ");
    expect(generateChoseongHint("kimchi stew")).toBe("");
    expect(generateChoseongHint(" 떡국 ")).toBe("ㄸㄱ");
    expect(generateChoseongHint("")).toBe("");
    expect(generateChoseongHint(null)).toBe("");
    expect(generateChoseongHint(undefined)).toBe("");
  });

  it("V2 80개 전수: 생성 힌트는 호환 자모 초성만 포함하고 음절 수와 길이가 같다", () => {
    const answers = [
      "사과","포도","수박","참외","딸기","바나나","배","복숭아","귤","오렌지",
      "레몬","토마토","감자","고구마","당근","양파","마늘","오이","배추","상추",
      "버섯","계란","우유","물","밥","빵","국","김치","라면","떡",
      "불고기","떡볶이","비빔밥","아침밥","저녁밥","닭고기","아침죽","식용유","튀기다","감자칩",
      "맛보다","미역국","붕어빵","설렁탕","소고기","쇠고기","양고기","마시다","보리차","수제비",
      "오트밀","육개장","이유식","해파리","칼국수","간식","치킨","떡국","설탕","고기",
      "생선","소금","식사","점심","커피","곰탕","달걀","김치찌개","된장찌개","감자탕",
      "잡채","볶음밥","짜장면","만두","반찬","순댓국","샐러드","햄버거","피자","초밥",
    ];
    const compatSet = new Set(CHOSEONG_COMPAT);
    for (const answer of answers) {
      const hint = generateChoseongHint(answer);
      const syllableCount = [...answer].filter((ch) => {
        const cp = ch.codePointAt(0);
        return cp >= 0xac00 && cp <= 0xd7a3;
      }).length;
      expect(hint.length, `${answer} 힌트 길이`).toBe(syllableCount);
      expect(hint.length, `${answer} 빈 힌트`).toBeGreaterThan(0);
      for (const ch of hint) {
        expect(compatSet.has(ch), `${answer} 힌트에 비초성 문자 ${ch}`).toBe(true);
      }
    }
  });
});