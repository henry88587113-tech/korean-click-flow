import React from "react";
import { Play, ArrowRight, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  PRACTICE_DIFFICULTIES,
  PRACTICE_GAMES,
  TYPING_TOTAL_QUESTIONS,
  TYPING_MAX_SCORE,
} from "@/lib/practiceConfig";
import PracticeStepHeader from "@/components/practice/PracticeStepHeader";

/**
 * 문제풀기 최종 확인 카드.
 * 단판 + 타이핑게임 조합일 때만 시작 버튼이 활성화됨.
 */
export default function PracticeSummaryCard({
  mode,
  selectedGame,
  difficulty,
  isGuest,
  remainingPlayCount,
  canStart,
  onStart,
  onSwitchToSingle,
}) {
  const isRelay = mode === "relay";
  const gameLabel = PRACTICE_GAMES.find((g) => g.code === selectedGame)?.label ?? "타이핑게임";
  const diffLabel = PRACTICE_DIFFICULTIES.find((d) => d.code === difficulty)?.label ?? "초급자";

  const infoItems = [
    { label: "문제 수", value: `${TYPING_TOTAL_QUESTIONS}문제` },
    { label: "게임 수", value: "1개" },
    { label: "게임당 최대 점수", value: `${TYPING_MAX_SCORE.toLocaleString()}점` },
    { label: "예상 소요 시간", value: "게임 설정에 따라 달라질 수 있음" },
  ];

  return (
    <section>
      <PracticeStepHeader step={4} title="문제풀기 확인" />

      <div className="mt-4 rounded-2xl border-2 border-slate-200 bg-white p-5 md:p-6">
        {/* 요약 정보 */}
        <div className="grid gap-3 sm:grid-cols-2">
          <SummaryItem label="진행 방식" value={isRelay ? "릴레이 게임" : "단판 게임"} />
          <SummaryItem label="선택 게임" value={isRelay ? "릴레이 준비 중" : gameLabel} />
          <SummaryItem label="난이도" value={diffLabel} />
          <SummaryItem label="문제 수" value={`${TYPING_TOTAL_QUESTIONS}문제`} />
        </div>

        {/* 상세 정보 */}
        <div className="mt-4 grid gap-2 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
          {infoItems.map((item) => (
            <div key={item.label} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-slate-500">{item.label}</span>
              <span className="font-medium text-slate-700">{item.value}</span>
            </div>
          ))}
        </div>

        {/* 비회원 체험 횟수 */}
        {isGuest && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-blue-50 px-4 py-3">
            <span className="text-sm font-medium text-blue-700">비회원 무료 체험</span>
            <span className="text-sm font-bold text-blue-700">남은 체험 {remainingPlayCount}회</span>
          </div>
        )}

        {/* 릴레이 준비 중 안내 */}
        {isRelay && (
          <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3">
            <p className="break-keep text-sm font-medium text-amber-700">
              릴레이 자동 진행 기능을 연결하고 있습니다. 단판 게임은 지금 이용할 수 있습니다.
            </p>
            <Button
              onClick={onSwitchToSingle}
              variant="outline"
              className="mt-3 min-h-[44px] w-full rounded-xl border-amber-300 text-amber-700 hover:bg-amber-100 sm:w-auto"
            >
              단판으로 변경
            </Button>
          </div>
        )}

        {/* 저장 기능 안내 */}
        <p className="mt-4 flex items-start gap-1.5 break-keep text-xs text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          학습 기록과 랭킹 저장 기능은 연결 준비 중입니다.
        </p>

        {/* 시작 버튼 */}
        <Button
          onClick={onStart}
          disabled={!canStart}
          className={cn(
            "mt-5 min-h-[48px] w-full rounded-xl py-3 text-base",
            canStart ? "bg-blue-600 hover:bg-blue-700 text-white" : "bg-slate-200 text-slate-400"
          )}
        >
          <Play className="mr-2 h-5 w-5" />
          문제풀기 시작
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </section>
  );
}

function SummaryItem({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3">
      <span className="text-sm text-slate-500">{label}</span>
      <span className="text-sm font-bold text-slate-800">{value}</span>
    </div>
  );
}