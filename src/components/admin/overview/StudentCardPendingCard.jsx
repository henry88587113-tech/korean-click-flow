import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { IdCard, Loader2, ChevronRight } from "lucide-react";
import { useAdminStudentCardPending } from "@/hooks/useAdminStudentCardPending";

/**
 * 관리자 전체 현황: 학생증 심사 대기 카드.
 * submitted + under_review 만 집계(= 학생증 관리 '심사 대기' 배지와 동일 기준).
 * approved는 학생증 관리 화면에서 별도 '발급 대기' 배지로 표시.
 * 클릭 시 학생증 관리 화면으로 이동.
 */
export default function StudentCardPendingCard({ onNavigate }) {
  const { pendingReview, loading, error } = useAdminStudentCardPending();

  return (
    <Card
      className="group cursor-pointer border-slate-200 transition hover:border-blue-300 hover:shadow-md"
      onClick={() => onNavigate?.("student-cards")}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onNavigate?.("student-cards");
        }
      }}
    >
      <CardContent className="flex items-center justify-between p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <IdCard className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-medium text-slate-500">학생증 심사 대기</p>
            {loading ? (
              <Loader2 className="mt-1 h-5 w-5 animate-spin text-slate-400" />
            ) : error ? (
              <Badge variant="outline" className="mt-1 bg-red-50 text-red-600 border-red-200">
                오류
              </Badge>
            ) : (
              <p className="mt-0.5 text-2xl font-bold text-slate-800">{pendingReview}건</p>
            )}
          </div>
        </div>
        <ChevronRight className="h-5 w-5 text-slate-300 transition group-hover:text-blue-500" />
      </CardContent>
    </Card>
  );
}