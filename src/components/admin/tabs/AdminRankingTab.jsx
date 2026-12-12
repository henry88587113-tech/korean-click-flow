import React from "react";
import RankingManagementSection from "@/components/admin/RankingManagementSection";
import { useAdminRanking } from "@/hooks/useAdminRanking";

/**
 * 랭킹 관리 메뉴 전용 탭.
 * 랭킹 집계용 전체 세션 조회는 이 메뉴를 열었을 때만 실행된다.
 */
export default function AdminRankingTab({ onMemberClick }) {
  const rankingData = useAdminRanking();
  return (
    <RankingManagementSection
      rankingData={rankingData}
      onMemberClick={onMemberClick}
    />
  );
}