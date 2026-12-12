/**
 * 관리자 대시보드 메뉴별 조회 분리 검증.
 * - 선택하지 않은 메뉴의 데이터 훅이 실행되지 않아야 한다.
 * - 메뉴를 클릭한 경우에만 해당 훅이 실행되어야 한다.
 */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const useAdminMembers = vi.fn(() => ({ members: [], loading: false, error: false, refetch: vi.fn() }));
const useAdminOverviewData = vi.fn(() => ({ sessions: [], presence: [], loading: false, error: false, refetch: vi.fn() }));
const useAdminRanking = vi.fn(() => ({
  allSessions: [], adminIds: new Set(), profileMap: new Map(), levelMap: new Map(),
  loading: false, error: false, stats: {}, refetch: vi.fn(),
}));

vi.mock("@/hooks/useAdminMembers", () => ({ useAdminMembers: () => useAdminMembers() }));
vi.mock("@/hooks/useAdminOverviewData", () => ({ useAdminOverviewData: () => useAdminOverviewData() }));
vi.mock("@/hooks/useAdminRanking", () => ({ useAdminRanking: () => useAdminRanking() }));
vi.mock("@/hooks/useQnaSidebarBadge", () => ({ useQnaSidebarBadge: () => ({ count: 0, refetch: vi.fn() }) }));
vi.mock("@/components/admin/AdminSurveySection", () => ({
  default: () => <div data-testid="survey-section">설문조사 관리</div>,
}));
vi.mock("@/components/admin/MemberManagementSection", () => ({
  default: () => <div data-testid="member-section">회원 관리</div>,
}));
vi.mock("@/components/admin/overview/AdminOverviewDashboard", () => ({
  default: () => <div data-testid="overview-section">전체 현황</div>,
}));
vi.mock("@/components/admin/RankingManagementSection", () => ({
  default: () => <div data-testid="ranking-section">랭킹 관리</div>,
}));

import AdminDashboard from "@/pages/AdminDashboard";

describe("AdminDashboard 메뉴별 조회 분리", () => {
  beforeEach(() => {
    cleanup();
    useAdminMembers.mockClear();
    useAdminOverviewData.mockClear();
    useAdminRanking.mockClear();
  });

  it("설문조사 메뉴에서는 회원·현황·랭킹 조회를 실행하지 않는다", () => {
    render(
      <MemoryRouter initialEntries={["/admin?section=surveys"]}>
        <AdminDashboard />
      </MemoryRouter>
    );

    expect(screen.getByTestId("survey-section")).toBeTruthy();
    expect(useAdminMembers).not.toHaveBeenCalled();
    expect(useAdminOverviewData).not.toHaveBeenCalled();
    expect(useAdminRanking).not.toHaveBeenCalled();
  });

  it("회원 관리 선택 시에만 회원 조회가 실행되고 랭킹 조회는 실행되지 않는다", () => {
    render(
      <MemoryRouter initialEntries={["/admin?section=surveys"]}>
        <AdminDashboard />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByText("회원 관리")[0]);

    expect(screen.getByTestId("member-section")).toBeTruthy();
    expect(useAdminMembers).toHaveBeenCalled();
    expect(useAdminRanking).not.toHaveBeenCalled();
  });

  it("랭킹 관리 선택 시에만 랭킹 조회가 실행된다", () => {
    render(
      <MemoryRouter initialEntries={["/admin?section=surveys"]}>
        <AdminDashboard />
      </MemoryRouter>
    );

    fireEvent.click(screen.getAllByText("랭킹 관리")[0]);

    expect(screen.getByTestId("ranking-section")).toBeTruthy();
    expect(useAdminRanking).toHaveBeenCalled();
    expect(useAdminMembers).not.toHaveBeenCalled();
  });
});