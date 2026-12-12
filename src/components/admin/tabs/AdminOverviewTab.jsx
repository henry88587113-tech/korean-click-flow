import React from "react";
import AdminOverviewDashboard from "@/components/admin/overview/AdminOverviewDashboard";
import { useAdminMembers } from "@/hooks/useAdminMembers";
import { useAdminOverviewData } from "@/hooks/useAdminOverviewData";

/**
 * 전체 현황 메뉴 전용 탭.
 * 회원·현황 데이터 조회 훅을 이 메뉴가 선택되었을 때만 실행한다.
 */
export default function AdminOverviewTab({ onNavigate }) {
  const membersData = useAdminMembers();
  const overviewData = useAdminOverviewData();

  return (
    <AdminOverviewDashboard
      membersData={membersData}
      overviewData={overviewData}
      onNavigate={onNavigate}
    />
  );
}