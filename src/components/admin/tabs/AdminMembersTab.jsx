import React from "react";
import MemberManagementSection from "@/components/admin/MemberManagementSection";
import { useAdminMembers } from "@/hooks/useAdminMembers";

/**
 * 회원 관리 메뉴 전용 탭.
 * 회원 목록 조회는 이 메뉴가 활성화된 경우에만 실행된다(60초 캐시 공유).
 */
export default function AdminMembersTab() {
  const data = useAdminMembers();
  return <MemberManagementSection data={data} />;
}