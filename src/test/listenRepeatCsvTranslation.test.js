import { describe, it, expect } from "vitest";
import {
  parseListenRepeatCsv,
  buildListenRepeatCsvPayload,
  buildListenRepeatBackupCsv,
} from "@/lib/listenRepeatCsv";
import { buildPlaylistPages } from "@/lib/listenRepeatPlaylist";

// CSV 번역(영어뜻 / 한국어뜻) 저장·보존 규칙 검증.
// 기존 CSV(번역 없음)와 기존 교재 데이터가 그대로 유지되는지도 함께 확인한다.

const KO_CSV = [
  "페이지번호,페이지제목,SET번호,SET제목,문장번호,한국어문장,영어뜻",
  "1,인사,1,기본,1,안녕하세요,Hello",
  "1,인사,1,기본,2,감사합니다,Thank you",
].join("\n");

const EN_CSV = [
  "페이지번호,문장번호,한국어문장,한국어뜻",
  "1,1,Hello,안녕하세요",
  "1,2,Thank you,감사합니다",
].join("\n");

describe("parseListenRepeatCsv — 번역 컬럼", () => {
  it("영어뜻 컬럼은 한국어 원문 교재(ko) 번역으로 읽는다", () => {
    const result = parseListenRepeatCsv(KO_CSV);
    expect(result.ok).toBe(true);
    expect(result.pages[0].translation_language).toBe("ko");
    expect(result.pages[0].sentences.map((s) => s.translation)).toEqual(["Hello", "Thank you"]);
  });

  it("한국어뜻 컬럼은 영어 원문 교재(en) 번역으로 읽는다", () => {
    const result = parseListenRepeatCsv(EN_CSV);
    expect(result.ok).toBe(true);
    expect(result.pages[0].translation_language).toBe("en");
    expect(result.pages[0].sentences.map((s) => s.translation)).toEqual(["안녕하세요", "감사합니다"]);
  });

  it("기존 CSV(번역 없음)는 그대로 통과하고 translation_language는 null", () => {
    const csv = ["페이지번호,문장번호,한국어문장", "1,1,안녕하세요"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.pages[0].translation_language).toBe(null);
    expect(result.pages[0].sentences[0]).toEqual({ no: 1, text: "안녕하세요", translation: "" });
  });

  it("영어뜻과 한국어뜻을 함께 쓰면 오류", () => {
    const csv = ["페이지번호,문장번호,한국어문장,영어뜻,한국어뜻", "1,1,안녕,Hello,안녕"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain("하나만");
  });

  it("번역이 비어 있는 문장도 오류 없이 원문만 저장된다", () => {
    const csv = ["페이지번호,문장번호,한국어문장,영어뜻", "1,1,안녕하세요,", "1,2,감사합니다,Thanks"].join("\n");
    const page = parseListenRepeatCsv(csv).pages[0];
    const payload = buildListenRepeatCsvPayload(page, null);
    expect(payload.sentences).toEqual(["안녕하세요", "감사합니다"]);
    expect(payload.sentence_translations).toEqual(["", "Thanks"]);
  });
});

describe("buildListenRepeatCsvPayload — 번역 저장/보존", () => {
  it("번역 컬럼이 있으면 sentence_translations와 language를 저장한다", () => {
    const page = parseListenRepeatCsv(EN_CSV).pages[0];
    const payload = buildListenRepeatCsvPayload(page, null);
    expect(payload.language).toBe("en");
    expect(payload.sentence_translations).toEqual(["안녕하세요", "감사합니다"]);
  });

  it("번역 컬럼이 없는 CSV는 기존 번역/언어를 보존한다(하위 호환)", () => {
    const csv = ["페이지번호,문장번호,한국어문장", "1,1,안녕하세요", "1,2,감사합니다"].join("\n");
    const page = parseListenRepeatCsv(csv).pages[0];
    const existing = {
      book_id: "b1",
      sentence_translations: ["Hello", "Thank you"],
      language: "ko",
    };
    const payload = buildListenRepeatCsvPayload(page, existing);
    expect(payload.sentence_translations).toEqual(["Hello", "Thank you"]);
    expect(payload.language).toBe("ko");
    expect(payload.book_id).toBe("b1");
  });

  it("번역이 하나도 없으면 빈 배열로 저장한다", () => {
    const csv = ["페이지번호,문장번호,한국어문장", "1,1,안녕하세요"].join("\n");
    const page = parseListenRepeatCsv(csv).pages[0];
    expect(buildListenRepeatCsvPayload(page, null).sentence_translations).toEqual([]);
  });
});

describe("buildListenRepeatBackupCsv — 번역 포함 백업", () => {
  it("번역이 있는 교재는 영어뜻 컬럼을 포함해 백업되고 다시 복원된다", () => {
    const steps = [
      {
        step_number: 1,
        title: "인사",
        set_number: 1,
        set_title: "기본",
        sentences: ["안녕하세요", "감사합니다"],
        sentence_translations: ["Hello", "Thank you"],
        language: "ko",
      },
    ];
    const csv = buildListenRepeatBackupCsv(steps);
    expect(csv.split("\n")[0]).toContain("영어뜻");
    const restored = parseListenRepeatCsv(csv);
    expect(restored.ok).toBe(true);
    expect(restored.pages[0].sentences.map((s) => s.translation)).toEqual(["Hello", "Thank you"]);
  });

  it("번역이 없는 기존 교재의 백업 헤더는 종전 6컬럼 그대로다", () => {
    const csv = buildListenRepeatBackupCsv([
      { step_number: 1, title: "인사", sentences: ["안녕하세요"], language: "ko" },
    ]);
    expect(csv.split("\n")[0]).toBe("페이지번호,페이지제목,SET번호,SET제목,문장번호,한국어문장");
  });
});

describe("buildPlaylistPages — 번역/언어 매핑", () => {
  it("번역은 문장과 같은 인덱스로 전달되고 언어 기본값은 ko", () => {
    const pages = buildPlaylistPages(
      [
        {
          step_number: 1,
          sentences: ["안녕하세요", "감사합니다"],
          sentence_translations: ["Hello", "Thank you"],
        },
      ],
      [1]
    );
    expect(pages[0].sentences).toEqual(["안녕하세요", "감사합니다"]);
    expect(pages[0].translations).toEqual(["Hello", "Thank you"]);
    expect(pages[0].language).toBe("ko");
  });

  it("영어 교재는 language=en, 번역이 없으면 빈 문자열을 유지한다", () => {
    const pages = buildPlaylistPages(
      [{ step_number: 3, language: "en", sentences: ["Hello"] }],
      [3]
    );
    expect(pages[0].language).toBe("en");
    expect(pages[0].translations).toEqual([""]);
  });
});