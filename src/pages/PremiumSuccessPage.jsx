import React from "react";
import { Link } from "react-router-dom";
import { Sparkles, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { useStudentCardEligibility } from "@/hooks/useStudentCardEligibility";

/**
 * Premium 가입 완료 화면.
 * PG 연동 전 결제 성공 페이지만 미리 구현.
 * 쿼리 파라미터 없이 접근 시에도 정상 표시된다.
 */
export default function PremiumSuccessPage() {
  const { t } = useI18n();
  const cardState = useStudentCardEligibility();

  const studentReqs = Array.isArray(cardState?.data?.eligibility?.requirements)
    ? cardState.data.eligibility.requirements.filter((r) => r.key !== "gate")
    : [];
  const studentSteps = studentReqs.filter((r) => !r.met).length;

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md text-center">
        {/* 축하 아이콘 */}
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
          <Sparkles className="h-8 w-8 text-amber-500" />
        </div>

        {/* 제목 */}
        <h1 className="mt-6 text-2xl font-bold text-slate-800">
          {t("premium.success.title")}
        </h1>

        {/* 학생증까지 남은 단계 */}
        <p className="mt-3 text-base text-slate-600">
          {t("premium.success.stepsRemaining", { steps: studentSteps })}
        </p>

        {/* 미션 안내 */}
        <p className="mt-2 text-sm text-slate-500">
          {t("premium.success.startMission")}
        </p>

        {/* 대시보드 이동 버튼 */}
        <Link to="/my-learning" className="mt-8 inline-block">
          <Button className="rounded-xl px-8 py-6 text-base font-bold">
            {t("premium.success.goDashboard")}
            <ArrowRight className="ms-2 h-4 w-4" />
          </Button>
        </Link>
      </div>
    </div>
  );
}