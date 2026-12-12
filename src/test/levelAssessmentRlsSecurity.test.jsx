import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "fs";
import { join, resolve } from "path";
import process from "node:process";

/**
 * 1단계 B-4B — LevelAssessment / LevelAssessmentAnswer create 차단 보안 테스트
 *
 * Production DB를 건드리지 않는다 (소스 미러링 방식).
 *  1) Entity RLS: create는 admin-only(user_condition role=admin)이고
 *     created_by_id 기반 일반 사용자 create 규칙이 없어야 한다.
 *     read(본인+admin) / update·delete(admin-only)는 유지.
 *  2) Frontend 전수 스캔: src/에서 두 엔티티 직접 write(create/update/delete) 호출 부재.
 *  3) Runner/엔진 저장 기능 미구현 유지(신규 저장 경로 추가 금지 검증).
 */

const ROOT = resolve(process.cwd());

const LA_PATH = join(ROOT, "base44", "entities", "LevelAssessment.jsonc");
const LAA_PATH = join(ROOT, "base44", "entities", "LevelAssessmentAnswer.jsonc");

const la = JSON.parse(readFileSync(LA_PATH, "utf-8"));
const laa = JSON.parse(readFileSync(LAA_PATH, "utf-8"));

// ── src/ 전수 직접 write 스캔 ──────────────────────────────
function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else if (/\.(jsx?|tsx?)$/.test(name)) out.push(p);
  }
  return out;
}

const srcFiles = walk(join(ROOT, "src"));
const DIRECT_WRITE_RE =
  /LevelAssessment(Answer)?\.(create|update|delete|updateMany|deleteMany|bulkCreate)\b/;

describe("LevelAssessment RLS (create admin-only)", () => {
  it("A. create = user_condition role admin", () => {
    expect(la.rls.create).toEqual({ user_condition: { role: "admin" } });
  });

  it("B. created_by_id 기반 일반 사용자 create 규칙 제거", () => {
    expect(JSON.stringify(la.rls.create)).not.toContain("{{user.id}}");
  });

  it("C. read = 본인 + admin 유지", () => {
    expect(la.rls.read).toEqual({
      $or: [{ created_by_id: "{{user.id}}" }, { user_condition: { role: "admin" } }],
    });
  });

  it("D. update / delete = admin-only 유지", () => {
    expect(la.rls.update).toEqual({ user_condition: { role: "admin" } });
    expect(la.rls.delete).toEqual({ user_condition: { role: "admin" } });
  });

  it("E. 위조 final_level_code/completion_status 필드는 스키마 변경 없음", () => {
    expect(la.properties.final_level_code.enum).toContain("advanced_3");
    expect(la.properties.completion_status.enum).toContain("completed");
    // RLS만 변경되었으므로 required 필드 수 유지
    expect(la.required.length).toBe(14);
  });
});

describe("LevelAssessmentAnswer RLS (create admin-only)", () => {
  it("A. create = user_condition role admin", () => {
    expect(laa.rls.create).toEqual({ user_condition: { role: "admin" } });
  });

  it("B. created_by_id 기반 일반 사용자 create 규칙 제거", () => {
    expect(JSON.stringify(laa.rls.create)).not.toContain("{{user.id}}");
  });

  it("C. read = 본인 + admin 유지", () => {
    expect(laa.rls.read).toEqual({
      $or: [{ created_by_id: "{{user.id}}" }, { user_condition: { role: "admin" } }],
    });
  });

  it("D. update / delete = admin-only 유지", () => {
    expect(laa.rls.update).toEqual({ user_condition: { role: "admin" } });
    expect(laa.rls.delete).toEqual({ user_condition: { role: "admin" } });
  });
});

describe("Frontend 직접 WRITE 부재 (전수 스캔)", () => {
  it("src/ 전체에서 두 엔티티 직접 create/update/delete 호출 없음", () => {
    const hits = [];
    for (const f of srcFiles) {
      const src = readFileSync(f, "utf-8");
      if (DIRECT_WRITE_RE.test(src)) hits.push(f);
    }
    expect(hits).toEqual([]);
  });

  it("Runner에 신규 저장 경로 추가되지 않음 (미구현 유지)", () => {
    const runner = readFileSync(
      join(ROOT, "src", "pages", "LevelAssessmentRunner.jsx"),
      "utf-8"
    );
    expect(runner).not.toMatch(/entities\.LevelAssessment/);
    expect(runner).not.toMatch(/invoke|functions\./);
  });

  it("Backend functions에서 두 엔티티 생성·채점 경로 부재 (미구현 유지)", () => {
    const fnFiles = walk(join(ROOT, "base44", "functions"));
    const saveRe = /entities\.LevelAssessment(Answer)?\.(create|update|bulkCreate|updateMany|deleteMany)\b/;
    const hits = [];
    for (const f of fnFiles) {
      const src = readFileSync(f, "utf-8");
      if (saveRe.test(src)) hits.push(f);
    }
    expect(hits).toEqual([]);
  });
});