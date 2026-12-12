import { describe, it, expect } from "vitest";
import { normalizePreviewQuestion, normalizePreviewResponse } from "@/services/questionMaterialService";

describe("normalizePreviewQuestion", () => {
  it("camelCase 객체 응답에서 정답을 추출한다", () => {
    const q = normalizePreviewQuestion({
      questionCode: "q1",
      gameType: "sentence_order",
      status: "draft",
      sourceBatchCode: "batch_v1",
      publicPayload: {
        shuffled_segments: ["학교에", "가요.", "저는"],
        meaning: "I go to school.",
        hint: "문장 조각을 배열하세요.",
      },
      secretAnswerPayload: {
        correct_answer: "저는 학교에 가요.",
        correct_order: ["저는", "학교에", "가요."],
      },
    });
    expect(q.correctAnswer).toBe("저는 학교에 가요.");
    expect(q.shuffledSegments).toEqual(["학교에", "가요.", "저는"]);
    expect(q.meaning).toBe("I go to school.");
    expect(q.hint).toBe("문장 조각을 배열하세요.");
    expect(q.parseError).toBe(false);
  });

  it("snake_case + JSON 문자열 응답에서 정답을 추출한다", () => {
    const q = normalizePreviewQuestion({
      question_code: "q2",
      game_type: "sentence_order",
      status: "draft",
      source_batch_code: "batch_v1",
      public_payload_json: JSON.stringify({
        shuffled_segments: ["집에", "가요.", "저는"],
        meaning: "I go home.",
      }),
      secret_answer_payload_json: JSON.stringify({
        correct_answer: "저는 집에 가요.",
        correct_order: ["저는", "집에", "가요."],
      }),
    });
    expect(q.correctAnswer).toBe("저는 집에 가요.");
    expect(q.shuffledSegments).toEqual(["집에", "가요.", "저는"]);
    expect(q.meaning).toBe("I go home.");
    expect(q.parseError).toBe(false);
  });

  it("정답이 없을 때 빈 문자열을 반환한다", () => {
    const q = normalizePreviewQuestion({
      gameType: "sentence_order",
      publicPayload: { shuffled_segments: ["a", "b"] },
    });
    expect(q.correctAnswer).toBe("");
    expect(q.parseError).toBe(false);
  });

  it("correct_answer가 없으면 correct_order를 공백으로 연결한다", () => {
    const q = normalizePreviewQuestion({
      gameType: "sentence_order",
      publicPayload: { shuffled_segments: ["x", "y"] },
      secretAnswerPayload: { correct_order: ["저는", "학교에", "가요."] },
    });
    expect(q.correctAnswer).toBe("저는 학교에 가요.");
  });

  it("JSON 파싱 실패 시 parseError를 true로 표시한다", () => {
    const q = normalizePreviewQuestion({
      gameType: "sentence_order",
      secret_answer_payload_json: "{잘못된 json",
      public_payload_json: '{"shuffled_segments":["a"]}',
    });
    expect(q.parseError).toBe(true);
    expect(q.correctAnswer).toBe("");
  });

  it("타이핑 응답(camelCase)에서 prompt와 정답을 추출한다", () => {
    const q = normalizePreviewQuestion({
      questionCode: "t1",
      gameType: "typing",
      publicPayload: { prompt: "안녕하세요", meaning: "hello" },
      secretAnswerPayload: { correct_answer: "안녕하세요" },
    });
    expect(q.prompt).toBe("안녕하세요");
    expect(q.correctAnswer).toBe("안녕하세요");
    expect(q.shuffledSegments).toEqual([]);
  });

  it("fill_blank 백엔드 평탄값에서 오답 3개·옵션 4개·예문을 전달한다", () => {
    const q = normalizePreviewQuestion({
      questionCode: "fb_0001",
      gameType: "fill_blank",
      status: "draft",
      sourceBatchCode: "fb_v1",
      prompt: "___ 와요. 밖에 나갈 때 우산을 써요.",
      correctAnswer: "비가",
      wrongChoices: ["눈이", "바람이", "해가"],
      options: ["비가", "눈이", "바람이", "해가"],
      meaning: "It is raining.",
      example: "비가 와요. 밖에 나갈 때 우산을 써요.",
      exampleTranslation: "It is raining. I use an umbrella.",
      hint: "하늘에서 물방울이 떨어지는 날씨",
      validationStatus: "정상",
      validationReasons: [],
    });
    expect(q.wrongChoices).toEqual(["눈이", "바람이", "해가"]);
    expect(q.options).toEqual(["비가", "눈이", "바람이", "해가"]);
    expect(q.example).toBe("비가 와요. 밖에 나갈 때 우산을 써요.");
    expect(q.exampleTranslation).toBe("It is raining. I use an umbrella.");
    expect(q.validationStatus).toBe("정상");
    expect(q.validationReasons).toEqual([]);
  });

  it("fill_blank 오답이 3개 미만이면 백엔드가 정상이어도 오류로 처리한다", () => {
    const q = normalizePreviewQuestion({
      questionCode: "fb_0001",
      gameType: "fill_blank",
      prompt: "___ 와요.",
      correctAnswer: "비가",
      wrongChoices: [],
      options: ["비가"],
      validationStatus: "정상",
      validationReasons: [],
    });
    expect(q.wrongChoices).toEqual([]);
    expect(q.validationStatus).toBe("오류");
    expect(q.validationReasons).toEqual(["오답 선택지가 3개 미만입니다"]);
  });

  it("fill_blank 원본 Entity(JSON 문자열)에서도 wrong_choices를 추출한다", () => {
    const q = normalizePreviewQuestion({
      question_code: "fb_0001",
      game_type: "fill_blank",
      status: "draft",
      public_payload_json: JSON.stringify({
        prompt: "___ 와요.",
        options: ["비가", "눈이", "바람이", "해가"],
        meaning: "It is raining.",
        example: "비가 와요.",
        example_translation: "It is raining.",
      }),
      secret_answer_payload_json: JSON.stringify({
        correct_answer: "비가",
        wrong_choices: ["눈이", "바람이", "해가"],
      }),
    });
    expect(q.wrongChoices).toEqual(["눈이", "바람이", "해가"]);
    expect(q.options).toEqual(["비가", "눈이", "바람이", "해가"]);
    expect(q.example).toBe("비가 와요.");
    expect(q.exampleTranslation).toBe("It is raining.");
    expect(q.validationStatus).toBe("정상");
  });
});

describe("normalizePreviewResponse", () => {
  it("ok=false 응답은 그대로 반환한다", () => {
    expect(normalizePreviewResponse({ ok: false, error: "x" })).toEqual({ ok: false, error: "x" });
  });

  it("questions 배열을 정규화한다", () => {
    const r = normalizePreviewResponse({
      ok: true,
      batch: { batch_code: "b1" },
      questions: [
        { questionCode: "q1", gameType: "sentence_order", publicPayload: { shuffled_segments: ["a"] }, secretAnswerPayload: { correct_answer: "저는 학교에 가요." } },
        { questionCode: "q2", gameType: "sentence_order", publicPayload: { shuffled_segments: ["b"] }, secretAnswerPayload: { correct_answer: "저는 집에 가요." } },
      ],
    });
    expect(r.ok).toBe(true);
    expect(r.questions[0].correctAnswer).toBe("저는 학교에 가요.");
    expect(r.questions[1].correctAnswer).toBe("저는 집에 가요.");
  });
});

describe("normalizePreviewQuestion 단어 폭주", () => {
  it("백엔드 평탄값에서 theme·단어·영어 뜻·초성 힌트·isValid를 전달한다", () => {
    const q = normalizePreviewQuestion({
      questionCode: "wr_0001",
      gameType: "word_rush",
      status: "draft",
      sourceBatchCode: "wr_batch_v1",
      theme: "음식과 요리",
      correctAnswer: "사과",
      meaning: "apple",
      hint: "ㅅㄱ",
      prompt: "",
      shuffledSegments: [],
      validationStatus: "정상",
      validationReasons: [],
    });
    expect(q.theme).toBe("음식과 요리");
    expect(q.correctAnswer).toBe("사과");
    expect(q.meaning).toBe("apple");
    expect(q.hint).toBe("ㅅㄱ");
    expect(q.isValid).toBe(true);
  });

  it("백엔드가 theme을 주지 않아도 public_payload.theme에서 추출한다", () => {
    const q = normalizePreviewQuestion({
      question_code: "wr_0002",
      game_type: "word_rush",
      status: "draft",
      public_payload_json: JSON.stringify({ theme: "음식과 요리", meaning: "grape", hint: "ㅍㄷ" }),
      secret_answer_payload_json: JSON.stringify({ correct_answer: "포도" }),
    });
    expect(q.theme).toBe("음식과 요리");
    expect(q.correctAnswer).toBe("포도");
    expect(q.meaning).toBe("grape");
    expect(q.hint).toBe("ㅍㄷ");
  });

  it("theme이 비어 있으면 isValid가 false다", () => {
    const q = normalizePreviewQuestion({
      gameType: "word_rush",
      correctAnswer: "사과",
      meaning: "apple",
      hint: "ㅅㄱ",
    });
    expect(q.theme).toBe("");
    expect(q.isValid).toBe(false);
  });
});