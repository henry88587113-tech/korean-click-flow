import React from "react";
import { it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import ListenRepeatStepInputTabs from "@/components/admin/listen-repeat/ListenRepeatStepInputTabs";
vi.mock("@/api/base44Client", () => ({
  base44: { entities: { ListenRepeatStep: { filter: vi.fn(async () => ({ items: [] })) } } },
}));
it("dbg2", async () => {
  render(<ListenRepeatStepInputTabs book={{ id: "b1", title: "T" }} steps={[]} onApply={vi.fn()} />);
  fireEvent.mouseDown(screen.getByText("② CSV 일괄 업로드"));
  const input = await screen.findByLabelText("CSV 파일 업로드");
  const inputEl = input.closest("input[type=file]") || document.querySelector("input[type=file]");
  const csv = [
    "페이지번호,페이지제목,SET번호,SET제목,문장번호,한국어문장",
    "2,인사,1,SET 1,1,안녕하세요",
    "2,인사,1,SET 1,2,반갑습니다",
    "3,자기소개,1,SET 1,1,감사합니다",
  ].join("\n");
  const file = new File([csv], "sample.csv", { type: "text/csv" });
  let t = null;
  try { t = await file.text(); } catch (e) { t = "ERR:" + e.message; }
  console.log("FILE_TEXT_OK:", t.slice(0, 30));
  fireEvent.change(inputEl, { target: { files: [file] } });
  await waitFor(() => {
    expect(document.body.innerHTML).toMatch(/미리보기|오류|읽지 못했/);
  });
  console.log(
    "STATE:",
    document.body.innerHTML.includes("총:") ? document.body.innerHTML.match(/총:[^<]*/)[0] : "NO_PREVIEW"
  );
});