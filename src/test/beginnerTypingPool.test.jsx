import { describe, it, expect } from "vitest";
import {
  buildBeginnerTypingPool,
  toTypingPoolQuestion,
  dedupePoolQuestions,
  normalizeSentenceKey,
} from "@/lib/beginnerTypingPool";

// shared 모듈의 클라이언트 호환 re-export (src/lib/beginnerTypingPool.js) 경로 사용.
// 해당 파일이 없으면 base44/shared/beginnerTypingPool.ts 를 직접 가리키는 re-export가 필요.

function makeTypingRecord(overrides = {}) {
  return {
    question_code: "typing_korean_beginner_0001",
    revision: 1,
    game_type: "typing",
    source_batch_code: "typing_korean_beginner_batch_v1",
    sentence: "안녕하세요.",
    meaning: "hello",
    pronunciation: "안녕하세요",
    pronunciation_symbol: "",
    ...overrides,
  };
}

function makeVerbRecord(overrides = {}) {
  return {
    question_code: "verb_korean_beginner_0001",
    revision: 1,
    game_type: "verb_typing",
    source_batch_code: "verb_korean_beginner_batch_v1",
    sentence: "공부합니다.",
    meaning: "study",
    pronunciation: "공부합니다",
    pronunciation_symbol: "",
    ...overrides,
  };
}

describe("초급 타이핑 통합 문제은행 풀", () => {
  it("일반 단어 배치와 동사 배치가 통합 풀에 함께 포함된다", () => {
    const typing = [makeTypingRecord({ sentence: "물." })];
    const verb = [makeVerbRecord({ sentence: "공부합니다." })];
    const pool = buildBeginnerTypingPool(typing, verb);
    expect(pool).toHaveLength(2);
    const sentences = pool.map((q) => q.sentence).sort();
    expect(sentences).toEqual(["공부합니다.", "물."]);
  });

  it("통합 풀의 모든 문제 game_type은 typing으로 정규화된다", () => {
    const typing = [makeTypingRecord({ sentence: "물." })];
    const verb = [makeVerbRecord({ sentence: "공부합니다." })];
    const pool = buildBeginnerTypingPool(typing, verb);
    for (const q of pool) {
      expect(q.game_type).toBe("typing");
    }
  });

  it("일반 문제는 question_category=general, 동사 문제는 question_category=verb", () => {
    const typing = [makeTypingRecord({ sentence: "물." })];
    const verb = [makeVerbRecord({ sentence: "공부합니다." })];
    const pool = buildBeginnerTypingPool(typing, verb);
    const general = pool.find((q) => q.sentence === "물.");
    const verbQ = pool.find((q) => q.sentence === "공부합니다.");
    expect(general.question_category).toBe("general");
    expect(verbQ.question_category).toBe("verb");
  });

  it("정규화된 문장 기준으로 중복 문제가 제거된다 (출처가 달라도 같은 문장이면 1건)", () => {
    const typing = [makeTypingRecord({ sentence: "안녕하세요." })];
    const verb = [makeVerbRecord({ sentence: "안녕하세요." })];
    const pool = buildBeginnerTypingPool(typing, verb);
    expect(pool).toHaveLength(1);
  });

  it("공백·문장부호만 다른 문장도 중복으로 처리된다", () => {
    const typing = [makeTypingRecord({ sentence: "안녕 하세요." })];
    const verb = [makeVerbRecord({ sentence: "안녕하세요!" })];
    const pool = buildBeginnerTypingPool(typing, verb);
    expect(pool).toHaveLength(1);
  });

  it("source_batch_code와 question_code가 보존된다", () => {
    const typing = [makeTypingRecord({
      question_code: "typing_korean_beginner_0042",
      source_batch_code: "typing_korean_beginner_batch_v3",
      sentence: "물.",
    })];
    const verb = [makeVerbRecord({
      question_code: "verb_korean_beginner_0017",
      source_batch_code: "verb_korean_beginner_batch_v2",
      sentence: "공부합니다.",
    })];
    const pool = buildBeginnerTypingPool(typing, verb);
    const t = pool.find((q) => q.sentence === "물.");
    const v = pool.find((q) => q.sentence === "공부합니다.");
    expect(t.question_code).toBe("typing_korean_beginner_0042");
    expect(t.source_batch_code).toBe("typing_korean_beginner_batch_v3");
    expect(v.question_code).toBe("verb_korean_beginner_0017");
    expect(v.source_batch_code).toBe("verb_korean_beginner_batch_v2");
  });

  it("동사 문제만 있어도 모두 game_type=typing으로 정규화된다", () => {
    const verb = [
      makeVerbRecord({ sentence: "공부합니다." }),
      makeVerbRecord({ sentence: "먹습니다.", question_code: "verb_korean_beginner_0002" }),
    ];
    const pool = buildBeginnerTypingPool([], verb);
    expect(pool).toHaveLength(2);
    for (const q of pool) {
      expect(q.game_type).toBe("typing");
      expect(q.question_category).toBe("verb");
    }
  });

  it("일반 문제만 있어도 통합 풀이 정상 구성된다", () => {
    const typing = [
      makeTypingRecord({ sentence: "물." }),
      makeTypingRecord({ sentence: "밥.", question_code: "typing_korean_beginner_0002" }),
    ];
    const pool = buildBeginnerTypingPool(typing, []);
    expect(pool).toHaveLength(2);
    for (const q of pool) {
      expect(q.question_category).toBe("general");
    }
  });

  it("빈 입력에 대해 빈 풀을 반환한다", () => {
    expect(buildBeginnerTypingPool([], [])).toEqual([]);
  });

  it("통합 활성 문제가 10개 미만이면 풀 길이가 10 미만이다 (시작 차단 조건)", () => {
    const typing = Array.from({ length: 3 }, (_, i) =>
      makeTypingRecord({ sentence: `일반${i + 1}.`, question_code: `typing_korean_beginner_${String(i + 1).padStart(4, "0")}` })
    );
    const verb = Array.from({ length: 3 }, (_, i) =>
      makeVerbRecord({ sentence: `동사${i + 1}.`, question_code: `verb_korean_beginner_${String(i + 1).padStart(4, "0")}` })
    );
    const pool = buildBeginnerTypingPool(typing, verb);
    expect(pool.length).toBe(6);
    expect(pool.length).toBeLessThan(10);
  });

  it("통합 활성 문제가 10개 이상이면 풀 길이가 10 이상이다", () => {
    const typing = Array.from({ length: 6 }, (_, i) =>
      makeTypingRecord({ sentence: `일반문제${i + 1}.`, question_code: `typing_korean_beginner_${String(i + 1).padStart(4, "0")}` })
    );
    const verb = Array.from({ length: 6 }, (_, i) =>
      makeVerbRecord({ sentence: `동사문제${i + 1}.`, question_code: `verb_korean_beginner_${String(i + 1).padStart(4, "0")}` })
    );
    const pool = buildBeginnerTypingPool(typing, verb);
    expect(pool.length).toBeGreaterThanOrEqual(10);
  });

  it("normalizeSentenceKey가 공백·문장부호를 제거한다", () => {
    expect(normalizeSentenceKey("안녕 하세요!")).toBe("안녕하세요");
    expect(normalizeSentenceKey("안녕하세요.")).toBe("안녕하세요");
  });

  it("toTypingPoolQuestion이 game_type을 typing으로 고정한다", () => {
    const verbQ = toTypingPoolQuestion(makeVerbRecord({ sentence: "공부합니다." }));
    expect(verbQ.game_type).toBe("typing");
    expect(verbQ.question_category).toBe("verb");
    const genQ = toTypingPoolQuestion(makeTypingRecord({ sentence: "물." }));
    expect(genQ.game_type).toBe("typing");
    expect(genQ.question_category).toBe("general");
  });

  it("dedupePoolQuestions가 빈 문장을 제외한다", () => {
    const records = [
      toTypingPoolQuestion(makeTypingRecord({ sentence: "" })),
      toTypingPoolQuestion(makeTypingRecord({ sentence: "물." })),
    ];
    const pool = dedupePoolQuestions(records);
    expect(pool).toHaveLength(1);
  });
});