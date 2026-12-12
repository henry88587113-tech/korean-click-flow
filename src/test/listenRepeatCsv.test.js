// 🎧 듣기 원문 CSV 검증/그룹화 유틸 테스트 — 관리자 CSV 일괄 업로드 규격 검증.
import { describe, it, expect } from "vitest";
import { parseListenRepeatCsv, buildListenRepeatCsvPayload } from "@/lib/listenRepeatCsv";

const HEADER = "페이지번호,페이지제목,SET번호,SET제목,문장번호,한국어문장";

describe("parseListenRepeatCsv — 정상 케이스", () => {
  it("기본 규격 파싱: PAGE 그룹 + 문장번호 오름차순", () => {
    const csv = [
      HEADER,
      "1,기본 표현,1,SET 1,1,저는 아침에 커피를 마셔요.",
      "1,기본 표현,1,SET 1,2,저는 버스를 타고 회사에 가요.",
      "2,문장 확장,1,SET 1,1,저는 아침에 커피를 마시고 회사에 가요.",
    ].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.pages).toHaveLength(2);
    expect(result.pages[0].page).toBe(1);
    expect(result.pages[0].pageTitle).toBe("기본 표현");
    expect(result.pages[0].setNumber).toBe(1);
    expect(result.pages[0].setTitle).toBe("SET 1");
    expect(result.pages[0].sentences.map((s) => s.text)).toEqual([
      "저는 아침에 커피를 마셔요.",
      "저는 버스를 타고 회사에 가요.",
    ]);
    expect(result.pages[1].sentences).toHaveLength(1);
  });

  it("문장번호가 뒤섞여 있어도 오름차순으로 정렬", () => {
    const csv = [HEADER, "1,,1,,3,세 번째", "1,,1,,1,첫 번째", "1,,1,,2,두 번째"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.pages[0].sentences.map((s) => s.text)).toEqual([
      "첫 번째",
      "두 번째",
      "세 번째",
    ]);
  });

  it("선택 컬럼(페이지제목/SET) 없이 최소 규격 허용", () => {
    const csv = "페이지번호,문장번호,한국어문장\n1,1,안녕하세요.";
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.pages[0].pageTitle).toBe("");
    expect(result.pages[0].setNumber).toBe(null);
  });

  it("따옴표 안 쉼표가 포함된 문장 처리", () => {
    const csv = `${HEADER}\n1,"회화 표현, 기본",1,,1,"안녕, 반가워요."`;
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(true);
    expect(result.pages[0].pageTitle).toBe("회화 표현, 기본");
    expect(result.pages[0].sentences[0].text).toBe("안녕, 반가워요.");
  });
});

describe("parseListenRepeatCsv — 검증 오류(행 번호 포함)", () => {
  it("필수 컬럼 누락", () => {
    const csv = "페이지번호,문장번호\n1,1";
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toContain("한국어문장");
  });

  it("빈 한국어문장 — 행 번호 표시", () => {
    const csv = [HEADER, "1,t,1,,1,정상 문장", "1,t,1,,2,"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.errors[0].row).toBe(3);
    expect(result.errors[0].message).toContain("한국어문장");
  });

  it("잘못된 페이지번호(음수/0/비숫자)", () => {
    const csv = [HEADER, "0,t,1,,1,문장", "x,t,1,,2,문장", "-1,t,1,,3,문장"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.errors).toHaveLength(3);
    expect(result.errors.every((e) => /페이지번호/.test(e.message))).toBe(true);
  });

  it("잘못된 문장번호(비숫자)", () => {
    const csv = [HEADER, "1,t,1,,A,문장"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.errors[0].row).toBe(2);
    expect(result.errors[0].message).toContain("문장번호");
  });

  it("같은 PAGE 내 중복 문장번호", () => {
    const csv = [HEADER, "1,t,1,,1,첫 문장", "1,t,1,,1,중복 문장"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.errors[0].row).toBe(3);
    expect(result.errors[0].message).toContain("중복");
  });

  it("중복 PAGE 구조 오류 — 같은 PAGE가 중간에 다시 나타남", () => {
    const csv = [HEADER, "1,t,1,,1,A", "2,t,1,,1,B", "1,t,1,,2,C"].join("\n");
    const result = parseListenRepeatCsv(csv);
    expect(result.ok).toBe(false);
    expect(result.errors[0].row).toBe(4);
    expect(result.errors[0].message).toContain("페이지 1");
  });
});

describe("buildListenRepeatCsvPayload", () => {
  it("기존 STEP이 있으면 기존 값으로 보완해 payload 구성", () => {
    const page = {
      page: 3,
      pageTitle: "이유 표현",
      setNumber: 2,
      setTitle: "",
      sentences: [{ no: 1, text: "비 때문에 못 갔어요." }],
    };
    const existing = {
      id: "step-3",
      book_id: "book-1",
      title: "PAGE 3",
      description: "기존 설명",
      set_number: 1,
      set_title: "SET 1",
      active: true,
    };
    const payload = buildListenRepeatCsvPayload(page, existing);
    expect(payload).toEqual({
      book_id: "book-1",
      step_number: 3,
      title: "이유 표현",
      description: "기존 설명",
      set_number: 2,
      set_title: "SET 1",
      sentences: ["비 때문에 못 갔어요."],
      // 번역/언어 필드 추가(2026-10-29): 번역 없는 CSV는 기존 값을 보존하고 언어는 ko 기본.
      sentence_translations: [],
      language: "ko",
      active: true,
      schema_version: 1,
    });
  });

  it("기존 STEP이 없으면 신규 생성 payload", () => {
    const page = {
      page: 4,
      pageTitle: "",
      setNumber: null,
      setTitle: "",
      sentences: [{ no: 2, text: "B" }, { no: 1, text: "A" }],
    };
    const payload = buildListenRepeatCsvPayload(page, null);
    expect(payload.title).toBe("PAGE 4");
    expect(payload.set_number).toBe(0);
    expect(payload.sentences).toEqual(["A", "B"]);
    expect(payload.active).toBe(true);
  });
});