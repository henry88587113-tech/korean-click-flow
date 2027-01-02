import { describe, expect, it } from "vitest";
import { mergeV5BeginnerLexicon } from "../../base44/shared/imageWordV5BeginnerLexicon";
import { normalizeImageWordTypingQuestion, resolveImageWordTarget } from "../lib/imageWordTypingUtils";
import ko from "../i18n/locales/ko.json";
import en from "../i18n/locales/en.json";

/**
 * 회귀 테스트 — 2027-01-02 학생 제보(Abigail Numanyo / 안애비):
 * "사진에서 보이는 물건을 입력해도 시스템이 오답 처리한다. 안내문은 사진에 보이는
 *  아무 물건이나 입력하라고 하는 것 같은데, 하나의 물건만 정답으로 친다."
 *
 * 원인:
 *  1) 안내문("이미지에 보이는 단어를 순서와 상관없이 하나씩 입력하세요")이 실제 목표(힌트 초성)를
 *     말하지 않아, 사진에 보이는 아무 낱말이나 정답이라고 오해하게 했다.
 *  2) 사진에 실제로 보이는데도 V5 보조 어휘집(pool)에 없는 낱말(직원·천장·벽·서랍·니트·바지 등)은
 *     오답 처리됐다.
 * 수리:
 *  - 안내문을 목표(힌트 초성) 중심으로 명확히 하고,
 *  - scene facts 에 근거해 빠진 가시 사물을 이미지별로 보강하고,
 *  - 공백·대소문자 차이("휴대 전화"↔"휴대전화", "tv"↔"TV")만 흡수하도록 매칭을 정리했다.
 *
 * 사진에 없는 엉뚱한 단어는 여전히 오답이어야 한다.
 */

function merged(key) {
  return mergeV5BeginnerLexicon(key, [], {});
}

describe("학생 제보 수리 — 사진에 보이는 여러 사물이 정답으로 인정된다", () => {
  it("IMG_042 병원: 직원·천장·벽·서랍·스탠드·도시 correct", () => {
    const m = merged("IMG_042");
    for (const w of ["직원", "천장", "벽", "벽면", "서랍", "스탠드", "도시", "데스크"]) {
      expect(resolveImageWordTarget(w, m.words, m.aliases, []).reason, w).toBe("correct");
    }
    // 기존 정답 유지
    for (const w of ["병원", "의사", "간호사", "환자", "휠체어", "침대", "태블릿", "안내데스크", "테이블"]) {
      expect(resolveImageWordTarget(w, m.words, m.aliases, []).reason, w).toBe("correct");
    }
    // 사진에 없는 단어는 오답 유지
    for (const w of ["호랑이", "냉장고", "비행기"]) {
      expect(resolveImageWordTarget(w, m.words, m.aliases, []).reason, w).toBe("wrong");
    }
  });

  it("IMG_028 거실: 니트·바지·상의·티셔츠 correct, 냉장고는 wrong", () => {
    const m = merged("IMG_028");
    for (const w of ["니트", "바지", "상의", "티셔츠", "소파", "리모컨", "텔레비전"]) {
      expect(resolveImageWordTarget(w, m.words, m.aliases, []).reason, w).toBe("correct");
    }
    expect(resolveImageWordTarget("냉장고", m.words, m.aliases, []).reason).toBe("wrong");
  });

  it("IMG_022 식당: 천장·주방 correct, 호랑이 wrong", () => {
    const m = merged("IMG_022");
    for (const w of ["천장", "주방", "김치", "메뉴판", "젓가락", "물컵"]) {
      expect(resolveImageWordTarget(w, m.words, m.aliases, []).reason, w).toBe("correct");
    }
    expect(resolveImageWordTarget("호랑이", m.words, m.aliases, []).reason).toBe("wrong");
  });

  it("IMG_047 공항: 제복·종이·사진·식물·바지 correct", () => {
    const m = merged("IMG_047");
    for (const w of ["제복", "종이", "사진", "식물", "바지", "청바지", "비행기", "캐리어", "직원"]) {
      expect(resolveImageWordTarget(w, m.words, m.aliases, []).reason, w).toBe("correct");
    }
  });

  it("IMG_039 백화점: 상의·병·천장·전구·바닥·진열대 correct", () => {
    const m = merged("IMG_039");
    for (const w of ["상의", "병", "천장", "전구", "바닥", "진열대", "에스컬레이터", "화장품"]) {
      expect(resolveImageWordTarget(w, m.words, m.aliases, []).reason, w).toBe("correct");
    }
  });

  it("보강 어휘는 그 이미지 전용 — 다른 이미지에서는 여전히 wrong", () => {
    // 직원·천장은 IMG_042 보강 → IMG_016(공원)에서는 wrong
    const m16 = merged("IMG_016");
    expect(resolveImageWordTarget("직원", m16.words, m16.aliases, []).reason).toBe("wrong");
    expect(resolveImageWordTarget("천장", m16.words, m16.aliases, []).reason).toBe("wrong");
    // 서랍은 IMG_042 전용 → IMG_001(은행)에서 wrong
    const m1 = merged("IMG_001");
    expect(resolveImageWordTarget("서랍", m1.words, m1.aliases, []).reason).toBe("wrong");
    // 니트는 IMG_028 보강 → IMG_016에서 wrong
    expect(resolveImageWordTarget("니트", m16.words, m16.aliases, []).reason).toBe("wrong");
  });
});

describe("학생 제보 수리 — 표기 차이 흡수 (공백·대소문자)", () => {
  it("공백 차이: '휴대 전화' ↔ '휴대전화' 둘 다 correct (IMG_001)", () => {
    const m = merged("IMG_001");
    expect(resolveImageWordTarget("휴대전화", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("휴대 전화", m.words, m.aliases, []).reason).toBe("correct");
    // 같은 개념은 중복 점수 없음
    expect(resolveImageWordTarget("휴대 전화", m.words, m.aliases, ["휴대전화"]).reason).toBe("duplicate");
  });

  it("대소문자 차이: 'tv' 소문자도 TV 로 인정 (IMG_028)", () => {
    const m = merged("IMG_028");
    expect(resolveImageWordTarget("TV", m.words, m.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("tv", m.words, m.aliases, []).reason).toBe("correct");
  });

  it("오타는 그대로 오답: '횡당보도'·'호랑이'", () => {
    const m = merged("IMG_015");
    expect(resolveImageWordTarget("횡당보도", m.words, m.aliases, []).reason).toBe("wrong");
    expect(resolveImageWordTarget("호랑이", m.words, m.aliases, []).reason).toBe("wrong");
  });
});

describe("학생 제보 수리 — 안내문이 실제 규칙(목표=힌트 초성)을 알려 준다", () => {
  it("ko/en 안내문에 힌트(목표 단어) 안내가 들어간다", () => {
    expect(ko.p2.run.iwInstruction).toContain("힌트");
    expect(ko.p2.run.iwInstruction).toContain("목표 단어");
    expect(en.p2.run.iwInstruction.toLowerCase()).toContain("hint");
    expect(en.p2.run.iwInstruction.toLowerCase()).toContain("target words");
  });

  it("안내문이 '사진에 보이는 아무 단어'로 오해하게 하지 않는다", () => {
    expect(ko.p2.run.iwInstruction).not.toContain("이미지에 보이는 단어를 순서와 상관없이");
    expect(en.p2.run.iwInstruction).not.toContain("Type the words in the image");
  });
});

describe("학생 제보 수리 — 실제 V5 문제 정규화 후에도 동일하게 동작", () => {
  const DB_IMG_042 = {
    question_code: "iwt_v5_beginner_IMG_042",
    revision: 1,
    game_type: "image_word_typing",
    source_batch_code: "IMAGE_WORD_TYPING_V5_BEGINNER_20260809",
    common_image_key: "IMG_042",
    image_url: "https://example.com/42.png",
    target_word_count: 4,
    words: ["휠체어", "침대", "의자", "화분", "남성", "여성", "가운", "태블릿", "카트", "모니터", "링거", "커튼", "탁자", "액자", "건물"],
    aliases: { 휠체어: ["바퀴 의자"], 침대: ["병원 침대"], 의자: ["벤치"], 화분: ["식물"] },
    time_limit: 60,
  };

  it("normalize 후 직원/벽 correct, 호랑이 wrong, 목표 개수 4 유지", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_042);
    expect(q).not.toBeNull();
    expect(q.target_word_count).toBe(4);
    for (const w of ["직원", "벽", "천장", "휠체어", "의사"]) {
      expect(resolveImageWordTarget(w, q.words, q.aliases, []).reason, w).toBe("correct");
    }
    expect(resolveImageWordTarget("호랑이", q.words, q.aliases, []).reason).toBe("wrong");
  });
});
