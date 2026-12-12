import React, { useMemo } from "react";
import { TrendingUp, TrendingDown, Minus, Circle } from "lucide-react";
import {
  computeKoreanGrowth,
  AREA_LABELS,
  formatDelta,
  formatAccuracy,
  difficultyLabel,
  DEFAULT_TIMEZONE,
} from "@/lib/koreanGrowthStats";

const STATUS_META = {
  IMPROVING: { icon: TrendingUp, color: "text-emerald-600", label: "향상 중" },
  DECLINING: { icon: TrendingDown, color: "text-red-600", label: "하락 중" },
  STABLE: { icon: Minus, color: "text-slate-500", label: "유지" },
  INSUFFICIENT: { icon: Circle, color: "text-slate-300", label: "데이터 부족" },
};

const CONFIDENCE_LABEL = { HIGH: "높음", MEDIUM: "보통", LOW: "낮음", INSUFFICIENT: "부족" };

function AreaRow({ area, data }) {
  const m = STATUS_META[data.status];
  return (
    <div className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-3 py-2">
      <span className="text-sm font-medium text-slate-600">{AREA_LABELS[area]}</span>
      <span className={`flex items-center gap-1 text-sm font-bold ${m.color}`}>
        <m.icon className="h-4 w-4" />
        {data.status === "INSUFFICIENT" ? "데이터 부족" : formatDelta(data.delta)}
      </span>
    </div>
  );
}

/**
 * 학생 마이페이지 "나의 한국어 성장" 카드.
 * 최근 30일 VS 이전 30일, 같은 게임+같은 난이도 비교 기반.
 * Props: { sessions }
 */
export default function KoreanGrowthCard({ sessions }) {
  const g = useMemo(
    () => computeKoreanGrowth(sessions, DEFAULT_TIMEZONE),
    [sessions]
  );

  const m = STATUS_META[g.status];
  const improvingRatio = g.comparableGames;

  const dominantText = (dom) => (dom ? difficultyLabel(dom) : "기록 없음");
  const dc = g.difficultyChallenge;

  return (
    <div className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-800">나의 한국어 성장</h2>
        <span className="text-xs text-slate-400">최근 30일 vs 이전 30일</span>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 ${m.color}`}>
          <m.icon className="h-6 w-6" />
        </span>
        <div>
          <p className={`text-2xl font-bold ${m.color}`}>
            {g.status === "INSUFFICIENT" ? "비교 데이터 부족" : `${formatDelta(g.delta)} · ${m.label}`}
          </p>
          {g.status !== "INSUFFICIENT" && (
            <p className="mt-0.5 text-sm text-slate-500">
              최근 정확도 {formatAccuracy(g.recentAccuracy)} · 이전 30일 {formatAccuracy(g.prevAccuracy)}
            </p>
          )}
        </div>
      </div>

      {g.status !== "INSUFFICIENT" ? (
        <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-500 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <p className="font-medium text-slate-400">비교 가능 게임</p>
            <p className="mt-0.5 text-sm font-bold text-slate-700">{improvingRatio}개</p>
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
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">
          아직 비교할 학습 기록이 부족해요. 같은 게임·같은 난이도를 최근/이전 각각 3회 이상, 30문제 이상 풀면 성장도가 표시됩니다.
        </p>
      )}

      <div className="mt-4 space-y-2">
        <AreaRow area="vocab" data={g.areas.vocab} />
        <AreaRow area="grammar" data={g.areas.grammar} />
        <AreaRow area="listening" data={g.areas.listening} />
      </div>

      <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
        <span className="text-xs font-medium text-slate-500">난이도 도전</span>
        <span className="text-xs font-bold text-slate-700">
          {dominantText(dc.prevDominant)} → {dominantText(dc.recentDominant)}
        </span>
      </div>

      <p className="mt-3 text-xs text-slate-400">
        본 지표는 말문클릭 게임 학습 결과 기반 성장 지표이며, 공인 한국어 능력이나 TOPIK 등급과 무관합니다.
      </p>
    </div>
  );
}