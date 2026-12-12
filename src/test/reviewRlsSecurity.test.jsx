import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { join, resolve } from "path";
import process from "node:process";

/**
 * 1단계 B-1 — Review 권한 보안 테스트 (mock/test 환경 전용)
 *
 * Production Review 데이터는 건드리지 않는다. 이 테스트는
 *  1) Review Entity의 RLS update 규칙이 admin-only인지 검증하고
 *  2) Frontend에 Review 엔티티 직접 쓰기(직접 update/create/delete)가 없는지,
 *  3) Backend의 Review 쓰기가 전부 asServiceRole 경로인지 검증한다.
 * 게임 코드(production)는 읽기만 하고 수정하지 않는다.
 */

const ROOT = resolve(process.cwd());
const REVIEW_ENTITY_PATH = join(ROOT, "base44", "entities", "Review.jsonc");

function listFilesRecursive(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const s = statSync(full);
    if (s.isDirectory()) {
      if (name === "node_modules" || name === ".git" || name === "dist") continue;
      listFilesRecursive(full, out);
    } else if (/\.(js|jsx|ts|tsx)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

describe("Review RLS 보안 규칙 (base44/entities/Review.jsonc)", () => {
  const entity = JSON.parse(readFileSync(REVIEW_ENTITY_PATH, "utf-8"));
  const rls = entity.rls;

  it("update 규칙이 admin-only (owner 직접 update 차단)", () => {
    expect(rls.update).toEqual({ user_condition: { role: "admin" } });
    // $or 패턴(작성자 허용)이 남아 있으면 안 된다
    expect(JSON.stringify(rls.update)).not.toContain("owner_user_id");
    expect(JSON.stringify(rls.update)).not.toContain("{{user.id}}");
  });

  it("A. status=published 직접 변경은 owner로는 불가능해야 함", () => {
    // update 규칙에 owner_user_id 조건이 없어야 owner 직접 시도가 거부된다
    const updateJson = JSON.stringify(rls.update);
    expect(updateJson).not.toContain("data.owner_user_id");
    expect(updateJson).toContain('"admin"');
  });

  it("B. is_featured = true 직접 변경 차단 (동일 - owner update 없음)", () => {
    expect(JSON.stringify(rls.update)).not.toContain("owner_user_id");
  });

  it("C. helpful_count = 99999 직접 변경 차단 (동일 - owner update 없음)", () => {
    expect(JSON.stringify(rls.update)).not.toContain("owner_user_id");
  });

  it("D. report_count 직접 변경 차단 (동일 - owner update 없음)", () => {
    expect(JSON.stringify(rls.update)).not.toContain("owner_user_id");
  });

  it("E. moderated_by / moderated_at 직접 변경 차단 (동일 - owner update 없음)", () => {
    expect(JSON.stringify(rls.update)).not.toContain("owner_user_id");
  });

  it("F. 관리자 update는 허용 (user_condition role=admin 유지)", () => {
    expect(rls.update.user_condition?.role).toBe("admin");
  });

  it("delete 규칙도 admin-only로 유지", () => {
    expect(rls.delete).toEqual({ user_condition: { role: "admin" } });
  });

  it("create 규칙이 admin-only (1단계 B-2 — 일반 사용자 직접 create 차단)", () => {
    expect(rls.create).toEqual({ user_condition: { role: "admin" } });
    expect(JSON.stringify(rls.create)).not.toContain("owner_user_id");
    expect(JSON.stringify(rls.create)).not.toContain("{{user.id}}");
  });

  it("B-2 A. 일반 사용자의 Review 직접 create은 거부 (owner 조건 부재)", () => {
    expect(JSON.stringify(rls.create)).not.toContain("data.owner_user_id");
    expect(rls.create.user_condition?.role).toBe("admin");
  });

  it("B-2 B. status=published 포함 직접 create 차단 (create 자체가 admin-only)", () => {
    // create 규칙에 owner 허용 조건이 없으므로 어떤 payload든 일반 사용자 create은 거부됨
    expect(JSON.stringify(rls.create)).not.toContain("owner_user_id");
  });

  it("B-2 C. is_featured=true 포함 직접 create 차단", () => {
    expect(JSON.stringify(rls.create)).not.toContain("owner_user_id");
  });

  it("B-2 D. helpful_count=99999 포함 직접 create 차단", () => {
    expect(JSON.stringify(rls.create)).not.toContain("owner_user_id");
  });

  it("B-2 E. moderation 필드(published_at/moderated_by/moderated_at/moderation_note) 포함 직접 create 차단", () => {
    expect(JSON.stringify(rls.create)).not.toContain("owner_user_id");
    expect(rls.create.user_condition?.role).toBe("admin");
  });

  it("B-2 F/G/H. submitReview 서버 경로 유지 — asServiceRole.create + status=pending 고정 + owner_user_id 서버 결정", () => {
    const fnPath = join(ROOT, "base44", "functions", "submitReview", "entry.ts");
    const src = readFileSync(fnPath, "utf-8");
    // owner는 서버가 auth.me()로 결정 — 클라이언트 입력이 아님
    expect(src).toContain("owner_user_id: user.id");
    // status는 pending으로 고정 — 클라이언트가 published를 지정할 수 없음
    expect(src).toMatch(/status:\s*"pending"/);
    // 생성은 asServiceRole 경로로만
    expect(src).toContain("asServiceRole.entities.Review.create");
  });

  it("B-2 I. service-role create는 정상 유지 (asServiceRole이 admin 권한으로 통과)", () => {
    // create 규칙은 user_condition(role=admin)만 검사하므로 service-role 호출은 차단되지 않음
    expect(Object.keys(rls.create)).toEqual(["user_condition"]);
  });

  it("B-2 J. B-1의 owner 직접 update 차단이 유지됨", () => {
    expect(rls.update).toEqual({ user_condition: { role: "admin" } });
  });

  it("read 규칙은 변경하지 않음 (본인 + admin + published)", () => {
    const readJson = JSON.stringify(rls.read);
    expect(readJson).toContain("owner_user_id");
    expect(readJson).toContain("published");
  });
});

describe("Review 직접 쓰기 경로 검증 (코드 스캔)", () => {
  it("H. Frontend에서 entities.Review.update/create/delete 직접 호출 없음", () => {
    const files = listFilesRecursive(join(ROOT, "src"));
    const offenders = [];
    for (const file of files) {
      if (file.includes("/test/")) continue; // 테스트 파일 제외
      const content = readFileSync(file, "utf-8");
      if (/entities\.Review\.(update|updateMany|bulkUpdate|create|bulkCreate|delete|deleteMany)\b/.test(content)) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("Backend의 모든 Review 쓰기는 asServiceRole 경로", () => {
    const files = listFilesRecursive(join(ROOT, "base44", "functions"));
    const offenders = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf-8").split("\n");
      lines.forEach((line, i) => {
        const m = line.match(/entities\.Review\.(update|updateMany|bulkUpdate|create|bulkCreate|delete|deleteMany)\b/);
        if (m && !line.includes("asServiceRole")) {
          // 같은 호출문이 여러 줄에 걸친 경우를 대비해 직전 줄도 검사
          const prev = lines[i - 1] || "";
          if (!prev.includes("asServiceRole")) {
            offenders.push(`${file}:${i + 1}: ${line.trim()}`);
          }
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});