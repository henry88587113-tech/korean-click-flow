import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  MessageSquare,
  Bot,
  Bug,
  Clock,
  Calendar,
  BookOpen,
  Languages,
  CheckCircle,
  AlertCircle,
  RotateCw,
  Timer,
  Gauge,
} from "lucide-react";

function formatDuration(ms) {
  if (!ms || ms <= 0) return "-";
  const hours = ms / (1000 * 60 * 60);
  if (hours < 1) return `${Math.round(ms / (1000 * 60))}분`;
  if (hours < 24) return `${hours.toFixed(1)}시간`;
  return `${(hours / 24).toFixed(1)}일`;
}

export default function QnaSummaryCards({ summary, loading }) {
  const s = summary || {};
  const cards = [
    { label: "미답변 문의", icon: MessageSquare, value: s.unansweredInquiries, color: "text-orange-600", bg: "bg-orange-50" },
    { label: "AI 미해결", icon: Bot, value: s.aiUnresolved, color: "text-purple-600", bg: "bg-purple-50" },
    { label: "미처리 버그", icon: Bug, value: s.pendingBugs, color: "text-red-600", bg: "bg-red-50" },
    { label: "처리 중", icon: Clock, value: s.bugInProgress, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "해결 완료", icon: CheckCircle, value: s.bugResolvedCount, color: "text-emerald-600", bg: "bg-emerald-50" },
    { label: "재확인 요청", icon: RotateCw, value: s.bugRecheck, color: "text-amber-600", bg: "bg-amber-50" },
    { label: "오늘 신고", icon: Calendar, value: s.todayBugs, color: "text-cyan-600", bg: "bg-cyan-50" },
    { label: "평균 처리시간", icon: Timer, value: formatDuration(s.avgBugResolveMs), color: "text-indigo-600", bg: "bg-indigo-50" },
    { label: "버그 해결률", icon: Gauge, value: s.bugResolutionRate, suffix: "%", color: "text-green-600", bg: "bg-green-50" },
    { label: "학생 확인 해결률", icon: CheckCircle, value: s.bugStudentConfirmRate, suffix: "%", color: "text-teal-600", bg: "bg-teal-50" },
    { label: "오늘 문의", icon: Calendar, value: s.todayInquiries, color: "text-blue-600", bg: "bg-blue-50" },
    { label: "FAQ 총 개수", icon: BookOpen, value: s.faqTotal, color: "text-emerald-600", bg: "bg-emerald-50" },
    { label: "활성 언어 수", icon: Languages, value: s.activeLangCount, color: "text-cyan-600", bg: "bg-cyan-50" },
    { label: "문의 해결률", icon: AlertCircle, value: s.resolutionRate, suffix: "%", color: "text-green-600", bg: "bg-green-50" },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-7">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <Card key={c.label} className="border-slate-200">
            <CardContent className="flex items-center gap-2.5 p-3">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${c.bg}`}>
                <Icon className={`h-4 w-4 ${c.color}`} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">{c.label}</p>
                {loading ? (
                  <p className="mt-0.5 text-lg font-bold text-slate-300">—</p>
                ) : (
                  <p className="mt-0.5 text-lg font-bold text-slate-800">
                    {c.value ?? 0}{c.suffix || ""}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}