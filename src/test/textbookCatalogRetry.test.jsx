/**
 * fetchTextbookCatalog 카탈로그 전용 안전 retry 테스트.
 * 실제 네트워크 없음 (base44Client mock).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockInvoke = vi.fn();
vi.mock("@/api/base44Client", () => ({
  base44: {
    functions: {
      invoke: (...args) => mockInvoke(...args),
    },
  },
}));

import { fetchTextbookCatalog } from "@/services/textbookService";

const OK_RESPONSE = { ok: true, items: [{ id: "tb_1", slug: "s1", title: "한국어 초보 A1-1" }], total: 1 };

describe("fetchTextbookCatalog — 카탈로그 전용 안전 retry", () => {
  beforeEach(() => {
    mockInvoke.mockReset();
  });

  it("1회 invoke 실패(network throw) 후 자동 재시도로 복구된다", async () => {
    mockInvoke
      .mockRejectedValueOnce(new Error("Network Error"))
      .mockResolvedValueOnce({ data: OK_RESPONSE });

    const result = await fetchTextbookCatalog({ sort: "latest" });
    expect(result.ok).toBe(true);
    expect(result.items).toHaveLength(1);
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });

  it("backend internal_error도 1회 자동 재시도로 복구한다", async () => {
    mockInvoke
      .mockResolvedValueOnce({ data: { ok: false, error: "internal_error", message: "boom" } })
      .mockResolvedValueOnce({ data: OK_RESPONSE });

    const result = await fetchTextbookCatalog({});
    expect(result.ok).toBe(true);
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });

  it("invoke 실패가 계속되면 최대 2회 재시도(총 3회) 후 실패를 반환한다 — 무한 retry 없음", async () => {
    mockInvoke.mockRejectedValue(new Error("Network Error"));

    await expect(fetchTextbookCatalog({})).rejects.toThrow("Network Error");
    expect(mockInvoke).toHaveBeenCalledTimes(3);
  });

  it("ok:false + internal_error가 계속되면 총 3회 시도 후 마지막 응답을 반환한다", async () => {
    const fail = { ok: false, error: "internal_error", message: "boom" };
    mockInvoke.mockResolvedValue({ data: fail });

    const result = await fetchTextbookCatalog({});
    expect(result.ok).toBe(false);
    expect(result.error).toBe("internal_error");
    expect(mockInvoke).toHaveBeenCalledTimes(3);
  });

  it("정상 응답은 재시도 없이 1회 호출로 반환한다", async () => {
    mockInvoke.mockResolvedValue({ data: OK_RESPONSE });

    const result = await fetchTextbookCatalog({ level: "beginner" });
    expect(result.ok).toBe(true);
    expect(mockInvoke).toHaveBeenCalledTimes(1);
    expect(mockInvoke).toHaveBeenCalledWith("getTextbookCatalog", {
      subject: "",
      level: "beginner",
      book_type: "",
      search: "",
      sort: "latest",
    });
  });
});