/**
 * 듣기 학습 화면 번역 표시 회귀 테스트.
 * - 원문 아래에 번역이 표시된다(번역 없는 문장은 원문만).
 * - 영어 원문 교재(language=en)의 듣기 버튼은 영어(en-US) 음성으로 재생을 요청한다.
 *   한국어 교재는 기존대로 ko-KR 기본값을 사용한다(옵션 미전달).
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import SentenceList from "@/components/listen-repeat/SentenceList";
import OfficialPlaylistGroupedList from "@/components/listen-repeat/OfficialPlaylistGroupedList";
import ReaderPageListenPlayer from "@/components/textbooks/ReaderPageListenPlayer";

const playAll = vi.fn();
const speakOne = vi.fn();

vi.mock("@/hooks/useListenRepeatTts", () => ({
  default: () => ({
    status: "idle",
    currentIndex: -1,
    playAll,
    speakOne,
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
  }),
}));

vi.mock("@/hooks/useListenRepeatSessionTracker", () => ({
  default: () => ({
    setSource: vi.fn(),
    setSettings: vi.fn(),
    begin: vi.fn(),
    recordSentenceFinish: vi.fn(),
    onTtsStatus: vi.fn(),
    flush: vi.fn(),
  }),
  sourceConfigSignature: () => "sig",
}));

vi.mock("@/components/listen-repeat/PlaybackControls", () => ({
  default: () => <div data-testid="playback-controls" />,
}));

beforeEach(() => {
  playAll.mockClear();
  speakOne.mockClear();
});

describe("번역 표시", () => {
  it("SentenceList는 원문 아래에 번역을 표시하고, 번역이 없으면 원문만 표시한다", () => {
    render(
      <SentenceList
        sentences={["안녕하세요", "감사합니다"]}
        translations={["Hello", ""]}
        activeIndex={-1}
        onPlayOne={() => {}}
      />
    );
    expect(screen.getByText("안녕하세요")).toBeTruthy();
    expect(screen.getByText("Hello")).toBeTruthy();
    expect(screen.queryByText("감사합니다")).toBeTruthy();
    // 번역이 빈 문장은 번역 요소를 만들지 않는다.
    expect(screen.queryByText("감사합니다").nextElementSibling).toBeNull();
  });

  it("OfficialPlaylistGroupedList는 페이지 번역을 문장 아래에 표시한다", () => {
    render(
      <OfficialPlaylistGroupedList
        pages={[
          {
            label: "1페이지",
            stepNumber: 1,
            sentences: ["Hello"],
            translations: ["안녕하세요"],
          },
        ]}
        activeIndex={-1}
        onPlayOne={() => {}}
        onEditSentence={() => {}}
        onRemoveSentence={() => {}}
        onAddSentence={() => {}}
      />
    );
    expect(screen.getByText("안녕하세요")).toBeTruthy();
  });

  it("영어 원문 교재는 듣기 버튼이 영어 음성(en-US)으로 재생을 요청한다", () => {
    render(
      <ReaderPageListenPlayer
        bookId="book-en"
        bookTitle="영고"
        steps={[
          {
            id: "s1",
            step_number: 3,
            language: "en",
            sentences: ["Hello"],
            sentence_translations: ["안녕하세요"],
          },
        ]}
      />
    );
    expect(screen.getByText("안녕하세요")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hello 듣기" }));
    expect(speakOne).toHaveBeenCalledWith("Hello", 1, expect.objectContaining({ lang: "en-US" }));
  });

  it("한국어 교재(언어 미지정)는 기존대로 한국어 음성(ko-KR)으로 재생한다", () => {
    render(
      <ReaderPageListenPlayer
        bookId="book-ko"
        bookTitle="말문클릭"
        steps={[
          {
            id: "s1",
            step_number: 3,
            sentences: ["안녕하세요"],
            sentence_translations: ["Hello"],
          },
        ]}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "안녕하세요 듣기" }));
    expect(speakOne).toHaveBeenCalledWith(
      "안녕하세요",
      1,
      expect.objectContaining({ lang: "ko-KR" })
    );
  });
});