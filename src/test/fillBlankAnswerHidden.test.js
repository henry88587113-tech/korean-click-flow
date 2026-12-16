/**
 * fillBlankAnswerHidden.test.js — 빈칸 채우기 '정답 사전 노출' 회귀 시험
 *
 * 뮤즈 자동검수 FAIL: /#/games/fill-blank/beginner Q1 에서 답하기 전부터
 * 완성 예문('Example 저는 한국어를 공부해요.')이 보여 정답이 그대로 노출됐다.
 *
 * 지켜야 할 약속:
 *  1) 출제 응답에는 완성 예문(example/example_translation)이 없다.
 *  2) 예문·정답은 답을 낸 뒤 판정 응답에서만 내려온다.
 *  3) 출제 응답 어디에도 정답 단어가 그대로 들어 있지 않다(뜻·힌트 포함).
 */
import { describe, it, expect } from "vitest";
import { buildFillBlankQuestions, judgeFillBlank, BANK } from "@/api/questions";
import { normalizeFillBlankQuestion } from "@/lib/fillBlankUtils";

const flatten = (value) => JSON.stringify(value);

describe("fill_blank — 정답·예문 사전 노출 금지", () => {
  it("출제 응답에 example / example_translation 이 없다", () => {
    const questions = buildFillBlankQuestions("beginner", 10);
    expect(questions.length).toBeGreaterThan(0);
    for (const q of questions) {
      expect(q).not.toHaveProperty("example");
      expect(q).not.toHaveProperty("example_translation");
    }
  });

  it("출제 응답 문구 어디에도 완성 문장(정답 포함)이 없다", () => {
    const questions = buildFillBlankQuestions("beginner", 10);
    const sources = BANK.sentences.beginner;
    for (const q of questions) {
      const src = sources.find((s) => s.code === q.question_code);
      expect(src).toBeTruthy();
      const shown = flatten({ prompt: q.prompt, options: q.options, hint: q.hint, meaning: q.meaning });
      // 정답 단어는 선택지로만 보이고, 완성 문장은 어디에도 없다
      expect(shown).not.toContain(src.sentence);
      expect(q.prompt).toContain("___");
      expect(q.prompt).not.toContain(src.key);
    }
  });

  it("판정 응답에서만 예문이 공개된다", () => {
    const questions = buildFillBlankQuestions("beginner", 10);
    const q = questions[0];
    const src = BANK.sentences.beginner.find((s) => s.code === q.question_code);
    const judged = judgeFillBlank(q.question_code, src.key);
    expect(judged.ok).toBe(true);
    expect(judged.is_correct).toBe(true);
    expect(judged.correct_answer).toBe(src.key);
    expect(judged.example).toBe(src.sentence);
    expect(judged.example_translation).toBe(src.meaning);
  });

  it("새로고침으로 복원된 문제도 문제 코드만으로 채점된다", () => {
    const src = BANK.sentences.beginner[0];
    // buildFillBlankQuestions 를 다시 돌리지 않은 상태(= 메모리 정답표에 없는 문제)
    const judged = judgeFillBlank(src.code, src.key);
    expect(judged.ok).toBe(true);
    expect(judged.is_correct).toBe(true);
    expect(judged.example).toBe(src.sentence);
  });

  it("정답이 아닌 선택지는 오답으로 판정된다", () => {
    const questions = buildFillBlankQuestions("beginner", 10);
    const q = questions[0];
    const src = BANK.sentences.beginner.find((s) => s.code === q.question_code);
    const wrong = src.wrongs[0];
    const judged = judgeFillBlank(q.question_code, wrong);
    expect(judged.ok).toBe(true);
    expect(judged.is_correct).toBe(false);
    expect(judged.correct_answer).toBe(src.key);
  });

  it("정규화된 문제에는 example 이 빈 문자열이다", () => {
    const questions = buildFillBlankQuestions("beginner", 10);
    const normalized = normalizeFillBlankQuestion(questions[0]);
    expect(normalized.example).toBe("");
    expect(normalized.example_translation).toBe("");
  });
});
