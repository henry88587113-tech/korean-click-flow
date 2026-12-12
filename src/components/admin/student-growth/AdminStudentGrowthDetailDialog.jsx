import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TrendingUp, TrendingDown, Minus, Circle } from "lucide-react";
import {
  AREA_LABELS,
  formatDelta,
  formatAccuracy,
  difficultyLabel,
} from "@/lib/koreanGrowthStats";
import { GAME_OVERVIEW_LABELS } from "@/lib/learningStatsUtils";

const STATUS_META = {
  IMPROVING: { icon: TrendingUp, color: "text-emerald-600", label: "향상 중" },
  DECLINING: { icon: TrendingDown, color: "text-red-600", label: "하락 중" },
  STABLE: { icon: Minus, color: "text-slate-500", label: "유지" },
  INSUFFICIENT: { icon: Circle, color: "text-slate-300", label: "데이터 부족" },
};
const CONFIDENCE_LABEL = { HIGH: "높음", MEDIUM: "보통", LOW: "낮음", INSUFFICIENT: "부족" };

/** 관리자 학생 성장 상세 다이얼로그. row = AdminStudentGrowthSection 행. */
export default function AdminStudentGrowthDetailDialog({ row, open, onOpenChange }) {
  if (!row) return null;
  const g = row.growth;
  const m = STATUS_META[g.status];
  const dc = g.difficultyChallenge;
  const dominantText = (dom) => (dom ? difficultyLabel(dom) : "기록 없음");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-slate-800">{row.nickname} · 한국어 성장도</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-4">
            <span className={`flex h-12 w-12 items-center justify-center rounded-xl bg-white ${m.color}`}>
              <m.icon className="h-6 w-6" />
            </span>
            <div>
              <p className={`text-xl font-bold ${m.color}`}>
                {g.status === "INSUFFICIENT" ? "비교 데이터 부족" : `${formatDelta(g.delta)} · ${m.label}`}
              </p>
              <p className="text-sm text-slate-500">
                최근 {formatAccuracy(g.recentAccuracy)} · 이전 {formatAccuracy(g.prevAccuracy)} · 국가 {row.country || "—"}
              </p>
            </div>
          </div>

          {g.status !== "INSUFFICIENT" && (
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="font-medium text-slate-400">비교 가능 게임</p>
                <p className="mt-0.5 text-sm font-bold text-slate-700">{g.comparableGames}개</p>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="font-medium text-slate-400">데이터 신뢰도</p>
                <p className="mt-0.5 text-sm font-bold text-slate-700">{CONFIDENCE_LABEL[g.confidence]}</p>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="font-medium text-slate-400">비교 세션 수</p>
                <p className="mt-0.5 text-sm font-bold text-slate-700">{g.recentSessionsTotal} / {g.prevSessionsTotal}</p>
              </div>
              <div className="rounded-lg bg-slate-50 px-3 py-2">
                <p className="font-medium text-slate-400">비교 문제 수</p>
                <p className="mt-0.5 text-sm font-bold text-slate-700">{g.recentAnsweredTotal} / {g.prevAnsweredTotal}</p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {["vocab", "grammar", "listening"].map((a) => {
              const data = g.areas[a];
              const am = STATUS_META[data.status];
              return (
                <div key={a} className="rounded-lg border border-slate-100 bg-white px-3 py-2">
                  <p className="text-xs font-medium text-slate-500">{AREA_LABELS[a]}</p>
                  <p className={`mt-1 flex items-center gap-1 text-sm font-bold ${am.color}`}>
                    <am.icon className="h-4 w-4" />
                    {data.status === "INSUFFICIENT" ? "데이터 부족" : formatDelta(data.delta)}
                  </p>
                </div>
              );
            })}
          </div>

          {g.combos.length > 0 && (
            <div className="rounded-xl border border-slate-100">
              <p className="border-b border-slate-100 px-3 py-2 text-xs font-bold text-slate-500">같은 게임·같은 난이도 비교</p>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
                {g.combos.map((c, i) => {
                  const cm = STATUS_META[c.status];
                  return (
                    <div key={i} className="flex items-center justify-between px-3 py-2 text-sm">
                      <span className="text-slate-600">
                        {GAME_OVERVIEW_LABELS[c.game] || c.game} · {difficultyLabel(c.difficulty)}
                      </span>
                      <span className={`flex items-center gap-1 font-bold ${cm.color}`}>
                        {formatAccuracy(c.prevAcc)} → {formatAccuracy(c.recentAcc)}
                        <span className="ml-1">({formatDelta(c.delta)})</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
            <span className="text-xs font-medium text-slate-500">난이도 도전</span>
            <span className="text-xs font-bold text-slate-700">
              {dominantText(dc.prevDominant)} → {dominantText(dc.recentDominant)}
            </span>
          </div>

          <p className="text-xs text-slate-400">
            본 지표는 말문클릭 게임 학습 결과 기반 성장 지표이며, 공인 한국어 능력이나 TOPIK 등급과 무관합니다.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}