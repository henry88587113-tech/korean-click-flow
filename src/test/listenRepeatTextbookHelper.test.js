/**
 * 듣고 따라 말하기 공용 헬퍼 테스트(base44/shared/listenRepeatTextbook.ts).
 * PATCH: Base44 SDK filter 응답이 배열 또는 {items:[...]} 두 형태 모두 올 수 있으므로
 * 공용 unwrap을 통해 실제 STEP 기반 집계(page_count·sentence_count·listen_repeat_available)가
 * 0건으로 오판되지 않음을 검증한다(0 PAGE 집계 버그 회귀 방지).
 */
import { describe, it, expect, vi } from "vitest";

const {
  getActiveListenRepeatBookMap,
  getActiveListenRepeatStepsFlat,
  summarizeStepsByBook,
  buildListenRepeatAvailability,
} = await import(/* @vite-ignore */ "../../base44/shared/listenRepeatTextbook.ts");

describe("listenRepeatTextbook SDK 응답 호환", () => {
  it("filter가 배열을 직접 반환해도 PAGE/문장 집계를 정상 처리한다", async () => {
    const service = {
      entities: {
        ListenRepeatBook: {
          filter: vi.fn(async () => [
            { id: "b1", textbook_id: "tb1", active: true, sort_order: 0 },
          ]),
        },
        ListenRepeatStep: {
          filter: vi.fn(async () => [
            { id: "s1", book_id: "b1", step_number: 1, active: true, sentences: ["가", "나"] },
            { id: "s2", book_id: "b1", step_number: 2, active: true, sentences: ["다"] },
          ]),
        },
      },
    };

    const bookMap = await getActiveListenRepeatBookMap(service, ["tb1"]);
    const steps = await getActiveListenRepeatStepsFlat(service, ["b1"]);
    const summary = summarizeStepsByBook(steps);
    const availability = buildListenRepeatAvailability("tb1", bookMap, summary);

    expect(steps).toHaveLength(2);
    expect(summary.get("b1")).toEqual({ page_count: 2, sentence_count: 3 });
    expect(availability.listen_repeat_available).toBe(true);
    expect(availability.listen_repeat_book_id).toBe("b1");
    expect(availability.listen_repeat_page_count).toBe(2);
  });

  it("filter가 {items}를 반환해도 동일하게 처리한다", async () => {
    const service = {
      entities: {
        ListenRepeatBook: {
          filter: vi.fn(async () => ({
            items: [{ id: "b1", textbook_id: "tb1", active: true, sort_order: 0 }],
          })),
        },
        ListenRepeatStep: {
          filter: vi.fn(async () => ({
            items: [{ id: "s1", book_id: "b1", step_number: 1, active: true, sentences: ["가"] }],
          })),
        },
      },
    };
    const bookMap = await getActiveListenRepeatBookMap(service, ["tb1"]);
    const steps = await getActiveListenRepeatStepsFlat(service, ["b1"]);
    expect(bookMap.get("tb1")?.id).toBe("b1");
    expect(steps).toHaveLength(1);
  });

  it("빈/알 수 없는 응답은 0건으로 안전 처리한다", async () => {
    const service = {
      entities: {
        ListenRepeatBook: { filter: vi.fn(async () => null) },
        ListenRepeatStep: { filter: vi.fn(async () => undefined) },
      },
    };
    const bookMap = await getActiveListenRepeatBookMap(service, ["tb1"]);
    const steps = await getActiveListenRepeatStepsFlat(service, ["b1"]);
    expect(bookMap.size).toBe(0);
    expect(steps).toEqual([]);
  });
});