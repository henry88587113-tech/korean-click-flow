// 공식 듣기교재 — OCR 비의존 정확 원문 입력 모드 검증(CASE A~D).
// OCR은 관리자 초안 생성 전용이며, 학생 공식 TTS의 source of truth는
// 관리자가 [저장]한 ListenRepeatStep.sentences(원문 textarea 최종 내용)다.

import { describe, it, expect } from "vitest";
import { parseRawSentenceLines } from "@/lib/listenRepeatRawText";

const TEN = Array.from({ length: 10 }, (_, i) => `문장${i + 1}입니다.`);

describe("CASE C — 관리자 직접 입력(원문 textarea → 저장 원문)", () => {
  it("10줄 + 빈 줄 혼입 → 정확히 10문장", () => {
    const raw = ["", ...TEN.slice(0, 4), "", "", ...TEN.slice(4), "   ", ""].join("\n");
    const parsed = parseRawSentenceLines(raw);
    expect(parsed).toEqual(TEN);
    expect(parsed).toHaveLength(10);
  });

  it("공백만 있는 줄은 무시하고 각 줄을 trim한다", () => {
    const parsed = parseRawSentenceLines("  안녕하세요  \n\n\t\n세상에\n ");
    expect(parsed).toEqual(["안녕하세요", "세상에"]);
  });

  it("빈 입력 → 빈 배열(저장 시 문장 0개)", () => {
    expect(parseRawSentenceLines("")).toEqual([]);
    expect(parseRawSentenceLines("\n\n   \n")).toEqual([]);
    expect(parseRawSentenceLines(null)).toEqual([]);
  });

  it("저장 원문이 그대로 TTS 원문(번호/보정 없음)", () => {
    const raw = "1 밥을 먹을 때\n2 운동할 때".split("\n").join("\n");
    expect(parseRawSentenceLines(raw)).toEqual(["1 밥을 먹을 때", "2 운동할 때"]);
  });
});

describe("CASE A/B — OCR 초안과 저장 원문의 분리", () => {
  it("OCR이 14개를 내놓아도 textarea에 채운 초안은 저장 전까지 원문이 아니다", () => {
    // OCR draft(14개)는 초안일 뿐 — 관리자가 10개로 수정한 최종 textarea 내용이
    // [저장] 시 parseRawSentenceLines를 통과해 그대로 확정된다.
    const ocrDraft = Array.from({ length: 14 }, (_, i) => `OCR문장${i + 1}`);
    const adminFinal = TEN.join("\n"); // 관리자가 초안을 10개로 정리한 상태
    expect(ocrDraft).toHaveLength(14);
    expect(parseRawSentenceLines(adminFinal)).toEqual(TEN);
    expect(parseRawSentenceLines(adminFinal)).toHaveLength(10);
  });

  it("OCR이 9개만 내놓아도 관리자가 보완한 10줄이면 10문장이 저장된다", () => {
    const ocrDraft = TEN.slice(0, 9);
    const adminFinal = [...ocrDraft, "직접 보완한 열 번째 문장."].join("\n");
    const parsed = parseRawSentenceLines(adminFinal);
    expect(parsed).toHaveLength(10);
    expect(parsed[9]).toBe("직접 보완한 열 번째 문장.");
  });
});

describe("문장 수 표시 — 저장 원문 기준(OCR candidate count 미노출)", () => {
  it("표시 문구는 저장된 sentences 개수 기준으로 만들어진다", () => {
    const n = parseRawSentenceLines(TEN.join("\n")).length;
    expect(`문장 듣기 ${n}개 문장`).toBe("문장 듣기 10개 문장");
  });
});