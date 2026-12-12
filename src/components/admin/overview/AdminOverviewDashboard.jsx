import React from "react";
import AdminOverviewCards from "@/components/admin/AdminOverviewCards";
import AdminOverviewInsights from "@/components/admin/overview/AdminOverviewInsights";
import StudentCardPendingCard from "@/components/admin/overview/StudentCardPendingCard";

/**
 * 관리자 전체 현황 대시보드.
 * 기존 6개 요약 카드(AdminOverviewCards)는 그대로 유지하고,
 * 그 아래에 시각화·실시간 방문자·오늘 학습자 영역을 추가한다.
 */
export default function AdminOverviewDashboard({ membersData, overviewData, onNavigate }) {
  return (
    <div className="space-y-6">
      <AdminOverviewCards data={membersData} onNavigate={onNavigate} />
      <div className="max-w-sm">
        <StudentCardPendingCard onNavigate={onNavigate} />
      </div>
      <AdminOverviewInsights membersData={membersData} overviewData={overviewData} />
    </div>
  );
}