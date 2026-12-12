import { describe, expect, it } from "vitest";
import sceneFactsData from "../data/imageWordV5SceneFacts.json";
import { extractConceptTokens, judgeDeterministic } from "../../base44/shared/imageSceneMeaningGroups.ts";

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

describe("image scene V5 sentence patch V5 - Korean light verb broadening", () => {
  it("accepts common noun+하다 computer expressions", () => {
    expect(judge("IMG_030", "남자는 컴퓨터를 하고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_030", "남자가 컴퓨터를 해요")?.accepted).toBe(true);
    expect(judge("IMG_030", "남자는 컴퓨터를 사용하고 있어요")?.accepted).toBe(true);
    expect(extractConceptTokens("남자는 컴퓨터를 하고 있어요")).toContain("USE");
  });

  it("accepts common noun+하다 sports expressions", () => {
    expect(judge("IMG_044", "선수들은 농구를 하고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_044", "농구선수들이 농구를 해요")?.accepted).toBe(true);
    expect(judge("IMG_044", "선수들이 경기를 하고 있어요")?.accepted).toBe(true);
    expect(extractConceptTokens("선수들은 농구를 하고 있어요")).toContain("COMPETE");
  });

  it("keeps noun+하다 semantic safety", () => {
    expect(judge("IMG_044", "농구공이 농구를 하고 있어요")?.accepted).toBe(false);
    expect(judge("IMG_030", "컴퓨터가 컴퓨터를 하고 있어요")?.accepted).toBe(false);
    expect(judge("IMG_017", "커피가 컴퓨터를 하고 있어요")?.accepted).toBe(false);
  });

  it("does not turn arbitrary noun+하다 into a valid action", () => {
    expect(judge("IMG_030", "남자는 책상을 하고 있어요")?.accepted).toBe(false);
    expect(judge("IMG_044", "선수들은 골대를 하고 있어요")?.accepted).toBe(false);
  });

  it("keeps V4 broad positives", () => {
    expect(judge("IMG_017", "직원이 커피를 만들고 있어요")?.accepted).toBe(true);
    expect(judge("IMG_017", "커피가 탁자위에 있어요")?.accepted).toBe(true);
    expect(judge("IMG_044", "선수들이 앉아있어요")?.accepted).toBe(true);
    expect(judge("IMG_044", "관중들이 농구를 보고 있어요")?.accepted).toBe(true);
  });

  it("keeps V4 hard negatives", () => {
    const cases = [
      ["IMG_017", "커피가 사람을 마시고 있어요"],
      ["IMG_017", "직원이 커피를 편집하고 있어요"],
      ["IMG_012", "비행기가 남자를 보고 있어요"],
      ["IMG_009", "식탁이 음식을 즐겨요"],
      ["IMG_024", "과일이 사람을 사고 있어요"],
      ["IMG_044", "농구공이 관중을 보고 있어요"],
    ];
    for (const [img, sentence] of cases) expect(judge(img, sentence)?.accepted, sentence).toBe(false);
  });

  it("keeps duplicate equivalence between light-verb and explicit verb", () => {
    const first = judge("IMG_030", "남자는 컴퓨터를 하고 있어요");
    expect(first?.accepted).toBe(true);
    const second = judge("IMG_030", "남자는 컴퓨터를 사용하고 있어요", { priorKeys: [first.meaning_key] });
    expect(second?.duplicate).toBe(true);
    expect(second?.accepted).toBe(false);

    const sport1 = judge("IMG_044", "선수들은 농구를 하고 있어요");
    expect(sport1?.accepted).toBe(true);
    const sport2 = judge("IMG_044", "선수들이 경기를 하고 있어요", { priorKeys: [sport1.meaning_key] });
    expect(sport2?.duplicate).toBe(true);
    expect(sport2?.accepted).toBe(false);
  });
});
