import { describe, it, expect } from "vitest";
import {
  PILOT_CHOICE_QUESTIONS,
  PILOT_CHOICE_QUESTION_CODES,
  getPilotChoiceQuestionByCode,
  rejudgeChoiceAnswer,
  positionIdToIndex,
  OPTION_POSITION_IDS,
} from "../../base44/shared/imageChoicePilotQuestions";

describe("V6 객관식 이미지게임 PILOT 데이터 검증 (공식 계약 options:string[] / correct_option:string)", () => {
  it("PILOT_CHOICE_QUESTIONS 코드 수와 일치", () => {
    expect(PILOT_CHOICE_QUESTIONS.length).toBe(6);
    expect(PILOT_CHOICE_QUESTION_CODES.length).toBe(6);
  });

  it("중급 3문제 / 고급 3문제", () => {
    const intCount = PILOT_CHOICE_QUESTIONS.filter((q) => q.difficulty === "intermediate").length;
    const advCount = PILOT_CHOICE_QUESTIONS.filter((q) => q.difficulty === "advanced").length;
    expect(intCount).toBe(3);
    expect(advCount).toBe(3);
  });

  for (const q of PILOT_CHOICE_QUESTIONS) {
    describe(q.question_code, () => {
      it("options.length === 4", () => {
        expect(q.options.length).toBe(4);
      });

      it("options 4개 모두 non-empty 문자열", () => {
        for (const o of q.options) {
          expect(typeof o).toBe("string");
          expect(o.trim().length).toBeGreaterThan(0);
        }
      });

      it("options 4개 중복 없음", () => {
        const set = new Set(q.options.map((o) => o.trim()));
        expect(set.size).toBe(4);
      });

      it("correct_option non-empty", () => {
        expect(q.correct_option).toBeTruthy();
        expect(q.correct_option.trim().length).toBeGreaterThan(0);
      });

      it("correct_option 이 options 에 정확히 1번 존재", () => {
        const matches = q.options.filter((o) => o === q.correct_option);
        expect(matches.length).toBe(1);
      });

      it("정답 1개 / 오답 3개", () => {
        expect(q.options.length - 1).toBe(3);
      });

      it("intermediate 는 text, advanced 는 audio (choice_variant)", () => {
        if (q.difficulty === "intermediate") {
          expect(q.choice_variant).toBe("text");
        } else {
          expect(q.choice_variant).toBe("audio");
        }
      });

      it("choice_mode === true", () => {
        expect(q.choice_mode).toBe(true);
      });

      it("image_url 존재", () => {
        expect(q.image_url).toBeTruthy();
      });
    });
  }

  it("모든 question_code prefix TEST_IMAGE_V6_PILOT_", () => {
    for (const code of PILOT_CHOICE_QUESTION_CODES) {
      expect(code.startsWith("TEST_IMAGE_V6_PILOT_")).toBe(true);
    }
  });

  it("getPilotChoiceQuestionByCode 정상 동작", () => {
    const code = PILOT_CHOICE_QUESTION_CODES[0];
    expect(getPilotChoiceQuestionByCode(code)?.question_code).toBe(code);
    expect(getPilotChoiceQuestionByCode("NOT_EXIST")).toBeUndefined();
  });

  it("positionIdToIndex: opt_a..opt_d → 0..3, 그 외 → -1", () => {
    expect(positionIdToIndex("opt_a")).toBe(0);
    expect(positionIdToIndex("opt_b")).toBe(1);
    expect(positionIdToIndex("opt_c")).toBe(2);
    expect(positionIdToIndex("opt_d")).toBe(3);
    expect(positionIdToIndex("opt_e")).toBe(-1);
    expect(positionIdToIndex("")).toBe(-1);
  });

  it("OPTION_POSITION_IDS.length === 4", () => {
    expect(OPTION_POSITION_IDS.length).toBe(4);
  });

  describe("rejudgeChoiceAnswer 서버 재판정 (위조 점수 방어)", () => {
    const q = PILOT_CHOICE_QUESTIONS[0]; // IMG_005 INT, 정답은 opt_b(index 1)
    const correctIndex = q.options.indexOf(q.correct_option);
    const correctId = OPTION_POSITION_IDS[correctIndex];
    const wrongId = OPTION_POSITION_IDS[(correctIndex + 1) % 4];

    it("정답 위치 선택 → is_correct=true, score=10", () => {
      const r = rejudgeChoiceAnswer(q.question_code, correctId);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.is_correct).toBe(true);
        expect(r.score).toBe(10);
        expect(r.correct_option).toBe(q.correct_option);
        expect(r.selected_text).toBe(q.correct_option);
      }
    });

    it("오답 위치 선택 → is_correct=false, score=0", () => {
      const r = rejudgeChoiceAnswer(q.question_code, wrongId);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.is_correct).toBe(false);
        expect(r.score).toBe(0);
      }
    });

    it("존재하지 않는 question_code → ok=false(question_not_found)", () => {
      const r = rejudgeChoiceAnswer("NOT_EXIST", "opt_a");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toBe("question_not_found");
    });

    it("잘못된 option_id → ok=false(invalid_option_id)", () => {
      const r = rejudgeChoiceAnswer(q.question_code, "opt_z");
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toBe("invalid_option_id");
    });
  });
});