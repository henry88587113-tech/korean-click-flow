import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

vi.mock("@/components/admin/MemberDetailSheet", () => ({
  __esModule: true,
  default: ({ member, open }) => (open ? <div data-testid="member-detail-sheet">{member?.user?.id}</div> : null),
}));

import MemberManagementSection from "@/components/admin/MemberManagementSection";

function makeMember(overrides = {}) {
  const englishName = "english_name" in overrides ? overrides.english_name : "Hong";
  const nickname = "nickname" in overrides ? overrides.nickname : "";
  return {
    user: { id: overrides.id || "u1", email: overrides.email || "a@x.com", full_name: overrides.full_name || "", created_date: overrides.created_date || "2026-01-02T00:00:00Z" },
    profile: overrides.profile === null ? null : { english_name: englishName, nickname, country_code: overrides.country_code || "KR", ...overrides.profileExtra },
    status: overrides.status === null ? null : { premium_status: overrides.premium_status || "free", current_level: "beginner", ...overrides.statusExtra },
    statusCount: 1,
    sessions: [],
    recentSession: null,
    totalDuration: 0,
    avgScore: null,
    completedCount: 0,
  };
}

function setup(members) {
  const data = { members, loading: false, error: false, refetch: vi.fn() };
  render(<MemberManagementSection data={data} overviewData={{ sessions: [], presence: [] }} />);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("MemberManagementSection — 기본 목록 간소화", () => {
  it("표시 열: 학생 이름·이메일·국가·가입일·회원 구분", () => {
    setup([makeMember({ id: "u1", premium_status: "premium" })]);
    expect(screen.getByText("학생 이름")).toBeInTheDocument();
    expect(screen.getByText("이메일")).toBeInTheDocument();
    expect(screen.getByText("회원 구분")).toBeInTheDocument();
    // 국가·가입일은 PC 테이블 헤더와 모바일 카드 라벨에 모두 등장 → getAllByText
    expect(screen.getAllByText("국가").length).toBeGreaterThan(0);
    expect(screen.getAllByText("가입일").length).toBeGreaterThan(0);
  });

  it("숨겨진 열: 레벨·최근 접속·최근 학습·총 세션·릴레이·평균 정확도", () => {
    setup([makeMember()]);
    expect(screen.queryByText("레벨")).not.toBeInTheDocument();
    expect(screen.queryByText("최근 접속")).not.toBeInTheDocument();
    expect(screen.queryByText("최근 학습")).not.toBeInTheDocument();
    expect(screen.queryByText("총 세션")).not.toBeInTheDocument();
    expect(screen.queryByText("릴레이")).not.toBeInTheDocument();
    expect(screen.queryByText("평균 정확도")).not.toBeInTheDocument();
  });

  it("회원 구분 라벨: 유료/무료/만료", () => {
    setup([
      makeMember({ id: "p1", premium_status: "premium", english_name: "P" }),
      makeMember({ id: "f1", premium_status: "free", english_name: "F" }),
      makeMember({ id: "e1", premium_status: "expired", english_name: "E" }),
    ]);
    expect(screen.getAllByText("유료회원").length).toBeGreaterThan(0);
    expect(screen.getAllByText("무료회원").length).toBeGreaterThan(0);
    expect(screen.getAllByText("만료회원").length).toBeGreaterThan(0);
  });

  it("학생 이름 표시: english_name 우선", () => {
    setup([makeMember({ id: "u1", english_name: "Alice", nickname: "닉", full_name: "Kim" })]);
    expect(screen.getAllByText("Alice").length).toBeGreaterThan(0);
  });

  it("english_name 없으면 nickname 표시", () => {
    setup([makeMember({ id: "u2", english_name: "", nickname: "닉네임", full_name: "" })]);
    expect(screen.getAllByText("닉네임").length).toBeGreaterThan(0);
  });

  it("행 클릭 시 기존 MemberDetailSheet 열림", () => {
    setup([makeMember({ id: "u9", premium_status: "free" })]);
    const rows = document.querySelectorAll("tbody tr");
    expect(rows.length).toBeGreaterThan(0);
    fireEvent.click(rows[0]);
    expect(screen.getByTestId("member-detail-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("member-detail-sheet").textContent).toContain("u9");
  });

  it("필터: 검색 유지 / 레벨·최근7일·오늘접속 필터 제거", () => {
    setup([makeMember()]);
    expect(screen.getByPlaceholderText("이름, 닉네임, 이메일 검색")).toBeInTheDocument();
    expect(screen.queryByText("전체 레벨")).not.toBeInTheDocument();
    expect(screen.queryByText("학습 여부 전체")).not.toBeInTheDocument();
    expect(screen.queryByText("접속 여부 전체")).not.toBeInTheDocument();
  });

  it("정렬 옵션: 최근 가입순만 유지", () => {
    setup([makeMember()]);
    expect(screen.queryByText("최근 접속순")).not.toBeInTheDocument();
    expect(screen.queryByText("최근 학습순")).not.toBeInTheDocument();
    expect(screen.queryByText("총 학습시간순")).not.toBeInTheDocument();
  });

  it("빈 목록 안내", () => {
    setup([]);
    expect(screen.getByText("등록된 회원이 없습니다.")).toBeInTheDocument();
  });
});