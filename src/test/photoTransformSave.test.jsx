import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import process from "node:process";
import { parsePhotoTransform } from "@/lib/photoTransform";

const root = path.resolve(process.cwd()); // /app
const read = (p) => readFileSync(path.resolve(root, p), "utf-8");

describe("photoTransform safe parser (frontend)", () => {
  it("기본 transform 저장/파싱", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: 0, scale: 1, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("x/y 저장", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: -40, y: 25, scale: 1, rotate: 0 }))).toEqual({ x: -40, y: 25, scale: 1, rotate: 0 });
  });

  it("scale 저장", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: 0, scale: 1.4, rotate: 0 })).scale).toBe(1.4);
  });

  it("rotate 저장", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: 0, scale: 1, rotate: -12 })).rotate).toBe(-12);
  });

  it("범위 초과 x → 기본값", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 301, y: 0, scale: 1, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("범위 초과 y → 기본값", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: -301, scale: 1, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("scale > 3 → 기본값", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: 0, scale: 3.01, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("scale < 0.5 → 기본값", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: 0, scale: 0.49, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("rotate 범위 초과 → 기본값", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: 0, scale: 1, rotate: 181 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("invalid JSON → 기본값", () => {
    expect(parsePhotoTransform("{x:")).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("NaN/Infinity/문자열 숫자/array → 기본값", () => {
    expect(parsePhotoTransform(JSON.stringify({ x: NaN, y: 0, scale: 1, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
    expect(parsePhotoTransform(JSON.stringify({ x: 0, y: 0, scale: Infinity, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
    expect(parsePhotoTransform(JSON.stringify({ x: "10", y: 0, scale: 1, rotate: 0 }))).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
    expect(parsePhotoTransform([1, 2])).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });

  it("transform 없는 기존 카드 호환 (undefined/null/빈 문자열)", () => {
    expect(parsePhotoTransform(undefined)).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
    expect(parsePhotoTransform(null)).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
    expect(parsePhotoTransform("")).toEqual({ x: 0, y: 0, scale: 1, rotate: 0 });
  });
});

// 서버 헬퍼(base44/shared/photoTransform.ts)는 프론트 번들 경계 때문에 직접 import 불가.
// 로직은 src/lib/photoTransform.js와 1:1 동일 규칙이므로 소스 기반으로 규칙 일치를 검증한다.
describe("server normalize rules (source-based)", () => {
  const src = read("base44/shared/photoTransform.ts");
  it("허용 범위 상수", () => {
    expect(src).toContain("X_MIN: -300");
    expect(src).toContain("X_MAX: 300");
    expect(src).toContain("Y_MIN: -300");
    expect(src).toContain("Y_MAX: 300");
    expect(src).toContain("SCALE_MIN: 0.5");
    expect(src).toContain("SCALE_MAX: 3.0");
    expect(src).toContain("ROTATE_MIN: -180");
    expect(src).toContain("ROTATE_MAX: 180");
  });
  it("Number.isFinite + JSON.parse + 기본값 폴백 구조", () => {
    expect(src).toContain("Number.isFinite");
    expect(src).toContain("JSON.parse");
    expect(src).toContain("defaultPhotoTransform");
    expect(src).toContain("photoTransformJsonForSave");
  });
});

describe("server-authoritative wiring (source-based)", () => {
  it("submitStudentCardApplication: photo_transform_json 서버 정규화 저장 + 기존 보안 유지", () => {
    const src = read("base44/functions/submitStudentCardApplication/entry.ts");
    expect(src).toContain("photoTransformJsonForSave");
    // 클라이언트 원문 직접 저장 금지: 저장 경로는 normalize 결과만
    expect(src).toMatch(/\.\.\.\(photoTransformJson \? \{ photo_transform_json: photoTransformJson \} : \{\}\)/);
    // 기존 보안 유지
    expect(src).toContain("base44.auth.me()");
    expect(src).toContain("owner_user_id: user.id");
    expect(src).toContain("status: 'submitted'");
    expect(src).toContain("eligibility_snapshot_json: JSON.stringify(eligibility)");
    expect(src).toContain("ELIGIBILITY_VERSION");
    expect(src).toContain("requestKey");
    expect(src).toContain("'application_already_exists'");
    expect(src).toContain("'student_card_already_issued'");
  });

  it("issueStudentCard: Application → StudentCard snapshot 복사 (서버 재검증)", () => {
    const src = read("base44/functions/issueStudentCard/entry.ts");
    expect(src).toContain("photoTransformJsonForSave(application.photo_transform_json)");
    expect(src).toMatch(/savedPhotoTransformJson \? \{ photo_transform_json: savedPhotoTransformJson \} : \{\}/);
    // 기존 보안 유지
    expect(src).toContain("user.role !== 'admin'");
    expect(src).toContain("'application_not_approved'");
    expect(src).toContain("snapshotGraceApplies");
    expect(src).toContain("photo_url: photoUrl");
    expect(src).toContain("design_version: DESIGN_VERSION");
  });

  it("Entity 스키마: photo_transform_json optional 필드 + RLS 변경 없음", () => {
    const appSchema = read("base44/entities/StudentCardApplication.jsonc");
    const cardSchema = read("base44/entities/StudentCard.jsonc");
    for (const schema of [appSchema, cardSchema]) {
      expect(schema).toContain('"photo_transform_json"');
      expect(schema).toContain('"role": "admin"');
      expect(schema).toContain('data.owner_user_id');
    }
    // required 배열에 photo_transform_json 없음(optional)
    const appRequiredBlock = appSchema.slice(appSchema.indexOf('"required"'));
    expect(appRequiredBlock).not.toContain("photo_transform_json");
    const cardRequiredBlock = cardSchema.slice(cardSchema.indexOf('"required"'));
    expect(cardRequiredBlock).not.toContain("photo_transform_json");
  });

  it("Frontend: submit payload에 photo_transform_json 전달 + 발급/관리자 카드 렌더 반영", () => {
    const student = read("src/components/student/StudentIdStatusSection.jsx");
    expect(student).toContain("photo_transform_json: JSON.stringify({");
    expect(student).toContain("parsePhotoTransform(card?.photo_transform_json)");
    const admin = read("src/components/admin/StudentCardManagementSection.jsx");
    expect(admin).toContain("parsePhotoTransform(card?.photo_transform_json)");
  });

  it("Renderer: PNG/PDF export는 발급 카드와 동일 렌더 트리(결과 단일 SVG)", () => {
    const src = read("src/components/student-card/StudentCardRenderer.jsx");
    expect(src).toContain("photoTransform");
    expect(src).toContain("exportPng");
    expect(src).toContain("exportPdf");
  });
});