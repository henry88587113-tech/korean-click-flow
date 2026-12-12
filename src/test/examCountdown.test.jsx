// 시험 제한시간 카운트다운 표시 회귀 테스트
// - 서버가 준 남은 초를 MM:SS로 표시
// - 5분 이하일 때 빨간색 경고 스타일
// - 0초 도달 시 종료 콜백 1회 호출(자동 제출 트리거)
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import ExamCountdown, { formatCountdown } from "@/components/exams/ExamCountdown";

describe("ExamCountdown", () => {
  it("남은 시간을 MM:SS로 표시한다", () => {
    expect(formatCountdown(1800)).toBe("30:00");
    expect(formatCountdown(65)).toBe("01:05");
    expect(formatCountdown(0)).toBe("00:00");
  });

  it("5분 초과는 경고 색상이 아니다", () => {
    render(<ExamCountdown seconds={600} onExpire={() => {}} />);
    const timer = screen.getByRole("timer");
    expect(timer).toHaveTextContent("10:00");
    expect(timer.className).not.toContain("text-red-600");
  });

  it("5분 이하는 빨간색으로 경고한다", () => {
    render(<ExamCountdown seconds={300} onExpire={() => {}} />);
    const timer = screen.getByRole("timer");
    expect(timer).toHaveTextContent("05:00");
    expect(timer.className).toContain("text-red-600");
  });

  it("0초가 되면 종료 콜백을 한 번만 호출한다", () => {
    vi.useFakeTimers();
    const onExpire = vi.fn();
    render(<ExamCountdown seconds={2} onExpire={onExpire} />);
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(onExpire).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});