import { describe, it, expect } from "vitest";
import {
  buildSentenceTransformRounds,
  buildTtsText,
  computeRoundTypeAccuracies,
  computeSentenceTransformScore,
  getBeginnerChoices,
  getRoundSource,
  getRoundTarget,
  judgeSentenceTransformAnswer,
  normalizeSentenceTransform,
  rejudgeSentenceTransformRecords,
  SENTENCE_TRANSFORM_INSTRUCTIONS,
  SENTENCE_TRANSFORM_ROUND_TYPES,
} from "../../base44/shared/sentenceTransformUtils";
import {
  parseCsvText,
  validateSentenceTransformCsv,
  createSentenceTransformCsvTemplate,
} from "@/lib/questionCsvUtils";

const SET_1 = {
  question_code: "st_ko_beg_test_0001",
  set_id: "1",
  base: "학교에 가다",
  current: "학교에 가요",
  past: "학교에 갔어요",
  future: "학교에 갈 거예요",
  negative_an: "학교에 안 갈 거예요",
  negative_mot: "학교에 못 갈 거예요",
  source_batch_code: "test_batch",
};
const SET_2 = {
  question_code: "st_ko_beg_test_0002",
  set_id: "2",
  base: "밥을 먹다",
  current: "밥을 먹어요",
  past: "밥을 먹었어요",
  future: "밥을 먹을 거예요",
  negative_an: "밥을 안 먹을 거예요",
  negative_mot: "밥을 못 먹을 거예요",
  source_batch_code: "test_batch",
};

function csvText(rows) {
  const headers = "id,level,base,current,past,future,negative_an,negative_mot";
  return `${headers}\n${rows.join("\n")}\n`;
}

const VALID_ROW_1 = "1,beginner,학교에 가다,학교에 가요,학교에 갔어요,학교에 갈 거예요,학교에 안 갈 거예요,학교에 못 갈 거예요";
const VALID_ROW_2 = "2,beginner,밥을 먹다,밥을 먹어요,밥을 먹었어요,밥을 먹을 거예요,밥을 안 먹을 거예요,밥을 못 먹을 거예요";
const VALID_ROW_3 = "3,beginner,영화를 보다,영화를 봐요,영화를 봤어요,영화를 볼 거예요,영화를 안 볼 거예요,영화를 못 볼 거예요";

describe("sentence_transform 게임 구조 (1문장 = 1문제, 서버 지정 랜덤 변신 목표)", () => {
  it("1 Set = 1 Round: 세트 수만큼 문제가 생성되고 각 문제는 서버가 지정한 round_type 1개만 사용", () => {
    const rounds = buildSentenceTransformRounds([
      { ...SET_1, round_type: "past" },
      { ...SET_2, round_type: "negative_an" },
    ]);
    expect(rounds).toHaveLength(2);
    expect(rounds[0].roundType).toBe("past");
    expect(rounds[1].roundType).toBe("negative_an");
  });

  it("round_type별 SOURCE/TARGET 매핑 (current: base→current, past: current→past, future: past→future, 부정형: future→부정형)", () => {
    for (const roundType of SENTENCE_TRANSFORM_ROUND_TYPES) {
      const [round] = buildSentenceTransformRounds([{ ...SET_1, round_type: roundType }]);
      expect(round.source).toBe(getRoundSource(SET_1, roundType));
      expect(round.target).toBe(getRoundTarget(SET_1, roundType));
      expect(round.instruction).toBe(SENTENCE_TRANSFORM_INSTRUCTIONS[roundType]);
    }
    const past = buildSentenceTransformRounds([{ ...SET_1, round_type: "past" }])[0];
    expect(past.source).toBe("학교에 가요");
    expect(past.target).toBe("학교에 갔어요");
    const negativeMot = buildSentenceTransformRounds([{ ...SET_1, round_type: "negative_mot" }])[0];
    expect(negativeMot.source).toBe("학교에 갈 거예요");
    expect(negativeMot.target).toBe("학교에 못 갈 거예요");
  });

  it("무효/누락 round_type은 current로 fallback되어 게임이 깨지지 않는다", () => {
    const rounds = buildSentenceTransformRounds([
      { ...SET_1, round_type: "합니다체" },
      { ...SET_2 },
    ]);
    expect(rounds).toHaveLength(2);
    expect(rounds[0].roundType).toBe("current");
    expect(rounds[0].source).toBe("학교에 가다");
    expect(rounds[0].target).toBe("학교에 가요");
    expect(rounds[1].roundType).toBe("current");
  });

  it("TTS 문장은 SOURCE + 지시문으로 구성된다", () => {
    expect(buildTtsText("학교에 가요", "과거형으로 바꾸세요.")).toBe("학교에 가요. 과거형으로 바꾸세요.");
  });

  it("초급 5지선다 보기는 해당 Set의 5개 형태 그대로 사용한다 (중복 0, 정답은 정확히 1개)", () => {
    const choices = getBeginnerChoices(SET_1);
    expect(choices).toHaveLength(5);
    expect(new Set(choices).size).toBe(5);
    // normalization 후에도 보기 중복 0 → 정답은 정확히 1개
    const normalizedChoices = choices.map((c) => normalizeSentenceTransform(c));
    expect(new Set(normalizedChoices).size).toBe(5);
  });
});

describe("sentence_transform deterministic 판정", () => {
  it("띄어쓰기/문장부호 variant는 모두 CORRECT", () => {
    for (const variant of [
      "학교에 갈 거예요",
      "학교에 갈거예요",
      "학교에갈거예요",
      "학교에 갈 거예요.",
      "학교에  갈   거예요!",
    ]) {
      expect(judgeSentenceTransformAnswer(variant, "학교에 갈 거예요").isCorrect).toBe(true);
    }
  });

  it("grammar mismatch는 WRONG (학교에 갔어요 vs 학교에 갈 거예요)", () => {
    expect(judgeSentenceTransformAnswer("학교에 갔어요", "학교에 갈 거예요").isCorrect).toBe(false);
  });

  it("negative_an 문제에 못 답은 WRONG, negative_mot 문제에 안 답은 WRONG", () => {
    expect(judgeSentenceTransformAnswer("학교에 못 갈 거예요", "학교에 안 갈 거예요").isCorrect).toBe(false);
    expect(judgeSentenceTransformAnswer("학교에 안 갈 거예요", "학교에 못 갈 거예요").isCorrect).toBe(false);
  });

  it("빈 답안은 WRONG, spelling error는 WRONG", () => {
    expect(judgeSentenceTransformAnswer("", "학교에 갈 거예요").isCorrect).toBe(false);
    expect(judgeSentenceTransformAnswer("학교에 갈 거여요", "학교에 갈 거예요").isCorrect).toBe(false);
  });

  it("normalization: NFKC + 공백/문장부호 제거", () => {
    expect(normalizeSentenceTransform("학교에 갈 거예요.")).toBe(normalizeSentenceTransform("학교에갈거예요"));
    expect(normalizeSentenceTransform("학교에 갔어요")).not.toBe(normalizeSentenceTransform("학교에 갈 거예요"));
  });
});

describe("sentence_transform 점수 정책", () => {
  it("정답 10개 = 100점, 7개 = 70점, 0개 = 0점 (콤보/시간 보너스 없음)", () => {
    expect(computeSentenceTransformScore(10)).toBe(100);
    expect(computeSentenceTransformScore(7)).toBe(70);
    expect(computeSentenceTransformScore(0)).toBe(0);
    expect(computeSentenceTransformScore(12)).toBe(100);
  });

  it("단계별 정확도 집계 (current/past/future/negative_an/negative_mot)", () => {
    const records = [
      { roundType: "current", isCorrect: true },
      { roundType: "current", isCorrect: false },
      { roundType: "past", isCorrect: true },
      { roundType: "past", isCorrect: true },
      { roundType: "future", isCorrect: false },
      { roundType: "future", isCorrect: false },
    ];
    const acc = computeRoundTypeAccuracies(records);
    expect(acc.current).toEqual({ correct: 1, total: 2, accuracy: 50 });
    expect(acc.past).toEqual({ correct: 2, total: 2, accuracy: 100 });
    expect(acc.future).toEqual({ correct: 0, total: 2, accuracy: 0 });
    expect(acc.negative_an).toEqual({ correct: 0, total: 0, accuracy: 0 });
    expect(acc.negative_mot).toEqual({ correct: 0, total: 0, accuracy: 0 });
  });
});

describe("sentence_transform 서버 재채점 (saveGameResult 격리 분기)", () => {
  const FORMS_1 = {
    current: "학교에 가요",
    past: "학교에 갔어요",
    future: "학교에 갈 거예요",
    negative_an: "학교에 안 갈 거예요",
    negative_mot: "학교에 못 갈 거예요",
  };
  const FORMS_2 = {
    current: "밥을 먹어요",
    past: "밥을 먹었어요",
    future: "밥을 먹을 거예요",
    negative_an: "밥을 안 먹을 거예요",
    negative_mot: "밥을 못 먹을 거예요",
  };
  const formsByCode = { "st_0001": FORMS_1, "st_0002": FORMS_2 };

  function record(index, code, roundType, userAnswer, forgedCorrect) {
    return {
      questionIndex: index,
      questionCode: code,
      roundType,
      userAnswer,
      // 클라이언트 위조값 — 서버는 이 값을 절대 신뢰하지 않는다
      isCorrect: !!forgedCorrect,
      points: forgedCorrect ? 10 : 0,
      correctAnswer: forgedCorrect ? "위조 정답" : "",
    };
  }

  it("보안: CLIENT_FORGED_10_CORRECT → SERVER_ACTUAL_7_CORRECT → FINAL_SCORE 70", () => {
    const forged = [
      record(0, "st_0001", "current", "학교에 가요", true),
      record(1, "st_0001", "past", "학교에 갔어요", true),
      record(2, "st_0001", "future", "학교에갈거예요", true), // 띄어쓰기 variant CORRECT
      record(3, "st_0001", "negative_an", "학교에 안 갈 거예요.", true), // 문장부호 variant CORRECT
      record(4, "st_0001", "negative_mot", "학교에 못 갈 거예요", true),
      record(5, "st_0002", "current", "밥을 먹어요", true),
      record(6, "st_0002", "past", "밥을 먹었어요", true),
      record(7, "st_0002", "future", "학교에 갈 거예요", true), // 실제 오답이지만 위조 isCorrect=true
      record(8, "st_0002", "negative_an", "밥을 못 먹을 거예요", true), // '못' 답 → WRONG
      record(9, "st_0002", "negative_mot", "밥을 안 먹을 거예요", true), // '안' 답 → WRONG
    ];
    const res = rejudgeSentenceTransformRecords(forged, formsByCode);
    expect(res.ok).toBe(true);
    expect(res.correctCount).toBe(7);
    expect(res.wrongCount).toBe(3);
    expect(computeSentenceTransformScore(res.correctCount)).toBe(70);
    // 위조 isCorrect가 서버 판정으로 교체되었는지
    expect(res.records[7].isCorrect).toBe(false);
    expect(res.records[7].points).toBe(0);
    expect(res.records[7].correctAnswer).toBe("밥을 먹을 거예요");
    expect(res.records[8].isCorrect).toBe(false);
    expect(res.records[9].isCorrect).toBe(false);
  });

  it("10/10 정답 → 100, 0/10 → 0 (서버 재채점 기준)", () => {
    const allCorrect = [
      record(0, "st_0001", "current", "학교에 가요"),
      record(1, "st_0001", "past", "학교에 갔어요"),
      record(2, "st_0001", "future", "학교에 갈 거예요"),
      record(3, "st_0001", "negative_an", "학교에 안 갈 거예요"),
      record(4, "st_0001", "negative_mot", "학교에 못 갈 거예요"),
      record(5, "st_0002", "current", "밥을 먹어요"),
      record(6, "st_0002", "past", "밥을 먹었어요"),
      record(7, "st_0002", "future", "밥을 먹을 거예요"),
      record(8, "st_0002", "negative_an", "밥을 안 먹을 거예요"),
      record(9, "st_0002", "negative_mot", "밥을 못 먹을 거예요"),
    ];
    const resAll = rejudgeSentenceTransformRecords(allCorrect, formsByCode);
    expect(resAll.ok).toBe(true);
    expect(resAll.correctCount).toBe(10);
    expect(computeSentenceTransformScore(resAll.correctCount)).toBe(100);

    const resZero = rejudgeSentenceTransformRecords(
      allCorrect.map((r) => ({ ...r, userAnswer: "오답" })),
      formsByCode
    );
    expect(resZero.ok).toBe(true);
    expect(resZero.correctCount).toBe(0);
    expect(computeSentenceTransformScore(resZero.correctCount)).toBe(0);
  });

  it("invalid round_type은 임의 CORRECT 없이 저장 거부", () => {
    const res = rejudgeSentenceTransformRecords(
      [record(0, "st_0001", "합니다체", "학교에 가요", true)],
      formsByCode
    );
    expect(res.ok).toBe(false);
    expect(res.error).toBe("invalid_sentence_transform_round");
  });

  it("question_code lookup 실패는 저장 거부 (임의 CORRECT 금지)", () => {
    const res = rejudgeSentenceTransformRecords(
      [record(0, "st_unknown", "current", "학교에 가요", true)],
      formsByCode
    );
    expect(res.ok).toBe(false);
    expect(res.error).toBe("invalid_sentence_transform_question");
  });

  it("secret 형태 누락(negative_mot 빈 값)은 해당 라운드 저장 거부", () => {
    const brokenForms = { "st_0001": { ...FORMS_1, negative_mot: "" } };
    const res = rejudgeSentenceTransformRecords(
      [record(0, "st_0001", "negative_mot", "학교에 못 갈 거예요", true)],
      brokenForms
    );
    expect(res.ok).toBe(false);
    expect(res.error).toBe("invalid_sentence_transform_question");
  });

  it("negative_an 문제에 '못' 답은 서버 재채점에서도 WRONG (strict, AI 판정 0회)", () => {
    const res = rejudgeSentenceTransformRecords(
      [
        record(0, "st_0001", "negative_an", "학교에 못 갈 거예요", true),
        record(1, "st_0001", "negative_mot", "학교에 안 갈 거예요", true),
      ],
      formsByCode
    );
    expect(res.ok).toBe(true);
    expect(res.records[0].isCorrect).toBe(false);
    expect(res.records[1].isCorrect).toBe(false);
    expect(res.correctCount).toBe(0);
  });
});

describe("sentence_transform 오답노트 normalization 패리티", () => {
  it("오답 다시 풀기에서도 게임 판정과 동일하게 띄어쓰기/문장부호 variant는 CORRECT", () => {
    // WrongAnswerPractice의 sentence_transform 격리 분기는
    // judgeSentenceTransformAnswer(본 게임 전용 normalization)을 사용한다.
    expect(judgeSentenceTransformAnswer("학교에갈거예요", "학교에 갈 거예요").isCorrect).toBe(true);
    expect(judgeSentenceTransformAnswer("학교에 갈 거예요.", "학교에 갈 거예요").isCorrect).toBe(true);
    expect(judgeSentenceTransformAnswer("학교에 갔어요", "학교에 갈 거예요").isCorrect).toBe(false);
  });
});

describe("sentence_transform CSV 검증", () => {
  const metadata = { gameType: "sentence_transform", difficulty: "beginner" };

  it("유효한 3세트(테스트 데이터)는 검증 통과", () => {
    const parsed = parseCsvText(csvText([VALID_ROW_1, VALID_ROW_2, VALID_ROW_3]));
    const result = validateSentenceTransformCsv(parsed, metadata);
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.rows).toHaveLength(3);
  });

  it("필수 필드 누락(missing future)은 ERROR", () => {
    const rowMissingFuture = "1,beginner,학교에 가다,학교에 가요,학교에 갔어요,,학교에 안 갈 거예요,학교에 못 갈 거예요";
    const parsed = parseCsvText(csvText([rowMissingFuture]));
    const result = validateSentenceTransformCsv(parsed, metadata);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("future"))).toBe(true);
  });

  it("duplicate id는 ERROR", () => {
    const parsed = parseCsvText(csvText([VALID_ROW_1, VALID_ROW_1]));
    const result = validateSentenceTransformCsv(parsed, metadata);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("중복 id"))).toBe(true);
  });

  it("정규화 후 negative_an == negative_mot이면 5지선다 생성 불가 ERROR", () => {
    const rowDuplicateNegatives =
      "1,beginner,학교에 가다,학교에 가요,학교에 갔어요,학교에 갈 거예요,학교에 안 갈 거예요,학교에안갈거예요";
    const parsed = parseCsvText(csvText([rowDuplicateNegatives]));
    const result = validateSentenceTransformCsv(parsed, metadata);
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.message.includes("negative_an == negative_mot after normalization"))
    ).toBe(true);
  });

  it("duplicate normalized full set은 ERROR", () => {
    const rowSpacingVariant =
      "2,beginner,학교에 가다,학교에 가요,학교에 갔어요,학교에갈거예요,학교에 안 갈 거예요,학교에 못 갈 거예요";
    const parsed = parseCsvText(csvText([VALID_ROW_1, rowSpacingVariant]));
    const result = validateSentenceTransformCsv(parsed, metadata);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("중복 문장 세트"))).toBe(true);
  });

  it("선택 난이도와 CSV level 불일치는 ERROR", () => {
    const parsed = parseCsvText(csvText(["1,intermediate,학교에 가다,학교에 가요,학교에 갔어요,학교에 갈 거예요,학교에 안 갈 거예요,학교에 못 갈 거예요"]));
    const result = validateSentenceTransformCsv(parsed, metadata);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.includes("난이도"))).toBe(true);
  });

  it("CSV 양식 템플릿 헤더는 전용 8열", () => {
    const template = createSentenceTransformCsvTemplate();
    expect(template).toContain("id,level,base,current,past,future,negative_an,negative_mot");
    expect(template).toContain("학교에 가다");
  });
});