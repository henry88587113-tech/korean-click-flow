import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  isProfileCompleteServer,
  resolveStudentName,
  shouldNotifyProfileCompletion,
  buildProfileCompletedNotification,
  PROFILE_COMPLETED_SOURCE_TYPE,
  PROFILE_COMPLETED_TITLE,
  PROFILE_COMPLETED_LINK_URL,
} from "../../base44/shared/profileCompletionNotify.ts";

const FULL = {
  profile_image_url: "https://media.base44.com/a.png",
  english_name: "Hong Gildong",
  country_code: "KR",
  native_language: "ko",
  ui_language: "ko",
  nickname: "홍길동",
};

describe("isProfileCompleteServer — 서버 권위 완성 판정", () => {
  it("필수 5개 모두 있으면 완료", () => {
    expect(isProfileCompleteServer(FULL)).toBe(true);
  });

  it("필수(사진·이름·국가) 중 하나라도 비어 있으면 미완료", () => {
    expect(isProfileCompleteServer({ ...FULL, english_name: "", nickname: "" })).toBe(false);
    expect(isProfileCompleteServer({ ...FULL, profile_image_url: "  " })).toBe(false);
    expect(isProfileCompleteServer({ ...FULL, country_code: undefined })).toBe(false);
  });

  it("native_language·ui_language는 필수 아님(게임 시작 선택 항목)", () => {
    expect(isProfileCompleteServer({ ...FULL, native_language: null })).toBe(true);
    expect(isProfileCompleteServer({ ...FULL, ui_language: "" })).toBe(true);
    expect(isProfileCompleteServer({ ...FULL, native_language: "", ui_language: "" })).toBe(true);
  });

  it("english_name 없어도 nickname 있으면 완료(checkGameAccess와 일치)", () => {
    expect(isProfileCompleteServer({ ...FULL, english_name: "" })).toBe(true);
  });

  it("객체가 아니면 미완료", () => {
    expect(isProfileCompleteServer(null)).toBe(false);
    expect(isProfileCompleteServer(undefined)).toBe(false);
    expect(isProfileCompleteServer("x")).toBe(false);
  });
});

describe("resolveStudentName — 학생 표시 이름", () => {
  it("english_name 우선", () => {
    expect(resolveStudentName(FULL, "user@x.com")).toBe("Hong Gildong");
  });

  it("english_name 없으면 nickname", () => {
    expect(resolveStudentName({ ...FULL, english_name: "" }, "user@x.com")).toBe("홍길동");
  });

  it("둘 다 없으면 이메일 로컬파트", () => {
    expect(resolveStudentName({ ...FULL, english_name: "", nickname: "" }, "user@x.com")).toBe("user");
  });

  it("아무것도 없으면 신규 학생", () => {
    expect(resolveStudentName({}, "")).toBe("신규 학생");
    expect(resolveStudentName({}, null)).toBe("신규 학생");
  });
});

describe("shouldNotifyProfileCompletion — 최초 완료 전환 판정", () => {
  it("이전 미완료 → 저장 후 완료: 알림 대상", () => {
    const before = { ...FULL, english_name: "", nickname: "" }; // 이름 누락으로 미완료
    expect(shouldNotifyProfileCompletion(before, FULL, "user")).toBe(true);
  });

  it("프로필 최초 생성(이전 없음) + 완료: 알림 대상", () => {
    expect(shouldNotifyProfileCompletion(null, FULL, "user")).toBe(true);
  });

  it("관리자 계정은 알림 생성 제외", () => {
    expect(shouldNotifyProfileCompletion(null, FULL, "admin")).toBe(false);
    expect(shouldNotifyProfileCompletion({ ...FULL, english_name: "" }, FULL, "admin")).toBe(false);
  });

  it("이미 완료된 프로필 재저장: 알림 생성 안 함(소급 금지)", () => {
    expect(shouldNotifyProfileCompletion(FULL, FULL, "user")).toBe(false);
  });

  it("미완료 → 미완료(여전히 미완료): 알림 생성 안 함", () => {
    const before = { ...FULL, english_name: "", country_code: "" };
    const after = { ...FULL, country_code: "" };
    expect(shouldNotifyProfileCompletion(before, after, "user")).toBe(false);
  });

  it("부분 저장(기존 필드 병합)으로 완료 전환: 알림 대상", () => {
    const before = { ...FULL, english_name: "", nickname: "" };
    const afterData = { english_name: "Hong Gildong" }; // 나머지는 before 병합
    expect(shouldNotifyProfileCompletion(before, afterData, "user")).toBe(true);
  });
});

describe("buildProfileCompletedNotification — 알림 레코드", () => {
  it("제목/내용/연결/출처가 명세대로 생성된다", () => {
    const rec = buildProfileCompletedNotification({ user: { id: "u1", email: "user@x.com" }, data: FULL });
    expect(rec.type).toBe("event");
    expect(rec.title).toBe(PROFILE_COMPLETED_TITLE);
    expect(rec.title).toBe("새로운 학생 정보가 등록되었습니다.");
    expect(rec.message).toBe("Hong Gildong 학생이 기본정보 입력을 완료했습니다.");
    expect(rec.source_type).toBe(PROFILE_COMPLETED_SOURCE_TYPE);
    expect(rec.source_type).toBe("user_profile_completed");
    expect(rec.source_id).toBe("u1");
    expect(rec.link_url).toBe(PROFILE_COMPLETED_LINK_URL);
    expect(rec.status).toBe("sent");
  });

  it("일반 학생에게 노출되지 않도록 individual + 빈 대상", () => {
    const rec = buildProfileCompletedNotification({ user: { id: "u1" }, data: FULL });
    expect(rec.target_type).toBe("individual");
    expect(Array.isArray(rec.target_user_ids)).toBe(true);
    expect(rec.target_user_ids.length).toBe(0);
  });

  it("english_name 없으면 닉네임 기반 메시지", () => {
    const rec = buildProfileCompletedNotification({
      user: { id: "u2", email: "u@x.com" },
      data: { ...FULL, english_name: "" },
    });
    expect(rec.message).toBe("홍길동 학생이 기본정보 입력을 완료했습니다.");
  });
});