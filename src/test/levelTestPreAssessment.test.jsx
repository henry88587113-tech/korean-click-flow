import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

// 레벨테스트 사전 학습 경험 확인 — 자기평가 4문항 검증
// 1) 서버(shared)와 화면(lib)의 문항·선택지 값 일치
// 2) 진행 가능 판정(한글 인지 + 문장 읽기 가능)
// 3) 최초/최근 응답 파싱과 변경 항목 계산
// 4) 질문지 UI·저장, 안내 팝업 3버튼
// DB에는 아무것도 쓰지 않는다(저장 서비스는 모킹).

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  load: vi.fn(),
}));

vi.mock("@/services/levelTestPreAssessmentService", () => ({
  savePreAssessment: mocks.save,
  loadMyPreAssessment: mocks.load,
}));

import * as shared from "@shared/levelTestPreAssessment";
import * as clientLib from "@/lib/levelTestPreAssessment";
import LevelTestPreAssessment from "@/components/level-test/LevelTestPreAssessment";
import LevelTestNotReadyDialog from "@/components/level-test/LevelTestNotReadyDialog";

const ANSWERS = { hangul: "yes", reading: "yes", vocabulary: "10_50", study: "under_1m" };

function jsonOf(answers, answeredAt) {
  return JSON.stringify({ ...answers, answeredAt });
}

beforeEach(() => {
  mocks.save.mockReset();
  mocks.load.mockReset();
});

describe("사전 확인 문항 정의", () => {
  it("서버 진본과 화면 정의의 문항·선택지 값이 동일하다", () => {
    const shape = (list) => list.map((q) => [q.key, q.options.map((o) => o.value)]);
    expect(shape(clientLib.PRE_ASSESSMENT_QUESTIONS)).toEqual(shape(shared.PRE_ASSESSMENT_QUESTIONS));
  });

  it("4문항이며 각 문항 선택지 수가 요구와 같다", () => {
    const counts = clientLib.PRE_ASSESSMENT_QUESTIONS.map((q) => q.options.length);
    expect(clientLib.PRE_ASSESSMENT_QUESTIONS).toHaveLength(4);
    expect(counts).toEqual([3, 3, 5, 5]);
  });
});

describe("진행 가능 판정", () => {
  it("한글 인지 + 문장 읽기 가능일 때만 진행 대상이다", () => {
    expect(shared.isLevelTestEligible({ hangul: "yes", reading: "yes" })).toBe(true);
    expect(shared.isLevelTestEligible({ hangul: "yes", reading: "word_only" })).toBe(false);
    expect(shared.isLevelTestEligible({ hangul: "yes", reading: "no" })).toBe(false);
    expect(shared.isLevelTestEligible({ hangul: "partial", reading: "yes" })).toBe(false);
    expect(shared.isLevelTestEligible({ hangul: "no", reading: "yes" })).toBe(false);
    expect(shared.isLevelTestEligible(null)).toBe(false);
  });

  it("한글을 전혀 모르거나 읽을 수 없다고 답한 경우에만 한글 안내가 필요하다", () => {
    expect(shared.needsHangulGuide({ hangul: "no", reading: "yes" })).toBe(true);
    expect(shared.needsHangulGuide({ hangul: "yes", reading: "no" })).toBe(true);
    expect(shared.needsHangulGuide({ hangul: "no", reading: "no" })).toBe(true);
    expect(shared.needsHangulGuide({ hangul: "yes", reading: "yes" })).toBe(false);
    expect(shared.needsHangulGuide({ hangul: "partial", reading: "word_only" })).toBe(false);
    expect(shared.needsHangulGuide(null)).toBe(false);
    // 화면 정의(lib)도 같은 규칙을 쓴다.
    expect(clientLib.needsHangulGuide({ hangul: "no", reading: "yes" })).toBe(true);
    expect(clientLib.needsHangulGuide({ hangul: "yes", reading: "word_only" })).toBe(false);
  });

  it("'전혀 모름 / 읽을 수 없음' 응답도 정상 저장 대상이다", () => {
    const notReady = { hangul: "no", reading: "no", vocabulary: "under_10", study: "none" };
    expect(shared.isPreAnswersComplete(notReady)).toBe(true);
    expect(shared.validatePreAnswers(notReady).ok).toBe(true);
    expect(clientLib.isPreAnswersComplete(notReady)).toBe(true);
  });

  it("완료 판정은 정의된 선택지 값만 인정한다", () => {
    expect(shared.isPreAnswersComplete(ANSWERS)).toBe(true);
    expect(shared.isPreAnswersComplete({ ...ANSWERS, study: "" })).toBe(false);
    expect(shared.isPreAnswersComplete({ ...ANSWERS, hangul: "maybe" })).toBe(false);
  });

  it("서버 검증은 잘못된 값을 거부한다", () => {
    expect(shared.validatePreAnswers(ANSWERS).ok).toBe(true);
    expect(shared.validatePreAnswers({ ...ANSWERS, vocabulary: "lots" }).ok).toBe(false);
    expect(shared.validatePreAnswers(null).ok).toBe(false);
  });
});

describe("최초·최근 응답", () => {
  it("응답이 없으면 미응답 상태다", () => {
    const empty = shared.buildPreAssessment({});
    expect(empty.answered).toBe(false);
    expect(empty.eligible).toBe(false);
    expect(empty.latest).toBeNull();
  });

  it("최초와 최근 응답이 다르면 변경 항목을 계산한다", () => {
    const first = { hangul: "partial", reading: "word_only", vocabulary: "under_10", study: "none" };
    const latest = { hangul: "yes", reading: "yes", vocabulary: "under_10", study: "none" };
    const result = shared.buildPreAssessment({
      firstJson: jsonOf(first, "2026-10-01T00:00:00.000Z"),
      latestJson: jsonOf(latest, "2026-11-01T00:00:00.000Z"),
    });

    expect(result.answered).toBe(true);
    expect(result.eligible).toBe(true);
    expect(result.changed).toBe(true);
    expect(result.changes.map((c) => c.key)).toEqual(["hangul", "reading"]);
    expect(result.changes[0]).toMatchObject({ from: "조금 알고 있습니다", to: "네, 알고 있습니다" });
    expect(result.firstAnsweredAt).toBe("2026-10-01T00:00:00.000Z");
    expect(result.answeredAt).toBe("2026-11-01T00:00:00.000Z");
  });

  it("손상된 JSON은 미응답으로 처리한다", () => {
    expect(shared.parsePreAnswersJson("{oops")).toBeNull();
    expect(shared.buildPreAssessment({ latestJson: "{oops" }).answered).toBe(false);
  });
});

describe("질문지 UI", () => {
  it("미응답이면 4문항을 보여 주고 모두 답해야 저장할 수 있다", async () => {
    const onSaved = vi.fn();
    mocks.save.mockResolvedValue({ answered: true, latest: ANSWERS, eligible: true });

    render(<LevelTestPreAssessment preAssessment={null} onSaved={onSaved} />);

    clientLib.PRE_ASSESSMENT_QUESTIONS.forEach((q) => {
      const legend = screen.getByText(
        (_, el) => el?.tagName === "LEGEND" && (el.textContent || "").includes(q.title)
      );
      expect(legend).toBeInTheDocument();
    });

    const saveButton = screen.getByRole("button", { name: /저장하고 계속하기/ });
    expect(saveButton).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "네, 알고 있습니다" }));
    fireEvent.click(screen.getByRole("button", { name: "네, 읽을 수 있습니다" }));
    fireEvent.click(screen.getByRole("button", { name: "10~50개" }));
    fireEvent.click(screen.getByRole("button", { name: "1개월 미만" }));

    expect(saveButton).not.toBeDisabled();
    fireEvent.click(saveButton);

    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(ANSWERS));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it("응답이 있으면 요약과 '답변 수정'을 제공한다", () => {
    const preAssessment = shared.buildPreAssessment({
      latestJson: jsonOf(ANSWERS, "2026-11-01T00:00:00.000Z"),
      firstJson: jsonOf(ANSWERS, "2026-11-01T00:00:00.000Z"),
    });
    render(<LevelTestPreAssessment preAssessment={preAssessment} />);

    expect(screen.getByRole("button", { name: /답변 수정/ })).toBeInTheDocument();
    expect(screen.getByText("10~50개")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /저장하고 계속하기/ })).not.toBeInTheDocument();
  });

  it("한글 안내가 필요한 응답에만 안내 문구를 요약에 표시한다", () => {
    const notReady = { hangul: "no", reading: "no", vocabulary: "under_10", study: "none" };
    const notReadyPre = shared.buildPreAssessment({
      latestJson: jsonOf(notReady, "2026-11-01T00:00:00.000Z"),
      firstJson: jsonOf(notReady, "2026-11-01T00:00:00.000Z"),
    });
    const { unmount } = render(<LevelTestPreAssessment preAssessment={notReadyPre} />);
    expect(screen.getByText(/한글을 모르거나 읽기 어렵다고 답하셨습니다/)).toBeInTheDocument();
    unmount();

    const partial = { hangul: "partial", reading: "word_only", vocabulary: "under_10", study: "none" };
    const partialPre = shared.buildPreAssessment({
      latestJson: jsonOf(partial, "2026-11-01T00:00:00.000Z"),
      firstJson: jsonOf(partial, "2026-11-01T00:00:00.000Z"),
    });
    render(<LevelTestPreAssessment preAssessment={partialPre} />);
    expect(screen.queryByText(/한글을 모르거나 읽기 어렵다고 답하셨습니다/)).not.toBeInTheDocument();
  });
});

describe("안내 팝업", () => {
  it("요구 제목·문구와 3개 버튼(공부하기 / 계속하기 / 닫기)을 표시한다", () => {
    const onStudy = vi.fn();
    const onContinue = vi.fn();
    const onClose = vi.fn();

    render(
      <LevelTestNotReadyDialog
        open
        onOpenChange={() => {}}
        onStudyTextbook={onStudy}
        onContinue={onContinue}
        onClose={onClose}
      />
    );

    expect(screen.getByText("한글 기초 학습을 먼저 추천합니다")).toBeInTheDocument();
    expect(
      screen.getByText(/말문클릭은 한국어 말하기 훈련을 중심으로 게임과 교재를 제공하는 학습 플랫폼입니다/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/아직 한글을 모르거나 읽기 어렵다면 먼저 한글 자음·모음과 기초 읽기를 공부한 후/)
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /다시 답변하기/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /한글 교재로 공부하기/ }));
    fireEvent.click(screen.getByRole("button", { name: /레벨테스트 계속하기/ }));
    fireEvent.click(screen.getByRole("button", { name: /닫기/ }));

    expect(onStudy).toHaveBeenCalledTimes(1);
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("공통 진단이 미등록이면 이동하지 않고 미등록 안내를 보여 준다", () => {
    const onContinue = vi.fn();

    render(
      <LevelTestNotReadyDialog
        open
        onOpenChange={() => {}}
        onStudyTextbook={() => {}}
        onContinue={onContinue}
        onClose={() => {}}
        diagnosticRegistered={false}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /레벨테스트 계속하기/ }));

    expect(onContinue).not.toHaveBeenCalled();
    expect(screen.getByText(/공통 진단 세트가 아직 등록되지 않았습니다/)).toBeInTheDocument();
  });
});