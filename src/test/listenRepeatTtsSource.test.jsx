import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";

// F-1D 음성 정제 검증: 전체재생/문장듣기 모든 TTS 경로에
// raw OCR이 아니라 cleanSentence(정제된 문장)만 전달되는지 확인한다.

const ttsMocks = vi.hoisted(() => ({
  playAll: vi.fn(),
  speakOne: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  stop: vi.fn(),
}));

const RAW_FIXTURE = vi.hoisted(() =>
  [
    "@# 저는 떡볶이를 먹고 있어요.    o 우월",
    "@3 저는 햄버거를 먹을 거예요.    6 5니",
    "6) 저는 피자를 먹었어요.    % 스토",
    "63) 저는 라면을 먹고 있어요.    ` 2",
    "63) 아버지는 비빔밥을 먹을 거예요.    고205",
  ].join("\n")
);

const CLEAN_SENTENCES = vi.hoisted(() => [
  "저는 떡볶이를 먹고 있어요.",
  "저는 햄버거를 먹을 거예요.",
  "저는 피자를 먹었어요.",
  "저는 라면을 먹고 있어요.",
  "아버지는 비빔밥을 먹을 거예요.",
]);

vi.mock("@/hooks/useListenRepeatTts", () => ({
  default: () => ({
    hasTtsSupport: true,
    hasKoreanVoice: true,
    status: "idle",
    currentIndex: -1,
    playAll: ttsMocks.playAll,
    speakOne: ttsMocks.speakOne,
    pause: ttsMocks.pause,
    resume: ttsMocks.resume,
    stop: ttsMocks.stop,
  }),
}));

vi.mock("@/components/SiteHeader", () => ({ default: () => null }));
vi.mock("@/components/SiteFooter", () => ({ default: () => null }));

vi.mock("@/lib/listenRepeatExtract", () => ({
  // 범용 엔진 진입점: { rawText, sentences, stats } 반환
  extractLearningUnitsFromImages: vi.fn(async () => ({
    rawText: RAW_FIXTURE,
    sentences: CLEAN_SENTENCES,
    stats: {},
  })),
  extractLearningUnitsFromPdf: vi.fn(async () => ({
    rawText: "",
    sentences: [],
    stats: {},
  })),
  cancelActiveExtraction: vi.fn(),
}));

import ListenAndRepeatPage from "@/pages/ListenAndRepeatPage";

async function renderWithExtraction() {
  render(<ListenAndRepeatPage />);
  const input = screen.getByLabelText("학습 자료 파일 선택");
  const file = new File(["x"], "page1.png", { type: "image/png" });
  Object.defineProperty(input, "files", { value: [file] });
  fireEvent.change(input);
  await waitFor(() => expect(screen.getByText("문장 듣기")).toBeInTheDocument());
}

describe("ListenAndRepeatPage — TTS 입력은 cleanSentence만", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    cleanup();
  });

  it("전체 재생 시 playAll에 정제된 문장 배열만 전달한다", async () => {
    await renderWithExtraction();

    fireEvent.click(screen.getByRole("button", { name: "전체 재생" }));
    expect(ttsMocks.playAll).toHaveBeenCalledTimes(1);
    const passed = ttsMocks.playAll.mock.calls[0][0];
    expect(passed).toEqual(CLEAN_SENTENCES);
    for (const s of passed) {
      expect(s).not.toMatch(/우월|5니|스토|고205/);
    }
  });

  it("문장 듣기 버튼은 해당 cleanSentence만 speakOne에 전달한다", async () => {
    await renderWithExtraction();

    // 문장 듣기 리스트에도 정제된 문장만 표시된다(textarea raw 제외)
    expect(screen.queryByText(/우월/, { selector: "p" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "1번 문장 듣기" }));
    // 학습이력 트래커 연동으로 onSentenceDone 옵션이 함께 전달된다
    expect(ttsMocks.speakOne.mock.calls[0][0]).toBe(CLEAN_SENTENCES[0]);
    expect(ttsMocks.speakOne.mock.calls[0][1]).toBe(1);
    expect(typeof ttsMocks.speakOne.mock.calls[0][2]?.onSentenceDone).toBe("function");
  });

  it("textarea(raw)는 유지되지만 raw가 TTS 경로로 직접 흐르지 않는다", async () => {
    await renderWithExtraction();

    const textarea = screen.getByRole("textbox");
    expect(textarea.value).toContain("o 우월"); // raw 표시 유지
    expect(ttsMocks.playAll).not.toHaveBeenCalled();
    expect(ttsMocks.speakOne).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "전체 재생" }));
    expect(ttsMocks.playAll.mock.calls[0][0]).toEqual(CLEAN_SENTENCES);
  });
});