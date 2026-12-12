/**
 * 훈련세트 단계 관리 — ② CSV 일괄 업로드 탭 연결 테스트.
 * ListenRepeatCsvUpload(교재 듣기 관리와 동일 컴포넌트)가 탭에서 열리고,
 * 파일 선택 → 저장 전 미리보기(PAGE 수/문장 수)가 표시되는지 검증한다.
 * 실제 DB 저장은 일어나지 않는다(미리보기까지만).
 */
import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ListenRepeatStepInputTabs from "@/components/admin/listen-repeat/ListenRepeatStepInputTabs";

const mockStepFilter = vi.fn();
vi.mock("@/api/base44Client", () => ({
  base44: {
    entities: {
      ListenRepeatStep: {
        filter: (...args) => mockStepFilter(...args),
      },
    },
  },
}));

const book = { id: "book-1", title: "한국어 초급 1권 — 듣고 따라 말하기" };
const steps = [
  { id: "s1", book_id: "book-1", step_number: 1, title: "STEP 1", rawText: "문장1" },
  { id: "s2", book_id: "book-1", step_number: 2, title: "STEP 2", rawText: "문장2" },
];

const csvContent = [
  "페이지번호,페이지제목,SET번호,SET제목,문장번호,한국어문장",
  "2,인사,1,SET 1,1,안녕하세요",
  "2,인사,1,SET 1,2,반갑습니다",
  "3,자기소개,1,SET 1,1,감사합니다",
].join("\n");

const renderTabs = (props = {}) =>
  render(
    <ListenRepeatStepInputTabs
      book={book}
      steps={steps}
      onApply={vi.fn()}
      onSaveAll={vi.fn()}
      savingAll={false}
      saveAllMessage=""
      {...props}
    />
  );

beforeEach(() => {
  mockStepFilter.mockReset();
  mockStepFilter.mockResolvedValue({ items: steps });
});

describe("ListenRepeatStepInputTabs", () => {
  it("① 전체 원문 일괄 입력 탭이 기본으로 열리고 CSV 탭으로 전환된다", async () => {
    renderTabs();
    expect(screen.getByText("① 전체 원문 일괄 입력")).toBeTruthy();
    expect(screen.getByLabelText("전체 원문 일괄 입력")).toBeTruthy();
    fireEvent.mouseDown(screen.getByText("② CSV 일괄 업로드"));
    await waitFor(() => {
      expect(screen.getByText("CSV 파일 업로드")).toBeTruthy();
    });
  });

  it("CSV 탭의 저장 모드 기본값은 '기존 PAGE 유지'다", async () => {
    renderTabs();
    fireEvent.mouseDown(screen.getByText("② CSV 일괄 업로드"));
    const keep = await screen.findByText("기존 PAGE 유지 (권장)");
    expect(keep).toBeTruthy();
    expect(screen.getByText("전체 PAGE 교체")).toBeTruthy();
  });

  it("파일 선택 후 저장 전에 PAGE 수와 문장 수를 미리보기로 표시한다", async () => {
    renderTabs();
    fireEvent.mouseDown(screen.getByText("② CSV 일괄 업로드"));
    const input = await screen.findByLabelText("CSV 파일 업로드");
    const inputEl = input.closest("input[type=file]") || document.querySelector("input[type=file]");
    // jsdom에는 File.text()가 없어 text()만 대체한 파일 객체를 사용한다.
    // (브라우저의 실제 File.text()는 교재 듣기 관리 화면에서 운영 중으로 검증됨)
    const file = { name: "sample.csv", text: async () => csvContent };
    fireEvent.change(inputEl, { target: { files: [file] } });
    await waitFor(() => {
      expect(screen.getByText(/총: 2 PAGE · 3문장/)).toBeTruthy();
    });
    // 저장 전 미리보기 — PAGE 번호는 CSV 입력 값 그대로 표시된다(자동 재매김 없음).
    expect(screen.getByText(/PAGE 2 · 인사 · 2문장/)).toBeTruthy();
    expect(screen.getByText(/PAGE 3 · 자기소개 · 1문장/)).toBeTruthy();
  });
});