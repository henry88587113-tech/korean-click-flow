/**
 * fillBlankPreAnswerAllLevels.test.js — 빈칸 채우기 답하기 전 정답 노출 전수 점검(회귀 방지)
 *
 * 뮤즈 자동검수 FAIL(#5, 2026-12-22 07:29): 초급 빈칸 '내일은 비가 ___' 문제에서
 * 답하기 전 힌트/예문에 정답 '와요'가 든 완성 문장이 보인다는 제보.
 *  · 출제 데이터(banks.json) 전 레벨을 돌며 prompt·hint·meaning 에 정답 단어/완성 문장이
 *    들어 있지 않은지 0건을 확인한다.
 *  · 옛 빌드가 localStorage 에 저장한 완성 문장(빈칸 ___ 없음)은 이어하지 않고 버린다.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { BANK } from "@/api/questions";
import { maskFillBlankSentence, maskAnswerInHint, toPublicFillBlankQuestion } from "@/lib/fillBlankBuild";
import { saveFillBlankSession, loadFillBlankSession } from "@/lib/fillBlankSession";

describe("빈칸 채우기 — 전 레벨 전수: 답하기 전 정답 노출 0건", () => {
  it("모든 문항의 prompt·hint·meaning 에 정답 단어·완성 문장이 없다", () => {
    let checked = 0;
    for (const level of Object.keys(BANK.sentences || {})) {
      for (const src of BANK.sentences[level] || []) {
        const prompt = maskFillBlankSentence(src.sentence, src.key);
        const hint = maskAnswerInHint(src.meaning, src.key);
        expect(prompt, `${src.code} prompt`).toContain("___");
        expect(prompt, `${src.code} prompt`).not.toContain(src.key);
        expect(prompt, `${src.code} prompt`).not.toContain(src.sentence);
        expect(hint, `${src.code} hint`).not.toContain(src.key);
        expect(hint, `${src.code} hint`).not.toContain(src.sentence);
        checked += 1;
      }
    }
    expect(checked).toBe(81);
  });

  it("초급 '비가 ___' (kcf_beginner_s17): 답하기 전에는 '와요'·완성 문장이 없다", () => {
    const src = BANK.sentences.beginner.find((s) => s.code === "kcf_beginner_s17");
    expect(src).toBeTruthy();
    const q = toPublicFillBlankQuestion(src, [src.key, ...src.wrongs]);
    expect(q.prompt).toBe("내일은 비가 ___.");
    expect(q.hint).not.toContain("와요");
    expect(q.meaning).not.toContain("와요");
    expect(JSON.stringify({ prompt: q.prompt, hint: q.hint, meaning: q.meaning })).not.toContain("내일은 비가 와요");
    expect(q).not.toHaveProperty("example");
    expect(q).not.toHaveProperty("correct_answer");
  });
});

describe("빈칸 채우기 — 옛 저장 세션(정답 노출 문장)은 이어하지 않는다", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("prompt 에 ___ 가 없는 저장분은 버리고 null 을 돌려준다", () => {
    localStorage.setItem(
      "malmun_fillblank_session_v1:beginner",
      JSON.stringify({
        level: "beginner",
        currentIndex: 5,
        at: Date.now(),
        questions: [
          {
            prompt: "내일은 비가 와요.",
            options: ["와요", "자요", "먹어요", "씻어요"],
            meaning: "",
            hint: "",
          },
        ],
      })
    );
    expect(loadFillBlankSession("beginner")).toBeNull();
    expect(localStorage.getItem("malmun_fillblank_session_v1:beginner")).toBeNull();
  });

  it("정상 저장분은 예문·정답 필드를 떼고 공개 필드만 이어한다", () => {
    saveFillBlankSession("beginner", {
      questions: [
        {
          question_code: "kcf_beginner_s17",
          prompt: "내일은 비가 ___.",
          options: ["와요", "자요", "먹어요", "씻어요"],
          meaning: "It rains tomorrow.",
          hint: "It rains tomorrow.",
          example: "내일은 비가 와요.",
          correct_answer: "와요",
        },
      ],
      currentIndex: 0,
      answerRecords: [],
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      elapsedSeconds: 3,
    });
    const loaded = loadFillBlankSession("beginner");
    expect(loaded).toBeTruthy();
    expect(loaded.questions[0].prompt).toBe("내일은 비가 ___.");
    expect(loaded.questions[0]).not.toHaveProperty("example");
    expect(loaded.questions[0]).not.toHaveProperty("correct_answer");
  });
});
