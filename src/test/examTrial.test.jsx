/**
 * 비회원 무료 체험 — 공용 규칙 + 결과 화면 테스트.
 * 체험은 실제 문제지/답안 패널로 그 시험의 전체 문항(정답 CSV)을 1회 응시하고,
 * 서버 채점 결과는 정식 시험과 같은 100점 기준이며 정답 번호는 절대 내려오지 않는다.
 */
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import ExamResultView from "@/components/exams/ExamResultView";

const {
  isTrialEligibleExam,
  trialSetActive,
  examHasPaper,
  trialAvailability,
  normalizeGuestSelections,
  normalizeVisitorKey,
  kstDayKey,
  deadlineFrom,
  remainingSeconds,
  totalPoints,
  buildGuestResult,
} = await import(/* @vite-ignore */ "../../base44/shared/examTrial.ts");

const exam = {
  id: "exam-1",
  title: "말문클릭 한국어 모의고사",
  status: "published",
  is_level_test: false,
  exam_type: "mock",
  webzine_url: "https://heyzine.com/flip-book/example.html",
  current_version: 3,
  duration_minutes: 40,
};

const questions = Array.from({ length: 20 }, (_, i) => ({
  question_number: i + 1,
  question_id: `q${i + 1}`,
  correct_choice: (i % 4) + 1,
  points: 5,
  explanation: "해설은 서버 전용",
  area: "어휘",
}));

const session = {
  id: "session-1",
  exam_id: "exam-1",
  exam_version: 3,
  question_count: 20,
  started_at: "2026-11-02T00:00:00.000Z",
  completed_at: "2026-11-02T00:30:00.000Z",
  // 1~10번 정답, 11~20번 오답
  selections: questions.map((q, i) => (i < 10 ? q.correct_choice : q.correct_choice === 1 ? 2 : 1)),
};

const result = buildGuestResult({ session, exam, questions });

describe("비회원 체험 대상 판정", () => {
  it("공개된 일반 시험만 체험할 수 있다", () => {
    expect(isTrialEligibleExam(exam)).toBe(true);
    expect(isTrialEligibleExam({ status: "draft" })).toBe(false);
    expect(isTrialEligibleExam({ status: "closed" })).toBe(false);
    expect(isTrialEligibleExam({ status: "published", is_level_test: true })).toBe(false);
    expect(isTrialEligibleExam(null)).toBe(false);
  });

  it("관리자 공개 허용 + 문제지 + 정답 CSV가 모두 있어야 체험 가능하다", () => {
    expect(trialSetActive({ active: true })).toBe(true);
    expect(trialSetActive({ active: false })).toBe(false);
    expect(examHasPaper(exam)).toBe(true);
    expect(examHasPaper({ pdf_file_uri: "private://a.pdf" })).toBe(true);
    expect(examHasPaper({})).toBe(false);

    expect(trialAvailability(exam, { active: true }, 20)).toEqual({ available: true, reason: null });
    expect(trialAvailability(exam, null, 20).reason).toBe("trial_not_ready");
    expect(trialAvailability({ ...exam, status: "draft" }, { active: true }, 20).reason).toBe(
      "not_eligible"
    );
    expect(
      trialAvailability({ ...exam, is_level_test: true }, { active: true }, 20).reason
    ).toBe("not_eligible");
    expect(trialAvailability({ ...exam, webzine_url: "" }, { active: true }, 20).reason).toBe(
      "no_paper"
    );
    expect(trialAvailability(exam, { active: true }, 0).reason).toBe("no_questions");
  });
});

describe("제출 답안 정규화", () => {
  it("문항 수만큼 1~4만 인정하고 나머지는 미응답으로 처리한다", () => {
    expect(normalizeGuestSelections([1, 5, 0, "3", null], 4)).toEqual([1, 0, 0, 3]);
    expect(normalizeGuestSelections(undefined, 3)).toEqual([0, 0, 0]);
    expect(normalizeGuestSelections([2, 2, 2], 5)).toEqual([2, 2, 2, 0, 0]);
  });
});

describe("익명 방문자 키·시간 계산", () => {
  it("방문자 키는 개인정보 없이 허용 문자만 받는다", () => {
    expect(normalizeVisitorKey("v-abc12345")).toBe("v-abc12345");
    expect(normalizeVisitorKey("short")).toBe("");
    expect(normalizeVisitorKey("한글키-1234")).toBe("");
    expect(normalizeVisitorKey("")).toBe("");
  });

  it("KST 기준일과 제한시간 마감을 서버 시각으로 계산한다", () => {
    expect(kstDayKey(new Date("2026-11-01T16:30:00.000Z"))).toBe("2026-11-02");
    const deadline = deadlineFrom("2026-11-02T00:00:00.000Z", 40);
    expect(deadline).toBe("2026-11-02T00:40:00.000Z");
    expect(remainingSeconds(deadline, new Date("2026-11-02T00:30:00.000Z").getTime())).toBe(600);
    expect(remainingSeconds(deadline, new Date("2026-11-02T01:00:00.000Z").getTime())).toBe(0);
    expect(deadlineFrom("2026-11-02T00:00:00.000Z", 0)).toBeNull();
    expect(remainingSeconds(null)).toBeNull();
  });
});

describe("서버 채점 결과(정식 시험과 동일한 100점 기준)", () => {
  it("문항 배점 합계로 총점·점수 환산을 계산한다", () => {
    expect(totalPoints(questions)).toBe(100);
    expect(result.summary.question_count).toBe(20);
    expect(result.summary.correct_count).toBe(10);
    expect(result.summary.total_score).toBe(50);
    expect(result.summary.max_score).toBe(100);
    expect(result.summary.score_percent).toBe(50);
    expect(result.attempt.total_score).toBe(50);
    expect(result.attempt.max_score).toBe(100);
  });

  it("정답 번호·해설은 결과에 포함하지 않는다", () => {
    expect(result.reveal_answers).toBe(false);
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("correct_choice");
    expect(serialized).not.toContain("해설은 서버 전용");
    expect(result.rows.every((r) => typeof r.is_correct === "boolean")).toBe(true);
  });
});

describe("비회원 체험 결과 화면", () => {
  it("정식 성적과 분리 안내와 두 가지 이동 버튼만 보여 준다", () => {
    render(
      <MemoryRouter>
        <ExamResultView
          result={result}
          mode="guest"
          guestActions={
            <div>
              <a href="/korean-exams">다른 시험 풀어보기</a>
              <a href="/register">회원가입하고 계속 학습하기</a>
            </div>
          }
        />
      </MemoryRouter>
    );

    expect(screen.getByText("무료 체험 결과 · 정식 성적과 별도")).toBeTruthy();
    expect(screen.getByText("다른 시험 풀어보기")).toBeTruthy();
    expect(screen.getByText("회원가입하고 계속 학습하기")).toBeTruthy();
    // 회원 전용 메뉴·후기 영역은 체험 결과에 노출하지 않는다.
    expect(screen.queryByText("나의 시험 기록")).toBeNull();
    expect(screen.queryByText("시험 공유")).toBeNull();
    expect(screen.getByText(/무료 체험에서는 정답·해설을 공개하지 않습니다/)).toBeTruthy();
  });
});