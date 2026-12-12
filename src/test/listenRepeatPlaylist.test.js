import { describe, it, expect } from "vitest";
import {
  resolveSetNumber,
  groupPagesBySet,
  buildPlaylistPages,
  rangeLabelFromNumbers,
  pageLabel,
} from "@/lib/listenRepeatPlaylist";

// 🎧 공식 듣기교재 페이지/SET playlist 유틸 검증.
// 관리자가 저장한 ListenRepeatStep.sentences만 사용하며 페이지/문장 순서를 유지한다.

const step = (n, sentences, extra = {}) => ({
  step_number: n,
  set_number: 0,
  set_title: "",
  sentences,
  ...extra,
});

describe("resolveSetNumber", () => {
  it("set_number가 없으면 SET 미지정(0)으로 유지한다", () => {
    expect(resolveSetNumber({ step_number: 1, set_number: 0 })).toBe(0);
    expect(resolveSetNumber({ step_number: 2, set_number: 0 })).toBe(0);
    expect(resolveSetNumber({ step_number: 3, set_number: 0 })).toBe(0);
    expect(resolveSetNumber({ step_number: 10, set_number: 0 })).toBe(0);
  });

  it("관리자가 지정한 set_number를 우선한다", () => {
    expect(resolveSetNumber({ step_number: 1, set_number: 3 })).toBe(3);
    expect(resolveSetNumber({ step_number: 7, set_number: 2 })).toBe(2);
  });
});

describe("groupPagesBySet", () => {
  it("SET 미지정 페이지는 빠른 SET 그룹을 만들지 않는다", () => {
    const groups = groupPagesBySet(
      Array.from({ length: 10 }, (_, i) => step(i + 1, []))
    );
    expect(groups).toEqual([]);
  });

  it("SET 1 + SET 2 선택 시나리오처럼 SET 경계를 유지한다", () => {
    const groups = groupPagesBySet([
      step(1, [], { set_number: 1 }),
      step(2, [], { set_number: 1 }),
      step(3, [], { set_number: 2 }),
      step(4, [], { set_number: 2 }),
    ]);
    expect(groups.length).toBe(2);
    expect(groups[1].pages.map((p) => p.step_number)).toEqual([3, 4]);
  });

  it("그룹 내 첫 번째 set_title을 그룹 제목으로 사용한다", () => {
    const groups = groupPagesBySet([
      step(1, [], { set_number: 1, set_title: "기본 표현" }),
      step(2, [], { set_number: 1 }),
    ]);
    expect(groups[0].setTitle).toBe("기본 표현");
  });
});

describe("buildPlaylistPages", () => {
  const steps = [
    step(1, ["1-1", "1-2"]),
    step(2, ["2-1"]),
    step(3, ["3-1", "3-2"]),
    step(4, ["4-1"]),
  ];

  it("1+2페이지 playlist를 페이지·문장 순서대로 병합한다", () => {
    const playlist = buildPlaylistPages(steps, [1, 2]);
    expect(playlist.map((p) => p.label)).toEqual(["1페이지", "2페이지"]);
    expect(playlist.flatMap((p) => p.sentences)).toEqual(["1-1", "1-2", "2-1"]);
  });

  it("1+2+3+4페이지 playlist를 병합한다", () => {
    const playlist = buildPlaylistPages(steps, [4, 2, 1, 3]); // 순서가 섞여 입력돼도 정렬
    expect(playlist.map((p) => p.stepNumber)).toEqual([1, 2, 3, 4]);
    expect(playlist.flatMap((p) => p.sentences)).toEqual([
      "1-1",
      "1-2",
      "2-1",
      "3-1",
      "3-2",
      "4-1",
    ]);
  });

  it("단일 페이지 선택은 해당 페이지만 담는다", () => {
    expect(buildPlaylistPages(steps, [3]).length).toBe(1);
  });
});

describe("rangeLabelFromNumbers", () => {
  it("연속 구간을 압축해 표시한다", () => {
    expect(rangeLabelFromNumbers([1, 2])).toBe("1~2페이지");
    expect(rangeLabelFromNumbers([1, 2, 3, 4])).toBe("1~4페이지");
    expect(rangeLabelFromNumbers([1, 10])).toBe("1, 10페이지");
    expect(rangeLabelFromNumbers([])).toBe("");
  });
});

describe("pageLabel", () => {
  it("N페이지 형식으로 표시한다", () => {
    expect(pageLabel({ step_number: 1 })).toBe("1페이지");
  });
});