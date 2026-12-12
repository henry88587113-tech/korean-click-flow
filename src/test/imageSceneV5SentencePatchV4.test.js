import { describe, expect, it } from "vitest";
import sceneFactsData from "../data/imageWordV5SceneFacts.json";
import {
  extractConceptTokens,
  judgeDeterministic,
} from "../../base44/shared/imageSceneMeaningGroups.ts";

const images = sceneFactsData?.images || {};

function judge(img, input, { difficulty = "intermediate", priorKeys = [] } = {}) {
  return judgeDeterministic({
    input,
    acceptedRef: [],
    priorKeys,
    priorSentences: [],
    difficulty,
    sceneFacts: images[img]?.scene_facts || [],
  }).result;
}

describe("image scene V5 sentence patch V4", () => {
  it("accepts broad real-student cafe expressions", () => {
    expect(judge("IMG_017", "직원이 커피를 만들고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_017", "직원이 커피를 준비하고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_017", "커피를 만들고 있는 직원들")?.accepted).toBe(true);
    expect(judge("IMG_017", "커피가 탁자위에 있어요")?.accepted).toBe(true);
    expect(judge("IMG_017", "노트북이 테이블위에 있어요")?.accepted).toBe(true);
  });

  it("tolerates compact Korean spacing and demonstratives", () => {
    expect(judge("IMG_044", "선수들이 앉아있어요")?.accepted).toBe(true);
    expect(judge("IMG_015", "저여자는 신호등을 기다리고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_015", "신호등이 횡단보도근처에 있어요")?.accepted).toBe(true);
    expect(extractConceptTokens("신호등이 횡단보도근처에 있어요")).toContain("CROSSWALK");
  });

  it("supports common roles and sports descriptions", () => {
    expect(judge("IMG_044", "관중들이 농구를 보고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_044", "심판이 경기를 보고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_044", "선수가 셔츠를 입고 있어요")?.accepted).toBe(true);
  });

  it("keeps semantic hard negatives rejected", () => {
    const cases = [
      ["IMG_017", "커피가 사람을 마시고 있어요"],
      ["IMG_017", "직원이 커피를 편집하고 있어요"],
      ["IMG_017", "케이크가 여자와 이야기하고 있어요"],
      ["IMG_012", "비행기가 남자를 보고 있어요"],
      ["IMG_009", "식탁이 음식을 즐겨요"],
      ["IMG_024", "과일이 사람을 사고 있어요"],
      ["IMG_044", "농구공이 관중을 보고 있어요"],
    ];
    for (const [img, sentence] of cases) {
      expect(judge(img, sentence)?.accepted, `${img}: ${sentence}`).toBe(false);
    }
  });

  it("keeps paraphrase duplicate detection", () => {
    const first = judge("IMG_017", "직원이 커피를 만들고 있어요");
    expect(first?.accepted).toBe(true);
    const second = judge("IMG_017", "바리스타가 커피를 준비하고 있어요", {
      priorKeys: [first.meaning_key],
    });
    expect(second?.duplicate).toBe(true);
    expect(second?.accepted).toBe(false);
  });

  it("keeps advanced detail grounded in added information", () => {
    const simple = judge("IMG_017", "여자들이 카페에서 이야기하고 있어요", { difficulty: "advanced" });
    const detailed = judge(
      "IMG_017",
      "두 여자가 카페 테이블에 마주 보고 앉아 노트북을 가리키며 이야기하고 있어요",
      { difficulty: "advanced" }
    );
    expect(simple?.accepted).toBe(true);
    expect(detailed?.accepted).toBe(true);
    expect(detailed?.detail_level).toBeGreaterThanOrEqual(simple?.detail_level || 0);
  });
});
