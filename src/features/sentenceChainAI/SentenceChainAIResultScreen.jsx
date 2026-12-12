import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { Sparkles, RotateCcw, ArrowLeft, MessageSquareText, NotebookPen, Bot, User, Check, Clock, Loader2 } from "lucide-react";
import { SENTENCE_CHAIN_DIFFICULTY_LABELS, SENTENCE_CHAIN_MAX_SCORE } from "./sentenceChainAIConfig";
import SentenceChainWrongNoteDialog from "./SentenceChainWrongNoteDialog";

export default function SentenceChainAIResultScreen({
  difficulty,
  scenarioResults,
  wrongNotes,
  completedSentences,
  score,
  turnTimings,
  onRetry,
  backTo = "/games",
}) {
  const diffLabel = SENTENCE_CHAIN_DIFFICULTY_LABELS[difficulty] || "";
  const [showWrongNotes, setShowWrongNotes] = useState(false);
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error
  const [savingRef, setSavingRef] = useState(false);

  const totalScenarios = scenarioResults.length;
  const wrongEndCount = scenarioResults.filter((r) => r.end_reason === "wrong").length;
  const timeoutCount = scenarioResults.filter((r) => r.end_reason === "timeout").length;
  const completedCount = scenarioResults.filter((r) => r.end_reason === "completed").length;
  const correctTurns = turnTimings.filter((t) => t.verdict === "CORRECT").length;

  // 평균 응답 시간(학생 턴만, AI 시간 제외)
  const avgResponseSec =
    turnTimings.length > 0
      ? (turnTimings.reduce((acc, t) => acc + (Number(t.elapsed_ms) || 0), 0) / turnTimings.length / 1000).toFixed(1)
      : "0.0";

  // 오답노트/완성문장 DB 저장(게임 종료 시 1회)
  useEffect(() => {
    if (savingRef) return;
    if (!wrongNotes || wrongNotes.length === 0) return;
    setSavingRef(true);
    setSaveState("saving");
    (async () => {
      try {
        const records = wrongNotes.map((n) => ({ ...n }));
        await base44.entities.SentenceChainWrongNote.bulkCreate(records);
        setSaveState("saved");
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error("[SentenceChainWrongNote] bulkCreate failed", err);
        setSaveState("error");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-6 shadow-sm">
          <Sparkles className="mx-auto h-10 w-10 text-violet-500" />
          <h1 className="mt-3 text-center text-xl font-bold text-slate-800">
            {diffLabel} 문장 연결 완료
          </h1>

          {/* 최종 점수 */}
          <div className="mt-5 rounded-2xl bg-gradient-to-br from-violet-500 to-emerald-500 p-5 text-center text-white">
            <p className="text-xs font-medium text-white/80">최종 점수</p>
            <p className="mt-1 text-5xl font-extrabold tabular-nums">
              {score}<span className="text-2xl font-bold text-white/70"> / {SENTENCE_CHAIN_MAX_SCORE}</span>
            </p>
          </div>

          {/* 상세 통계 */}
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-center">
              <p className="text-xs text-emerald-600">정답 TURN</p>
              <p className="text-2xl font-bold text-emerald-700 tabular-nums">{correctTurns}</p>
            </div>
            <div className="rounded-xl bg-violet-50 p-3 text-center">
              <p className="text-xs text-violet-600">완벽 완성</p>
              <p className="text-2xl font-bold text-violet-700 tabular-nums">{completedCount}/{totalScenarios || 10}</p>
            </div>
            <div className="rounded-xl bg-red-50 p-3 text-center">
              <p className="text-xs text-red-600">오답 종료</p>
              <p className="text-2xl font-bold text-red-700 tabular-nums">{wrongEndCount}</p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3 text-center">
              <p className="text-xs text-amber-600">시간 초과</p>
              <p className="text-2xl font-bold text-amber-700 tabular-nums">{timeoutCount}</p>
            </div>
          </div>

          {/* 평균 응답 시간 + 저장 상태 */}
          <div className="mt-3 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5">
            <span className="text-xs text-slate-500">평균 응답 시간</span>
            <span className="text-sm font-bold text-slate-700 tabular-nums">{avgResponseSec}초</span>
          </div>
          <div className="mt-1.5 text-center text-[11px]">
            {saveState === "saving" && <span className="text-slate-400"><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />오답노트 저장 중…</span>}
            {saveState === "saved" && <span className="text-emerald-500">✓ 오답노트 저장됨</span>}
            {saveState === "error" && <span className="text-red-400">오답노트 저장 실패(네트워크 확인 후 다시 시도)</span>}
            {saveState === "idle" && <span className="text-slate-400">저장할 오답이 없어요</span>}
          </div>

          {/* 오답노트 보기 버튼 */}
          {wrongNotes.filter((n) => n.record_type === "wrong_note").length > 0 && (
            <Button
              variant="outline"
              className="mt-4 w-full rounded-xl"
              onClick={() => setShowWrongNotes(true)}
            >
              <NotebookPen className="mr-1 h-4 w-4" /> 오답노트 보기 ({wrongNotes.filter((n) => n.record_type === "wrong_note").length})
            </Button>
          )}

          {/* 완성한 문장 목록 */}
          {completedSentences.length > 0 && (
            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                <MessageSquareText className="h-4 w-4 text-violet-600" /> 완벽하게 완성한 문장
              </div>
              {completedSentences.map((r, i) => (
                <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-1 text-[11px] font-medium text-slate-400">
                    {r.question_number}. {r.topic} <span className="ml-1 text-emerald-500">+{r.earned_score}점</span>
                  </p>
                  <p className="break-keep text-sm leading-relaxed text-slate-800" dir="auto">{r.completed_sentence}</p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex gap-2">
            <Button variant="outline" className="flex-1 rounded-xl" onClick={onRetry}>
              <RotateCcw className="mr-1 h-4 w-4" /> 다시 하기
            </Button>
            <Link to={backTo} className="flex-1">
              <Button variant="ghost" className="w-full rounded-xl">
                <ArrowLeft className="mr-1 h-4 w-4" /> 게임 목록
              </Button>
            </Link>
          </div>
          <p className="mt-4 text-center text-[11px] text-slate-400">
            10문제 · 문제당 3턴 · 턴당 20초 · 만점 30점
          </p>
        </div>
      </div>

      <SentenceChainWrongNoteDialog open={showWrongNotes} onClose={() => setShowWrongNotes(false)} wrongNotes={wrongNotes} />
    </div>
  );
}