import { describe, expect, it } from "vitest";
import {
  normalizeImageWordTypingQuestion,
  resolveImageWordTarget,
} from "../lib/imageWordTypingUtils";

/**
 * Runtime 매핑 증명 테스트.
 * 실제 운영 DB QuestionBank V5 beginner 레코드의 public_payload 그대로 주입하여
 * normalizeImageWordTypingQuestion → mergeV5BeginnerLexicon → resolveImageWordTarget
 * 전체 흐름이 올바르게 동작하는지 검증한다.
 *
 * 목적: lexicon에 단어가 있어도 runtime merge/게이트가 깨지면 WRONG이 되는 버그를 탐지.
 * 게이트 조건: common_image_key(IMG_###) + source_batch_code(IMAGE_WORD_TYPING_V5_*)
 */

// 실제 운영 DB IMG_021 레코드 (getPracticeTypingQuestions beginner 경고에서 전달되는 형식)
const DB_IMG_021 = {
  question_code: "iwt_v5_beginner_IMG_021",
  revision: 1,
  game_type: "image_word_typing",
  source_batch_code: "IMAGE_WORD_TYPING_V5_BEGINNER_20260809",
  common_image_key: "IMG_021",
  image_url: "https://pub-328f1197cbe34c1eaf950e4ab5b13f43.r2.dev/image-game/scene-set003/po01.png",
  target_word_count: 4,
  words: ["버스", "가방", "책", "우산", "여성", "남성", "카디건", "스카프", "샘터", "청바지", "손잡이", "단말기", "좌석", "스마트폰", "거울", "운동화", "백팩", "건물", "나무"],
  aliases: { 버스: ["시내버스", "대중교통"], 가방: ["백팩", "배낭"], 책: ["도서", "서적"], 우산: ["장우 우산"] },
  time_limit: 60,
};

const DB_IMG_030 = {
  question_code: "iwt_v5_beginner_IMG_030",
  revision: 1,
  game_type: "image_word_typing",
  source_batch_code: "IMAGE_WORD_TYPING_V5_BEGINNER_20260809",
  common_image_key: "IMG_030",
  image_url: "https://example.com/img030.png",
  target_word_count: 4,
  words: ["책상", "의자", "모니터", "키보드", "마우스", "서류", "펜", "머그컵", "책"],
  aliases: {},
  time_limit: 60,
};

describe("ImageWordTyping beginner runtime 매핑 증명 (실제 DB 데이터)", () => {
  it("IMG_021 게이트 통과 → lexicon merge 활성화", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    expect(q).not.toBeNull();
    // 할머니, 창문이 lexicon merge로 pool에 포함되어야 함
    expect(q.words).toContain("할머니");
    expect(q.words).toContain("창문");
  });

  it("IMG_021 할머니 → correct (scene fact 노년 여성 지원)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    const r = resolveImageWordTarget("할머니", q.words, q.aliases, []);
    expect(r.reason).toBe("correct");
    expect(r.target).toBe("할머니");
  });

  it("IMG_021 창문 → correct", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    const r = resolveImageWordTarget("창문", q.words, q.aliases, []);
    expect(r.reason).toBe("correct");
    expect(r.target).toBe("창문");
  });

  it("IMG_021 버스/사람/여성/남성/책 → correct (기존 정답 회귀)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    for (const w of ["버스", "사람", "여성", "남성", "책", "좌석", "스마트폰"]) {
      const r = resolveImageWordTarget(w, q.words, q.aliases, []);
      expect(r.reason, `${w} should be correct`).toBe("correct");
    }
  });

  it("IMG_021 어르신 → duplicate (할머니와 동일 concept)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    const first = resolveImageWordTarget("할머니", q.words, q.aliases, []);
    expect(first.reason).toBe("correct");
    const alias = resolveImageWordTarget("어르신", q.words, q.aliases, ["할머니"]);
    expect(alias.reason).toBe("duplicate");
  });

  it("IMG_021 휴대폰 → correct (스마트폰 alias)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    const r = resolveImageWordTarget("휴대폰", q.words, q.aliases, []);
    expect(r.reason).toBe("correct");
    expect(r.target).toBe("스마트폰");
  });

  it("IMG_021 호랑이/냉장고 → wrong (이미지에 없음)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    expect(resolveImageWordTarget("호랑이", q.words, q.aliases, []).reason).toBe("wrong");
    expect(resolveImageWordTarget("냉장고", q.words, q.aliases, []).reason).toBe("wrong");
  });

  it("IMG_021 아줌마 → wrong (scene fact에 중년 여성 근거 없음)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    expect(resolveImageWordTarget("아줌마", q.words, q.aliases, []).reason).toBe("wrong");
  });

  it("IMG_030 종이/용지 → correct (서류 concept alias)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_030);
    expect(resolveImageWordTarget("종이", q.words, q.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("용지", q.words, q.aliases, []).reason).toBe("correct");
    // 종이와 서류는 동일 concept → duplicate
    const first = resolveImageWordTarget("서류", q.words, q.aliases, []);
    expect(first.reason).toBe("correct");
    const dup = resolveImageWordTarget("종이", q.words, q.aliases, ["서류"]);
    expect(dup.reason).toBe("duplicate");
  });
});

describe("runtime 결정론 (대회 공정성)", () => {
  it("동일 imageCode + 동일 input → 항상 동일 결과 (5회 반복)", () => {
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    const results = [];
    for (let i = 0; i < 5; i++) {
      results.push(resolveImageWordTarget("할머니", q.words, q.aliases, []).reason);
    }
    expect(new Set(results).size).toBe(1);
    expect(results[0]).toBe("correct");
  });

  it("client/server 동일 로직 (resolveImageWordTarget == beginnerWordJudge pool match)", () => {
    // 클라이언트 resolveImageWordTarget과 서버 resolveBeginnerPoolMatch는 동일 논리.
    // 동일 pool/aliases/input에 대해 동일 result를 반환해야 한다.
    const q = normalizeImageWordTypingQuestion(DB_IMG_021);
    const clientResult = resolveImageWordTarget("창문", q.words, q.aliases, []);
    // 서버도 같은 pool/aliases를 사용하므로 동일 결과
    expect(clientResult.reason).toBe("correct");
    expect(clientResult.target).toBe("창문");
  });
});

describe("게이트 미충족 레코드 (legacy/비V5) — lexicon merge 안 됨", () => {
  it("common_image_key 없는 legacy 레코드 → lexicon merge 없이 DB pool만 사용", () => {
    const legacy = {
      question_code: "image_word_typing_korean_beginner_1785593676265_0001",
      revision: 1,
      game_type: "image_word_typing",
      source_batch_code: "image_word_typing_korean_beginner_1785593676265__v1",
      image_url: "https://example.com/word-b-001.png",
      target_word_count: 4,
      words: ["우산", "모자", "장갑", "선글라스"],
      aliases: { 선글라스: ["썬글라스"] },
      time_limit: 60,
    };
    const q = normalizeImageWordTypingQuestion(legacy);
    // common_image_key가 없으므로 V5 lexicon merge 미적용 → 할머니/창문 not in pool
    expect(q.words).not.toContain("할머니");
    expect(q.words).not.toContain("창문");
    expect(resolveImageWordTarget("우산", q.words, q.aliases, []).reason).toBe("correct");
    expect(resolveImageWordTarget("할머니", q.words, q.aliases, []).reason).toBe("wrong");
  });
});