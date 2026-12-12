import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Users, Clock, Target } from "lucide-react";
import { formatDurationShort } from "@/lib/learningActivityStats";

/** 관리자 학습 활동 분석 요약 카드. */
export default function AnalyticsSummaryCards({ summary }) {
  const s = summary || {};
  const items = [
    { label: "오늘 학습 학생", value: `${s.todayStudents || 0}명`, icon: Users, accent: "text-blue-600 bg-blue-50" },
    { label: "최근 7일 학습 학생", value: `${s.weekStudents || 0}명`, icon: Users, accent: "text-emerald-600 bg-emerald-50" },
    { label: "최근 30일 학습 학생", value: `${s.monthStudents || 0}명`, icon: Users, accent: "text-purple-600 bg-purple-50" },
    { label: "오늘 총 훈련 시간", value: formatDurationShort(s.todaySeconds), icon: Clock, accent: "text-amber-600 bg-amber-50" },
    { label: "이번 주 총 훈련 시간", value: formatDurationShort(s.weekSeconds), icon: Clock, accent: "text-rose-600 bg-rose-50" },
    { label: "이번 달 총 훈련 시간", value: formatDurationShort(s.monthSeconds), icon: Clock, accent: "text-indigo-600 bg-indigo-50" },
    { label: "전체 평균 정확도", value: `${s.avgAccuracy || 0}%`, icon: Target, accent: "text-teal-600 bg-teal-50" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
      {items.map((it) => {
        const Icon = it.icon;
        return (
          <Card key={it.label} className="border-slate-200">
            <CardContent className="p-4">
              <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${it.accent}`}>
                <Icon className="h-4 w-4" />
              </span>
              <p className="mt-2 text-xs font-medium text-slate-500">{it.label}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-800">{it.value}</p>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}