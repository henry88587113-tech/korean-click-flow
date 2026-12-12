import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Award, Loader2, AlertCircle, Users, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminStudentCardEligibility } from "@/hooks/useAdminStudentCardEligibility";
import StudentEligibilityProgress from "@/components/student/StudentEligibilityProgress";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

const STATUS_LABELS = {
  not_eligible: "대상 아님",
  gate_locked: "대상 아님",
  learning_in_progress: "자격 달성 중",
  eligible: "신청 가능",
  application_submitted: "신청 완료",
  under_review: "심사 중",
  issued: "발급 완료",
  expired: "만료",
  revoked: "취소",
};

const STATUS_STYLES = {
  not_eligible: "bg-slate-100 text-slate-500 border-slate-200",
  gate_locked: "bg-slate-100 text-slate-500 border-slate-200",
  learning_in_progress: "bg-blue-50 text-blue-600 border-blue-200",
  eligible: "bg-emerald-50 text-emerald-600 border-emerald-200",
  application_submitted: "bg-amber-50 text-amber-600 border-amber-200",
  under_review: "bg-amber-50 text-amber-600 border-amber-200",
  issued: "bg-emerald-50 text-emerald-600 border-emerald-200",
  expired: "bg-red-50 text-red-600 border-red-200",
  revoked: "bg-slate-100 text-slate-500 border-slate-200",
};

export default function CertificateManagementSection({ onNavigate }) {
  const { students, loading, error } = useAdminStudentCardEligibility();
  const [detail, setDetail] = useState(null);

  const eligibleCount = students.filter((s) => s.eligibility?.status === "eligible").length;
  const inProgressCount = students.filter((s) => s.eligibility?.status === "learning_in_progress").length;
  const issuedCount = students.filter((s) => ["issued", "expired", "revoked"].includes(s.eligibility?.status)).length;

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-slate-800">
          <span className="flex items-center gap-2">
            <Award className="h-5 w-5 text-blue-600" />
            학생증·시험·수료증 준비 현황
          </span>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200">신청 가능 {eligibleCount}</Badge>
            <Badge variant="outline" className="bg-blue-50 text-blue-600 border-blue-200">달성 중 {inProgressCount}</Badge>
            <Badge variant="outline" className="bg-slate-100 text-slate-600 border-slate-200">발급 완료 {issuedCount}</Badge>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex justify-end">
          <Button
            type="button"
            variant="outline"
            className="border-slate-300 text-slate-700 hover:bg-slate-50"
            onClick={() => onNavigate?.("student-cards")}
          >
            학생증 관리로 이동
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
        <p className="mb-4 text-sm text-slate-500">
          학생증 자격은 student_card_v1_2026 기준으로 실시간 계산됩니다. 학생을 클릭하면 상세 진행률을 확인할 수 있습니다.
        </p>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="mt-3 text-sm font-medium text-red-600">데이터를 불러오지 못했습니다.</p>
          </div>
        ) : students.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Users className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-400">학습 기록이 있는 학생이 없습니다.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                  <th className="whitespace-nowrap py-2 pr-4">닉네임</th>
                  <th className="whitespace-nowrap py-2 pr-4">충족 조건</th>
                  <th className="whitespace-nowrap py-2 pr-4">부족 핵심 조건</th>
                  <th className="whitespace-nowrap py-2 pr-4">프리미엄</th>
                  <th className="whitespace-nowrap py-2 pr-4">무료교육</th>
                  <th className="whitespace-nowrap py-2 pr-4">레벨평가</th>
                  <th className="whitespace-nowrap py-2 pr-4">신청 상태</th>
                  <th className="whitespace-nowrap py-2 pr-4">학생증</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => {
                  const e = s.eligibility || {};
                  const status = e.status || "gate_locked";
                  const met = e.metCount ?? 0;
                  const total = e.totalRequirements ?? 12;
                  const missingTop = (e.missingRequirements || []).slice(0, 3).map((r) => r.label);
                  const hasLevel = (e.requirements || []).some((r) => r.key === "level" && r.met);
                  const appStatus =
                    status === "application_submitted" ? "신청 완료"
                    : status === "under_review" ? "심사 중"
                    : status === "issued" ? "발급 완료"
                    : status === "eligible" ? "신청 가능"
                    : "—";
                  return (
                    <tr
                      key={s.userId}
                      className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                      onClick={() => setDetail(s)}
                    >
                      <td className="py-3 pr-4 font-medium text-slate-700">
                        {s.nickname}
                        {s.isOwnerAdmin && (
                          <Badge variant="outline" className="ml-2 bg-slate-100 text-slate-500 border-slate-200">
                            관리자
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <span className={`font-semibold ${met === total ? "text-emerald-600" : "text-slate-600"}`}>
                          {met}/{total}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-500">
                        {missingTop.length > 0 ? (
                          <span className="line-clamp-2">{missingTop.join(", ")}</span>
                        ) : (
                          <span className="text-emerald-500">전체 충족</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {e.premiumActive ? (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200">활성</Badge>
                        ) : (
                          <span className="text-xs text-slate-400">미활성</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {e.freeEducationApproved ? (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200">승인</Badge>
                        ) : (
                          <span className="text-xs text-slate-400">미승인</span>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        {hasLevel ? (
                          <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200">완료</Badge>
                        ) : (
                          <span className="text-xs text-slate-400">미완료</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{appStatus}</td>
                      <td className="py-3 pr-4">
                        <Badge variant="outline" className={STATUS_STYLES[status] || STATUS_STYLES.gate_locked}>
                          {STATUS_LABELS[status] || status}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-slate-800">
              <Award className="h-5 w-5 text-blue-600" />
              {detail?.nickname || "학생"} 학생증 자격 진행률
            </DialogTitle>
            <DialogDescription>
              student_card_v1_2026 기준 실시간 계산 결과입니다.
            </DialogDescription>
          </DialogHeader>
          {detail?.eligibility ? (
            <StudentEligibilityProgress eligibility={detail.eligibility} />
          ) : (
            <p className="text-sm text-slate-400">데이터가 없습니다.</p>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}