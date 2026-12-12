import React, { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Users,
  GraduationCap,
  Globe,
  AlertTriangle,
  MessageSquare,
  IdCard,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { formatNumberWithCommas } from "@/lib/learningStatsUtils";
import { useAdminOverviewStats } from "@/hooks/useAdminOverviewStats";
import { useAdminAchievementReview } from "@/hooks/useAdminAchievementReview";
import { getStudentCardStatus } from "@/lib/achievementStats";

/**
 * 관리자 전체 현황 카드.
 * - 전체 회원: useAdminMembers(members.length) — 기존 정책 유지(삭제/비활성/테스트 포함 여부는 기존 User.list 정책 따름).
 * - 오늘 학습: useAdminOverviewStats(LearningSession 기준, 중복 제거, 릴레이 최종 1건).
 * - 학생증 발급 대기: useAdminAchievementReview의 review_ready(심사 대기) 학생 수.
 * - 현재 방문자·오류 문제·미답변 문의: 기존 데이터 원천 없음 → "연결 준비 필요"(가짜 수치 금지).
 *
 * 카드 클릭 시 onNavigate(sectionKey)로 해당 관리 메뉴로 이동.
 */
export default function AdminOverviewCards({ data, onNavigate }) {
  const {
    members,
    loading: membersLoading,
    error: membersError,
    refetch: refetchMembers,
  } = data || {};
  const {
    todayLearning,
    liveVisitors,
    openIssues,
    unansweredInquiries,
    loading: todayLoading,
    error: todayError,
    refetch: refetchToday,
  } = useAdminOverviewStats();
  const {
    students,
    loading: achLoading,
    error: achError,
    refetch: refetchAch,
  } = useAdminAchievementReview();

  const totalMembers = members?.length ?? 0;

  // 학생증 심사 대기(review_ready) 학생 수 — 기존 성취 통계 재사용.
  const pendingStudentCards = useMemo(
    () => students.filter((s) => getStudentCardStatus(s.stats) === "review_ready").length,
    [students]
  );

  const cards = [
    {
      label: "전체 회원",
      icon: Users,
      navKey: "members",
      status: membersLoading ? "loading" : membersError ? "error" : "ready",
      value: totalMembers,
      unit: "명",
      onRetry: refetchMembers,
    },
    {
      label: "오늘 학습",
      icon: GraduationCap,
      navKey: "activity",
      status: todayLoading ? "loading" : todayError ? "error" : "ready",
      value: todayLearning,
      unit: "건",
      onRetry: refetchToday,
    },
    {
      label: "현재 방문자",
      icon: Globe,
      navKey: "visitors",
      status: todayLoading ? "loading" : todayError ? "error" : "ready",
      value: liveVisitors,
      unit: "명",
      onRetry: refetchToday,
    },
    {
      label: "오류 문제",
      icon: AlertTriangle,
      navKey: "questions",
      status: todayLoading ? "loading" : todayError ? "error" : "ready",
      value: openIssues,
      unit: "건",
      onRetry: refetchToday,
    },
    {
      label: "미답변 문의",
      icon: MessageSquare,
      navKey: "qna",
      status: todayLoading ? "loading" : todayError ? "error" : "ready",
      value: unansweredInquiries,
      unit: "건",
      onRetry: refetchToday,
    },
    {
      label: "학생증 발급 대기",
      icon: IdCard,
      navKey: "certificates",
      status: achLoading ? "loading" : achError ? "error" : "ready",
      value: pendingStudentCards,
      unit: "건",
      onRetry: refetchAch,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c) => (
        <OverviewCard key={c.label} card={c} onNavigate={onNavigate} />
      ))}
    </div>
  );
}

function OverviewCard({ card, onNavigate }) {
  const Icon = card.icon;
  const handleClick = () => {
    if (onNavigate) onNavigate(card.navKey);
  };
  const handleRetry = (e) => {
    e.stopPropagation();
    if (card.onRetry) card.onRetry();
  };

  return (
    <Card
      className="cursor-pointer border-slate-200 transition hover:border-blue-300 hover:shadow-md"
      onClick={handleClick}
    >
      <CardContent className="flex items-center gap-3 p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-500">{card.label}</p>
          {card.status === "loading" && (
            <p className="mt-1 flex items-center gap-1 text-lg font-bold text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
            </p>
          )}
          {card.status === "ready" && (
            <p className="mt-1 text-lg font-bold text-slate-800">
              {formatNumberWithCommas(card.value)}
              {card.unit}
            </p>
          )}
          {card.status === "error" && (
            <div className="mt-1 flex items-center gap-2">
              <span className="flex items-center gap-1 text-sm font-bold text-red-500">
                <AlertCircle className="h-4 w-4" />
                조회 실패
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleRetry}
                className="h-7 px-2 text-xs text-slate-500"
              >
                <RefreshCw className="mr-1 h-3 w-3" />
                재시도
              </Button>
            </div>
          )}
          {card.status === "not_connected" && (
            <p className="mt-1 text-sm font-bold text-slate-400">연결 준비 필요</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}