import React, { useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Clock, CalendarClock } from "lucide-react";
import { formatDurationShort, DEFAULT_TIMEZONE } from "@/lib/learningActivityStats";
import { computeTimeWindows } from "@/lib/studentReportStats";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 학생 마이페이지(overview)용 최근 7일/30일 학습시간 카드.
 * 관리자 StudentActivityTable 7일/30일 컬럼과 동일 source-of-truth(computeTimeWindows).
 * 기존 LearningSummaryCards 의 totalActiveSeconds(총 학습시간)와는 별도 추가 카드.
 */
export default function StudentTimeWindowCard({ sessions }) {
  const { t } = useI18n();
  const { time7Seconds, time30Seconds } = useMemo(
    () => computeTimeWindows(sessions, DEFAULT_TIMEZONE),
    [sessions]
  );

  return (
    <Card className="border-blue-100">
      <CardContent className="p-5">
        <div className="grid grid-cols-2 gap-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50">
              <CalendarClock className="h-4 w-4 text-blue-500" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">최근 7일 학습시간</p>
              <p className="truncate text-sm font-bold text-slate-700">
                {formatDurationShort(time7Seconds)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50">
              <Clock className="h-4 w-4 text-violet-500" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">최근 30일 학습시간</p>
              <p className="truncate text-sm font-bold text-slate-700">
                {formatDurationShort(time30Seconds)}
              </p>
            </div>
          </div>
        </div>
        <p className="mt-3 text-[11px] text-slate-400">
          {t("p4.growth.basis") ? "관리자 학습 활동 분석(7일/30일)과 동일 기준" : ""}
        </p>
      </CardContent>
    </Card>
  );
}