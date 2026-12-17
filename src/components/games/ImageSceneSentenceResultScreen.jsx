import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Check, X, RotateCcw, Trophy, Sparkles, MessageSquareOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";
import ResultCelebration from "@/components/games/ResultCelebration";

function formatElapsed(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}분 ${r}초`;
}

function StatusBadge({ status }) {
  if (status === "accepted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
        <Check className="h-3 w-3" /> 정답
      </span>
    );
  }
  if (status === "duplicate") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700">
        <Sparkles className="h-3 w-3" /> 중복
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
      <X className="h-3 w-3" /> 오답
    </span>
  );
}

function SummaryItem({ label, value, accent = "slate" }) {
  const accentClass =
    accent === "emerald" ? "text-emerald-700"
    : accent === "red" ? "text-red-700"
    : accent === "blue" ? "text-blue-700"
    : "text-slate-800";
  return (
    <div className="rounded-xl bg-slate-50 px-3 py-2">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-bold ${accentClass}`}>{value}</p>
    </div>
  );
}

function ImageCard({ record, index, level }) {
  const submissions = Array.isArray(record?.submissions) ? record.submissions : [];
  const completed = record?.isCorrect;
  const noInput = submissions.length === 0 && !record?.userAnswer;

  return (
    <div
      className={`rounded-xl border-2 p-4 ${
        completed ? "border-emerald-100 bg-emerald-50"
        : noInput ? "border-slate-100 bg-white"
        : "border-amber-100 bg-amber-50"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold text-slate-700">이미지 {index + 1}</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            completed ? "bg-emerald-200 text-emerald-700"
            : noInput ? "bg-slate-200 text-slate-600"
            : "bg-amber-200 text-amber-700"
          }`}
        >
          {completed ? "완료" : noInput ? "입력 없음" : "미완료"}
        </span>
      </div>

      {noInput ? (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-3 text-sm text-slate-500">
          <MessageSquareOff className="h-4 w-4" />
          입력 없음
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {submissions.map((sub, i) => (
            <div key={i} className="rounded-lg bg-white px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="break-keep text-sm text-slate-800">{sub.sentence}</p>
                <StatusBadge status={sub.status} />
              </div>
              {sub.meaningKey && (
                <p className="mt-1 text-xs text-slate-400">
                  의미그룹: {sub.meaningKey}
                  {level === "advanced" && sub.status === "accepted" ? ` · 상세도 ${sub.detailLevel}` : ""}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ImageSceneSentenceResultScreen({
  records,
  score,
  correctCount,
  wrongCount,
  totalQuestions,
  elapsedSeconds,
  saveState,
  onRetry,
  backTo = "/games/image-word-typing",
  title,
  level = "intermediate",
}) {
  const sorted = useMemo(
    () => [...records].sort((a, b) => (a.questionIndex || 0) - (b.questionIndex || 0)),
    [records]
  );

  const avgResponseSeconds = useMemo(() => {
    const active = sorted.filter((r) => Array.isArray(r?.submissions) && r.submissions.length > 0);
    if (active.length === 0) return 0;
    const total = active.reduce((sum, r) => sum + (Number(r.timeSpentSeconds) || 0), 0);
    return Math.round((total / active.length) * 10) / 10;
  }, [sorted]);

  const accuracy = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  const noInputCount = sorted.filter(
    (r) => (!Array.isArray(r?.submissions) || r.submissions.length === 0) && !r?.userAnswer
  ).length;

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <WrongNotebookRecorder records={records} gameType="image_word_typing" />
      <div className="mx-auto max-w-2xl px-4 py-8 md:py-12">
        <div className="rounded-2xl border-2 border-violet-100 bg-white p-6 text-center shadow-sm">
          <div className="mb-3 flex justify-start">
            <Link to="/games">
              <Button variant="ghost" size="sm" className="h-9 gap-1 rounded-lg px-2 text-slate-600 hover:bg-slate-100">
                <ArrowLeft className="h-4 w-4" /> 게임 목록으로
              </Button>
            </Link>
          </div>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100">
            <Trophy className="h-7 w-7 text-violet-600" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-800">{title}</h1>
          <p className="mt-1 text-4xl font-extrabold text-violet-700">{score}점</p>
          <ResultCelebration gameKey="image_word_typing" accuracy={accuracy} score={score} />
          {saveState === "saving" && <p className="mt-2 text-xs text-slate-400">학습 기록 저장 중…</p>}
          {saveState === "saved" && <p className="mt-2 text-xs text-emerald-600">학습 기록이 저장되었습니다.</p>}
          {saveState === "error" && <p className="mt-2 text-xs text-red-500">학습 기록 저장에 실패했습니다.</p>}
          {saveState === "idle" && <p className="mt-2 text-xs text-slate-400">비회원은 학습 기록이 저장되지 않습니다.</p>}

          <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
            <SummaryItem label="완료 이미지" value={`${correctCount}개`} accent="emerald" />
            <SummaryItem label="미완료 이미지" value={`${wrongCount}개`} accent="red" />
            <SummaryItem label="정확도" value={`${accuracy}%`} accent="blue" />
            <SummaryItem label="총 게임시간" value={formatElapsed(elapsedSeconds)} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <SummaryItem label="평균 풀이시간" value={`${avgResponseSeconds}초`} />
            <SummaryItem label="입력 없음 이미지" value={`${noInputCount}개`} />
          </div>
        </div>

        <div className="mt-6 space-y-3">
          {sorted.map((record, i) => (
            <ImageCard key={record.questionIndex ?? i} record={record} index={i} level={level} />
          ))}
        </div>

        <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button onClick={onRetry} className="h-11 rounded-xl bg-violet-600 hover:bg-violet-700 px-6">
            <RotateCcw className="mr-2 h-4 w-4" />
            다시 하기
          </Button>
          <Link to={backTo}>
            <Button variant="outline" className="h-11 rounded-xl px-6">
              <ArrowLeft className="mr-2 h-4 w-4" />
              게임으로
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}