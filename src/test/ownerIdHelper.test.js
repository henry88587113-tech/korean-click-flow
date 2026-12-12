import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "fs";
import { join, resolve } from "path";
import process from "node:process";
import { effectiveOwnerId, isServiceCreated } from "@/lib/ownerId";

/**
 * B-3B Atomic Cutover — 소유자 식별 헬퍼 테스트
 *
 * - legacy record: { created_by_id: user, owner_user_id: 없음 } → created_by_id
 * - new record(service-role 저장): { created_by_id: "service_*", owner_user_id: user } → owner_user_id
 * - backend 단일 원본(base44/shared/ownerId.ts)은 Deno 전용이라 vitest에서 직접 실행 불가 →
 *   소스 미러링으로 계약 동일성을 검증한다(reduce확신 방식: reviewRlsSecurity.test.jsx와 동일).
 */

const ROOT = resolve(process.cwd());
const SHARED_OWNER_ID_PATH = join(ROOT, "base44", "shared", "ownerId.ts");
const sharedOwnerIdSrc = readFileSync(SHARED_OWNER_ID_PATH, "utf-8");

describe("effectiveOwnerId (frontend 미러 실행)", () => {
  it("legacy record → created_by_id 반환", () => {
    expect(effectiveOwnerId({ created_by_id: "user-1" })).toBe("user-1");
  });

  it("new record → owner_user_id 반환 (created_by_id가 service 식별자여도)", () => {
    expect(
      effectiveOwnerId({ created_by_id: "service_xyz", owner_user_id: "user-2" })
    ).toBe("user-2");
  });

  it("owner_user_id가 빈 값이면 created_by_id로 fallback", () => {
    expect(effectiveOwnerId({ created_by_id: "user-3", owner_user_id: "" })).toBe("user-3");
    expect(effectiveOwnerId({ created_by_id: "user-3", owner_user_id: null })).toBe("user-3");
  });

  it("둘 다 없으면 null", () => {
    expect(effectiveOwnerId({})).toBeNull();
    expect(effectiveOwnerId(null)).toBeNull();
    expect(effectiveOwnerId("not-an-object")).toBeNull();
  });

  it("isServiceCreated — service_ 접두사 식별", () => {
    expect(isServiceCreated({ created_by_id: "service_abc" })).toBe(true);
    expect(isServiceCreated({ created_by_id: "user-1" })).toBe(false);
    expect(isServiceCreated({})).toBe(false);
  });
});

describe("backend 단일 원본(base44/shared/ownerId.ts) 계약 미러링", () => {
  it("effectiveOwnerId export 존재", () => {
    expect(sharedOwnerIdSrc).toContain("export function effectiveOwnerId");
    expect(sharedOwnerIdSrc).toContain("export function isServiceCreated");
    expect(sharedOwnerIdSrc).toContain("export async function filterByOwner");
  });

  it("owner_user_id 우선 판정 순서 동일 (frontend 미러와 계약 일치)", () => {
    // effectiveOwnerId 함수 본문 안에서 owner_user_id 분기가 created_by_id 분기보다 먼저 나와야 한다.
    const fnStart = sharedOwnerIdSrc.indexOf("export function effectiveOwnerId");
    const fnBody = sharedOwnerIdSrc.slice(fnStart, sharedOwnerIdSrc.indexOf("}", fnStart + 1000));
    const ownerFirst = fnBody.indexOf("owner_user_id");
    const createdFirst = fnBody.indexOf("created_by_id");
    expect(ownerFirst).toBeGreaterThan(-1);
    expect(ownerFirst).toBeLessThan(createdFirst);
  });

  it("filterByOwner — legacy(created_by_id) + new(owner_user_id) dual 쿼리 계약", () => {
    expect(sharedOwnerIdSrc).toMatch(/created_by_id:\s*userId/);
    expect(sharedOwnerIdSrc).toMatch(/owner_user_id:\s*userId/);
  });
});

describe("filterByOwner dual-filter dedupe (mock으로 계약 재현)", () => {
  // shared filterByOwner와 동일 알고리즘을 mock으로 재현해 dedupe 계약을 검증한다.
  async function filterByOwnerMirror(entity, userId, query, sort, limit, skip, fields) {
    const [byCreated, byOwner] = await Promise.all([
      entity.filter({ ...query, created_by_id: userId }, sort, limit, skip, fields),
      entity.filter({ ...query, owner_user_id: userId }, sort, limit, skip, fields),
    ]);
    const seen = new Set();
    const out = [];
    for (const arr of [byCreated, byOwner]) {
      for (const r of Array.isArray(arr) ? arr : []) {
        if (!r || typeof r !== "object" || !r.id || seen.has(r.id)) continue;
        seen.add(r.id);
        out.push(r);
      }
    }
    return out;
  }

  it("legacy + new 두 쿼리를 병렬 실행하고 id 기준 dedupe한다", async () => {
    const calls = [];
    const client = {
      filter: async (query, sort, limit, skip, fields) => {
        calls.push({ query, sort, limit, skip, fields });
        if (query.created_by_id === "u1") {
          return [
            { id: "a1", created_by_id: "u1" },
            { id: "a2", created_by_id: "u1" },
          ];
        }
        return [{ id: "a2", owner_user_id: "u1", created_by_id: "service_x" }];
      },
    };
    const rows = await filterByOwnerMirror(
      client,
      "u1",
      { completion_status: "completed" },
      "-created_date",
      5,
      0,
      ["id"]
    );
    expect(calls).toHaveLength(2);
    expect(calls[0].query).toEqual({ completion_status: "completed", created_by_id: "u1" });
    expect(calls[1].query).toEqual({ completion_status: "completed", owner_user_id: "u1" });
    // a2는 양쪽에 겹치므로 1건만 유지
    expect(rows.map((r) => r.id)).toEqual(["a1", "a2"]);
  });

  it("빈 결과도 안전하게 배열로 반환한다", async () => {
    const rows = await filterByOwnerMirror({ filter: async () => [] }, "u1", {});
    expect(rows).toEqual([]);
  });
});