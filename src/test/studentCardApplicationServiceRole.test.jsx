import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { resolve } from "path";
import process from "node:process";

/**
 * B-5B — StudentCardApplication 서버 권위 저장 전환 보안 테스트
 *
 * Production DB를 건드리지 않는다 (소스 미러링 방식).
 *  1) submitStudentCardApplication: service-role create 전환 확인
 *  2) owner_user_id / status / eligibility 스냅샷 서버 강제 유지
 *  3) 클라이언트 status/approved/snapshot/관리자 필드 위조 반영 부재
 *  4) 인증·중복 방지·자격 미달 거부 로직 유지
 *  5) RLS 미변경 (B-5C에서 별도 진행) + 본인/관리자 read 유지
 *  6) Frontend 직접 WRITE 부재 유지
 */

const ROOT = resolve(process.cwd());
const ENTRY_PATH = join2("base44", "functions", "submitStudentCardApplication", "entry.ts");
const ENTITY_PATH = join2("base44", "entities", "StudentCardApplication.jsonc");

function join2(...parts) {
  return parts.reduce((acc, p) => acc + "/" + p, ROOT).replace(/\/+/g, "/");
}

const src = readFileSync(ENTRY_PATH, "utf-8");
const entity = JSON.parse(readFileSync(ENTITY_PATH, "utf-8"));

describe("submitStudentCardApplication service-role 저장 전환 (B-5B)", () => {
  it("A. 최종 create가 asServiceRole 경로 사용", () => {
    expect(src).toMatch(
      /asServiceRole\.entities\.StudentCardApplication\.create\(/
    );
  });

  it("B. user-scope 직접 create 경로 부재", () => {
    expect(src).not.toMatch(
      /(?<!\w)base44\.entities\.StudentCardApplication\.create\(/
    );
  });

  it("C. auth.me() 인증 확인 유지", () => {
    expect(src).toMatch(/base44\.auth\.me\(\)/);
    expect(src).toMatch(/Unauthorized/);
  });

  it("D. owner_user_id 서버 강제 (user.id)", () => {
    expect(src).toMatch(/owner_user_id:\s*user\.id/);
  });

  it("E. status 'submitted' 서버 고정", () => {
    expect(src).toMatch(/status:\s*'submitted'/);
  });

  it("F. eligibility 스냅샷 서버 계산 (JSON.stringify + ELIGIBILITY_VERSION)", () => {
    expect(src).toMatch(/eligibility_snapshot_json:\s*JSON\.stringify\(eligibility\)/);
    expect(src).toMatch(/eligibility_version:\s*ELIGIBILITY_VERSION/);
    expect(src).toMatch(/computeStudentCardEligibility/);
  });

  it("G. 클라이언트 위조 필드 미반영 — create payload에 body/status spread 없음", () => {
    // create payload는 서버 고정 값만: owner_user_id/snapshot/version/request_key/photo/status/submitted_at/schema_version
    const start = src.indexOf("asServiceRole.entities.StudentCardApplication.create({");
    const end = src.indexOf("return Response.json", start);
    const payload = src.slice(start, end);
    expect(payload).toContain("owner_user_id: user.id");
    expect(payload).toContain("status: 'submitted'");
    expect(payload).not.toContain("reviewed_by");
    expect(payload).not.toContain("admin_note");
    expect(payload).not.toContain("issued_card_id");
    expect(payload).not.toContain("...body");
    expect(payload).not.toMatch(/status:\s*body/);
    expect(payload).toMatch(/eligibility_snapshot_json:\s*JSON\.stringify\(eligibility\)/);
    expect(payload).not.toMatch(/eligibility_snapshot_json:\s*(?:body|JSON\.parse)/);
  });

  it("H. 중복 신청 방지 유지 (application_already_exists)", () => {
    expect(src).toMatch(/application_already_exists/);
    expect(src).toMatch(/submitted',\s*'under_review',\s*'approved'/);
  });

  it("I. 자격 미달 거부 유지 (not_eligible / learning_in_progress)", () => {
    expect(src).toMatch(/not_eligible/);
    expect(src).toMatch(/learning_in_progress/);
    expect(src).toMatch(/gatePassed/);
    expect(src).toMatch(/allRequirementsMet/);
  });

  it("J. 최초 무료 발급 1회 강제 유지", () => {
    expect(src).toMatch(/student_card_already_issued/);
  });

  it("K. request_key 멱등 처리 유지", () => {
    expect(src).toMatch(/idempotent: true/);
  });
});

describe("StudentCardApplication RLS (B-5C: 직접 CREATE 차단)", () => {
  // RLS write 평가를 모의하는 최소 평가기 (Production DB 미사용)
  const evaluateCreate = (rlsRule, userRole, payload) => {
    // create 규칙이 data.* / created_by_id 기반 사용자 규칙이면 payload와 무관하게 허용 판정
    if (rlsRule && rlsRule.user_condition && rlsRule.user_condition.role === "admin") {
      return userRole === "admin";
    }
    if (rlsRule && rlsRule["data.owner_user_id"] === "{{user.id}}") return true;
    return false;
  };

  it("L. create = admin-only (일반 사용자 직접 CREATE 차단)", () => {
    expect(entity.rls.create).toEqual({ user_condition: { role: "admin" } });
  });

  it("L2. created_by_id / owner_user_id 기반 일반 사용자 create 규칙 제거", () => {
    expect(JSON.stringify(entity.rls.create)).not.toContain("{{user.id}}");
  });

  it.each([
    ["1. 일반 사용자 기본 CREATE", "user", { status: "submitted" }],
    ["2. approved 위조 CREATE", "user", { status: "approved" }],
    ["3. issued 위조 CREATE", "user", { status: "issued" }],
    ["4. 타인 owner_user_id 위조 CREATE", "user", { status: "submitted", owner_user_id: "victim-user-id" }],
    ["5. eligibility_snapshot 위조 CREATE", "user", { status: "submitted", eligibility_snapshot_json: '{"gatePassed":true}' }],
    ["6. 관리자 필드 위조 CREATE", "user", { status: "submitted", reviewed_by: "hacker", reviewed_at: "2026-01-01T00:00:00Z", issued_card_id: "card-1", admin_note: "x" }],
  ])("%s 거부", (_label, role, payload) => {
    expect(evaluateCreate(entity.rls.create, role, payload)).toBe(false);
  });

  it("7. admin CREATE 허용", () => {
    expect(evaluateCreate(entity.rls.create, "admin", { status: "submitted" })).toBe(true);
  });


  it("M. read = 본인(owner_user_id) + admin 유지", () => {
    expect(entity.rls.read).toEqual({
      $or: [
        { "data.owner_user_id": "{{user.id}}" },
        { user_condition: { role: "admin" } },
      ],
    });
  });

  it("N. update / delete = admin-only 유지", () => {
    expect(entity.rls.update).toEqual({ user_condition: { role: "admin" } });
    expect(entity.rls.delete).toEqual({ user_condition: { role: "admin" } });
  });

  it("O. update/delete가 client 위조 상태 전환을 허용하지 않음 (admin-only 유지)", () => {
    expect(JSON.stringify(entity.rls.update)).not.toContain("{{user.id}}");
  });
});

describe("Frontend 직접 WRITE 부재 유지", () => {
  it("P. src/에서 StudentCardApplication 직접 create/update/delete 호출 없음", () => {
    const re =
      /StudentCardApplication\.(create|update|delete|bulkCreate|updateMany|deleteMany|bulkUpdate)\b/;
    const hits = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory() && name !== "test") walk(p);
        else if (!st.isDirectory() && /\.(jsx?|tsx?)$/.test(name) && re.test(readFileSync(p, "utf-8"))) hits.push(p);
      }
    };
    walk(join(ROOT, "src"));
    expect(hits).toEqual([]);
  });
});