import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WordMatchExitModal from "@/components/games/WordMatchExitModal";

describe("WordMatchExitModal — 이탈 확인 모달", () => {
  it("제목/내용/버튼 라벨을 표시한다", () => {
    render(
      <WordMatchExitModal
        open
        title="게임을 나가시겠어요?"
        description="현재 진행 중인 게임 기록은 저장되지 않습니다."
        cancelLabel="계속하기"
        confirmLabel="나가기"
        onConfirm={() => {}}
        onCancel={() => {}}
      />
    );
    expect(screen.getByText("게임을 나가시겠어요?")).toBeTruthy();
    expect(screen.getByText("현재 진행 중인 게임 기록은 저장되지 않습니다.")).toBeTruthy();
    expect(screen.getByText("계속하기")).toBeTruthy();
    expect(screen.getByText("나가기")).toBeTruthy();
  });

  it("계속하기(취소) → onCancel 호출, 모달 유지 로직은 호출자가 담당", async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <WordMatchExitModal
        open
        title="게임을 끝낼까요?"
        description="아직 게임이 완료되지 않았습니다. 중간에 종료하면 이번 점수는 저장되지 않습니다."
        cancelLabel="계속 게임하기"
        confirmLabel="게임학습으로 이동"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    await userEvent.click(screen.getByText("계속 게임하기"));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("나가기/게임학습으로 이동 → onConfirm 호출", async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <WordMatchExitModal
        open
        title="게임을 나가시겠어요?"
        description="현재 진행 중인 게임 기록은 저장되지 않습니다."
        cancelLabel="계속하기"
        confirmLabel="나가기"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    await userEvent.click(screen.getByText("나가기"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });
});