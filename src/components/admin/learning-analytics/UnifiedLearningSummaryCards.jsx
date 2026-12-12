import React from "react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Users,
  Clock,
  Layers,
  TrendingUp,
  UserCheck,
  Gamepad2,
  Headphones,
  BookOpen,
  FileText,
} from "lucide-react";
import { formatDurationShort } from "@/lib/learningActivityStats";
import { formatPercent } from "@/lib/learningAnalyticsStats";

/**
 * 관리자 학습 분석 > 통합 요약 카드.
 * 게임(LearningSession)과 듣기(ListenRepeatLearningSession)를 합산하되,
 * 회원 수는 중복 없이(합집합) 계산하고 학습시간은 분야별로도 분리해 보여준다.
 * 게임 정확도·랭킹 점수는 듣기 데이터와 섞지 않는다.
 */
export default function UnifiedLearningSummaryCards({ summary, listenGrowth, periodLabel }) {
  const s = summary || {};
  const g = listenGrowth || {};
  const items = [
    {
      label: "전체 학습 회원",
      hint: "게임·교재·듣기·시험 중복 제외",
      value: `${s.totalMembers || 0}명`,
      icon: Users,
      accent: "text-blue-600 bg-blue-50",
    },
    {
      label: "게임 학습 회원",
      value: `${s.gameMembers || 0}명`,
      icon: Gamepad2,
      accent: "text-indigo-600 bg-indigo-50",
    },
    {
      label: "듣기 학습 회원",
      hint: "실제로 들은 세션 기준",
      value: `${s.listenMembers || 0}명`,
      icon: Headphones,
      accent: "text-cyan-600 bg-cyan-50",
    },
    {
      label: "게임 학습시간",
      value: formatDurationShort(s.gameSeconds || 0),
      icon: Clock,
      accent: "text-amber-600 bg-amber-50",
    },
    {
      label: "듣기 학습시간",
      value: formatDurationShort(s.listenSeconds || 0),
      icon: Clock,
      accent: "text-teal-600 bg-teal-50",
    },
    {
      label: "교재 학습 회원",
      hint: `일반교재 읽기 ${s.textbookSessions || 0}건`,
      value: `${s.textbookMembers || 0}명`,
      icon: BookOpen,
      accent: "text-violet-600 bg-violet-50",
    },
    {
      label: "시험 응시 회원",
      hint: `응시 ${s.examSessions || 0}건 · 레벨테스트 ${s.examLevelTestCount || 0}건`,
      value: `${s.examMembers || 0}명`,
      icon: FileText,
      accent: "text-fuchsia-600 bg-fuchsia-50",
    },
    {
      label: "교재 학습시간",
      hint: "읽기 활동 합계(게임·듣기와 별도)",
      value: formatDurationShort(s.textbookSeconds || 0),
      icon: Clock,
      accent: "text-violet-600 bg-violet-50",
    },
    {
      label: "시험 평균 점수",
      hint: "게임 점수와 합산하지 않음",
      value: s.examAvgScore == null ? "기록 없음" : `${s.examAvgScore}점`,
      icon: FileText,
      accent: "text-fuchsia-600 bg-fuchsia-50",
    },
    {
      label: "전체 학습시간",
      hint: "게임+듣기 합계",
      value: formatDurationShort(s.totalSeconds || 0),
      icon: Clock,
      accent: "text-rose-600 bg-rose-50",
    },
    {
      label: "학습 세션",
      hint: `게임 ${s.gameSessions || 0} · 듣기 재생 ${s.listenSessions || 0} (전체 듣기 ${s.listenAllSessions || 0})`,
      value: `${s.totalSessions || 0}건`,
      icon: Layers,
      accent: "text-purple-600 bg-purple-50",
    },
    {
      label: `최근 ${s.recentDays || 7}일 활동 회원`,
      value: `${s.recentMembers || 0}명`,
      icon: UserCheck,
      accent: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "듣기 학습 증가",
      hint: g.isNew
        ? "이전 기간 기록 없음(신규)"
        : `${formatDurationShort(g.prevSeconds || 0)} → ${formatDurationShort(g.currentSeconds || 0)}`,
      value: g.isNew ? "신규" : formatPercent(g.rate ?? null),
      icon: TrendingUp,
      accent: "text-sky-600 bg-sky-50",
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-bold text-slate-700">통합 학습 현황</p>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
          {periodLabel || "선택 기간"} · 한국시간(KST) 기준
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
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
                {it.hint && <p className="mt-0.5 text-[11px] text-slate-400">{it.hint}</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}