import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/base44Client", () => ({
  base44: {
    functions: { invoke: vi.fn() },
    entities: { QuestionBank: { filter: vi.fn() } },
  },
}));

import { base44 } from "@/api/base44Client";
import { manageQuestionMaterial } from "@/services/questionMaterialService";

const batch = {
  batch_code: "sentence_order_korean_beginner_1_v1",
  original_file_name: "1_battlelingo_korean_sentence_order_beginner_200.csv",
};

beforeEach(() => {
  base44.functions.invoke.mockReset();
  base44.entities.QuestionBank.filter.mockReset();
});

describe("관리자 문장 나열 미리보기 fallback", () => {
  it("구버전 Backend가 정답을 누락하면 관리자 QuestionBank 읽기 전용 조회로 복구한다", async () => {
    base44.functions.invoke.mockResolvedValue({
      data: {
        ok: true,
        batch,
        questions: [
          {
            questionCode: "q1",
            gameType: "sentence_order",
            status: "draft",
            sourceBatchCode: batch.batch_code,
            shuffledSegments: ["학교에", "가요.", "저는"],
            correctAnswer: "",
            correctOrder: [],
            meaning: "I go to school.",
            hint: "문장 조각을 올바른 순서로 배열하세요.",
            validationStatus: "데이터 누락",
          },
        ],
      },
    });

    base44.entities.QuestionBank.filter.mockResolvedValue([
      {
        question_code: "q1",
        game_type: "sentence_order",
        status: "draft",
        source_batch_code: batch.batch_code,
        public_payload_json: JSON.stringify({
          shuffled_segments: ["학교에", "가요.", "저는"],
          meaning: "I go to school.",
          hint: "문장 조각을 올바른 순서로 배열하세요.",
        }),
        secret_answer_payload_json: JSON.stringify({
          correct_answer: "저는 학교에 가요.",
          correct_order: ["저는", "학교에", "가요."],
        }),
      },
    ]);

    const result = await manageQuestionMaterial("preview", batch.batch_code);

    expect(base44.entities.QuestionBank.filter).toHaveBeenCalledWith(
      { source_batch_code: batch.batch_code },
      "question_code",
      50,
      0
    );
    expect(result.previewSource).toBe("admin_entity_fallback");
    expect(result.questions[0].correctAnswer).toBe("저는 학교에 가요.");
    expect(result.questions[0].correctOrder).toEqual(["저는", "학교에", "가요."]);
    expect(result.questions[0].validationStatus).toBe("정상");
  });

  it("Backend 표준 응답에 정답이 있으면 직접 Entity 조회를 하지 않는다", async () => {
    base44.functions.invoke.mockResolvedValue({
      data: {
        ok: true,
        batch,
        questions: [
          {
            questionCode: "q1",
            gameType: "sentence_order",
            status: "draft",
            sourceBatchCode: batch.batch_code,
            shuffledSegments: ["학교에", "가요.", "저는"],
            correctAnswer: "저는 학교에 가요.",
            correctOrder: ["저는", "학교에", "가요."],
            meaning: "I go to school.",
            hint: "문장 조각을 올바른 순서로 배열하세요.",
            validationStatus: "정상",
          },
        ],
      },
    });

    const result = await manageQuestionMaterial("preview", batch.batch_code);

    expect(base44.entities.QuestionBank.filter).not.toHaveBeenCalled();
    expect(result.questions[0].correctAnswer).toBe("저는 학교에 가요.");
    expect(result.questions[0].validationStatus).toBe("정상");
  });
});