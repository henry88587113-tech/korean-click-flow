import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import QuestionPreviewDialog from "@/components/admin/question-bank/QuestionPreviewDialog";

// 평탄화된 표준 모델(백엔드 preview → 서비스 정규화 후 전달되는 형태)을 그대로 사용
const standardQuestions = [
  {
    questionCode: "so_0001",
    gameType: "sentence_order",
    status: "draft",
    sourceBatchCode: "batch_v1",
    shuffledSegments: ["학교에", "가요.", "저는"],
    correctAnswer: "저는 학교에 가요.",
    correctOrder: ["저는", "학교에", "가요."],
    meaning: "I go to school.",
    hint: "문장 조각을 올바른 순서로 배열하세요.",
    pronunciation: "",
    pronunciationSymbol: "",
    prompt: "",
    parseError: false,
    validationStatus: "정상",
  },
  {
    questionCode: "so_0002",
    gameType: "sentence_order",
    status: "draft",
    sourceBatchCode: "batch_v1",
    shuffledSegments: ["집에", "가요.", "저는"],
    correctAnswer: "저는 집에 가요.",
    correctOrder: ["저는", "집에", "가요."],
    meaning: "I go home.",
    hint: "문장 조각을 올바른 순서로 배열하세요.",
    pronunciation: "",
    pronunciationSymbol: "",
    prompt: "",
    parseError: false,
    validationStatus: "정상",
  },
  {
    questionCode: "so_0003",
    gameType: "sentence_order",
    status: "draft",
    sourceBatchCode: "batch_v1",
    shuffledSegments: ["저는", "마셔요.", "물을"],
    correctAnswer: "저는 물을 마셔요.",
    correctOrder: ["저는", "물을", "마셔요."],
    meaning: "I drink water.",
    hint: "문장 조각을 올바른 순서로 배열하세요.",
    pronunciation: "",
    pronunciationSymbol: "",
    prompt: "",
    parseError: false,
    validationStatus: "정상",
  },
  {
    questionCode: "so_0004",
    gameType: "sentence_order",
    status: "draft",
    sourceBatchCode: "batch_v1",
    shuffledSegments: ["저는", "먹어요.", "밥을"],
    correctAnswer: "저는 밥을 먹어요.",
    correctOrder: ["저는", "밥을", "먹어요."],
    meaning: "I eat a meal.",
    hint: "문장 조각을 올바른 순서로 배열하세요.",
    pronunciation: "",
    pronunciationSymbol: "",
    prompt: "",
    parseError: false,
    validationStatus: "정상",
  },
];

function renderDialog(questions) {
  return render(
    <QuestionPreviewDialog
      open
      onOpenChange={() => {}}
      loading={false}
      data={{ ok: true, batch: { batch_code: "batch_v1", original_file_name: "test.csv" }, questions }}
    />
  );
}

describe("QuestionPreviewDialog 렌더", () => {
  it("1~4번 정답이 화면에 텍스트로 표시된다", () => {
    renderDialog(standardQuestions);
    expect(screen.getByText("저는 학교에 가요.")).toBeTruthy();
    expect(screen.getByText("저는 집에 가요.")).toBeTruthy();
    expect(screen.getByText("저는 물을 마셔요.")).toBeTruthy();
    expect(screen.getByText("저는 밥을 먹어요.")).toBeTruthy();
  });

  it("1번 문장 조각이 모두 표시된다", () => {
    renderDialog(standardQuestions);
    expect(screen.getByText("학교에")).toBeTruthy();
    expect(screen.getAllByText("가요.").length).toBeGreaterThan(0);
    expect(screen.getAllByText("저는").length).toBeGreaterThan(0);
  });

  it("모든 문제 유효성이 정상으로 표시된다", () => {
    renderDialog(standardQuestions);
    const validations = screen.getAllByText(/유효성:/);
    expect(validations.length).toBe(4);
    for (const v of validations) {
      expect(v.textContent).toContain("정상");
      expect(v.textContent).not.toContain("데이터 누락");
    }
  });

  it("정답 없음·데이터 누락이 렌더되지 않는다", () => {
    renderDialog(standardQuestions);
    expect(screen.queryByText("정답 없음")).toBeNull();
    expect(screen.queryByText(/데이터 누락/)).toBeNull();
  });

  it("meaning과 hint가 표시된다", () => {
    renderDialog(standardQuestions);
    expect(screen.getByText("I go to school.")).toBeTruthy();
    expect(screen.getAllByText(/문장 조각을 올바른 순서로 배열하세요/).length).toBeGreaterThan(0);
  });
});

const fillBlankQuestions = [
  {
    questionCode: "fb_0001",
    gameType: "fill_blank",
    status: "draft",
    sourceBatchCode: "fb_batch_v1",
    shuffledSegments: [],
    correctAnswer: "매일",
    correctOrder: [],
    acceptedAnswers: [],
    meaning: "I go to school every day.",
    hint: "빈도 부사를 고르세요.",
    pronunciation: "",
    pronunciationSymbol: "",
    prompt: "저는 ___ 학교에 가요.",
    wrongChoices: ["가끔", "전혀", "다시"],
    options: ["매일", "가끔", "전혀", "다시"],
    example: "저는 매일 학교에 가요.",
    exampleTranslation: "I go to school every day.",
    parseError: false,
    validationStatus: "정상",
  },
];

function renderFillBlankDialog(questions, batch) {
  return render(
    <QuestionPreviewDialog
      open
      onOpenChange={() => {}}
      loading={false}
      data={{ ok: true, batch: batch || { batch_code: "fb_batch_v1", original_file_name: "fill_blank.csv", language: "korean", difficulty: "beginner" }, questions }}
    />
  );
}

describe("QuestionPreviewDialog 빈칸 채우기 렌더", () => {
  it("문제·정답·오답·뜻·예문·해석·힌트가 표시된다", () => {
    renderFillBlankDialog(fillBlankQuestions);
    expect(screen.getByText("저는 ___ 학교에 가요.")).toBeTruthy();
    expect(screen.getByText("매일")).toBeTruthy();
    expect(screen.getByText("가끔")).toBeTruthy();
    expect(screen.getByText("전혀")).toBeTruthy();
    expect(screen.getByText("다시")).toBeTruthy();
    expect(screen.getByText(/뜻: I go to school every day\./)).toBeTruthy();
    expect(screen.getByText(/예문: 저는 매일 학교에 가요\./)).toBeTruthy();
    expect(screen.getByText(/해석: I go to school every day\./)).toBeTruthy();
    expect(screen.getByText(/힌트: 빈도 부사를 고르세요/)).toBeTruthy();
  });

  it("language_type·level·game_type·question_code·source_batch_code·유효성 메타가 표시된다", () => {
    renderFillBlankDialog(fillBlankQuestions);
    expect(screen.getByText(/language_type:/)).toBeTruthy();
    expect(screen.getByText(/level:/)).toBeTruthy();
    expect(screen.getByText(/game_type:/)).toBeTruthy();
    expect(screen.getByText(/question_code:/)).toBeTruthy();
    expect(screen.getByText(/source_batch_code:/)).toBeTruthy();
    expect(screen.getAllByText(/유효성: 정상/).length).toBeGreaterThan(0);
  });

  it("오답 선택지 3개가 표시된다", () => {
    renderFillBlankDialog(fillBlankQuestions);
    expect(screen.getByText(/오답 선택지 \(3개\)/)).toBeTruthy();
    expect(screen.getByText("가끔")).toBeTruthy();
    expect(screen.getByText("전혀")).toBeTruthy();
    expect(screen.getByText("다시")).toBeTruthy();
  });

  it("유효성 오류일 때 구체적인 오류 사유가 표시된다", () => {
    const errorQuestions = [{
      ...fillBlankQuestions[0],
      validationStatus: "오류",
      validationReasons: ["example이 비어 있습니다", "hint이 비어 있습니다"],
    }];
    renderFillBlankDialog(errorQuestions);
    expect(screen.getAllByText(/유효성: 오류/).length).toBeGreaterThan(0);
    const reasonSpan = screen.getByText(/오류 사유:/);
    expect(reasonSpan.textContent).toContain("example이 비어 있습니다");
    expect(reasonSpan.textContent).toContain("hint이 비어 있습니다");
  });

  it("정상일 때는 오류 사유가 표시되지 않는다", () => {
    renderFillBlankDialog(fillBlankQuestions);
    expect(screen.queryByText(/오류 사유:/)).toBeNull();
  });
});

const wordRushQuestions = [
  { questionCode: "wr_0001", gameType: "word_rush", status: "draft", sourceBatchCode: "wr_batch_v1", theme: "음식과 요리", correctAnswer: "사과", meaning: "apple", hint: "ㅅㄱ", prompt: "", shuffledSegments: [], parseError: false, validationStatus: "정상" },
  { questionCode: "wr_0002", gameType: "word_rush", status: "draft", sourceBatchCode: "wr_batch_v1", theme: "음식과 요리", correctAnswer: "포도", meaning: "grape", hint: "ㅍㄷ", prompt: "", shuffledSegments: [], parseError: false, validationStatus: "정상" },
  { questionCode: "wr_0003", gameType: "word_rush", status: "draft", sourceBatchCode: "wr_batch_v1", theme: "음식과 요리", correctAnswer: "수박", meaning: "watermelon", hint: "ㅅㅂ", prompt: "", shuffledSegments: [], parseError: false, validationStatus: "정상" },
  { questionCode: "wr_0004", gameType: "word_rush", status: "draft", sourceBatchCode: "wr_batch_v1", theme: "음식과 요리", correctAnswer: "참외", meaning: "Korean melon", hint: "ㅊㅇ", prompt: "", shuffledSegments: [], parseError: false, validationStatus: "정상" },
  { questionCode: "wr_0005", gameType: "word_rush", status: "draft", sourceBatchCode: "wr_batch_v1", theme: "음식과 요리", correctAnswer: "딸기", meaning: "strawberry", hint: "ㄸㄱ", prompt: "", shuffledSegments: [], parseError: false, validationStatus: "정상" },
  { questionCode: "wr_0006", gameType: "word_rush", status: "draft", sourceBatchCode: "wr_batch_v1", theme: "음식과 요리", correctAnswer: "바나나", meaning: "banana", hint: "ㅂㄴㄴ", prompt: "", shuffledSegments: [], parseError: false, validationStatus: "정상" },
];

function renderWordRushDialog(questions) {
  return render(
    <QuestionPreviewDialog
      open
      onOpenChange={() => {}}
      loading={false}
      data={{ ok: true, batch: { batch_code: "wr_batch_v1", original_file_name: "2_malmoonclick_korean_word_rush_beginner_food_cooking_80.csv", game_type: "word_rush", language: "korean", difficulty: "beginner" }, questions }}
    />
  );
}

describe("QuestionPreviewDialog 단어 폭주 렌더", () => {
  it("제목이 단어 폭주 문제 미리보기이다", () => {
    renderWordRushDialog(wordRushQuestions);
    expect(screen.getByText("단어 폭주 문제 미리보기")).toBeTruthy();
  });

  it("첫 6개 단어·영어 뜻·초성 힌트·테마가 원본 CSV와 일치한다", () => {
    renderWordRushDialog(wordRushQuestions);
    const answers = screen.getAllByTestId(/^preview-answer-\d+$/);
    expect(answers[0].textContent).toBe("사과");
    expect(answers[1].textContent).toBe("포도");
    expect(answers[2].textContent).toBe("수박");
    expect(answers[3].textContent).toBe("참외");
    expect(answers[4].textContent).toBe("딸기");
    expect(answers[5].textContent).toBe("바나나");
    expect(screen.getByText("apple")).toBeTruthy();
    expect(screen.getByText("grape")).toBeTruthy();
    expect(screen.getByText("watermelon")).toBeTruthy();
    expect(screen.getByText("Korean melon")).toBeTruthy();
    expect(screen.getByText("strawberry")).toBeTruthy();
    expect(screen.getByText("banana")).toBeTruthy();
    expect(screen.getAllByText("ㅅㄱ").length).toBeGreaterThan(0);
    expect(screen.getAllByText("음식과 요리").length).toBe(6);
  });

  it("그렇군요·토론 주제·번역 라벨이 표시되지 않는다", () => {
    renderWordRushDialog(wordRushQuestions);
    expect(screen.queryByText("그렇군요")).toBeNull();
    expect(screen.queryByText(/토론 주제/)).toBeNull();
    expect(screen.queryByText(/번역/)).toBeNull();
  });
});