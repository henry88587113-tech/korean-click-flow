import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CheckCircle2, XCircle, RotateCcw, Flame, Gamepad2, Save } from "lucide-react";
import WrongAnswerPractice from "@/components/games/WrongAnswerPractice";
import {
  SENTENCE_TRANSFORM_ROUND_LABELS,
  SENTENCE_TRANSFORM_ROUND_TYPES,
} from "../../../base44/shared/sentenceTransformUtils";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";
import ResultCelebration from "@/components/games/ResultCelebration";

function StatBox({ label, value, accent = "text-slate-800" }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-black tabular-nums ${accent}`}>{value}</p>
    </div>
  );
}

/**
 * 문장 변신 결과 화면 — 기존 말문클릭 결과 UI 스타일을 따른다.
 * 표시: 총 점수(0~100) / 정확도 / 정예답 / 최고 콤보 / 단계별(현재·과거·미래·안·못) 정확도.
 */
export default function SentenceTransformResultScreen({
  records = [],
  difficulty,
  score,
  correctCount,
  wrongCount,
  bestCombo,
  roundAccuracies,
  saveState,
  isAuthenticated,
  onReplay,
}) {
  const total = 10;
  const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const difficultyLabel = difficulty === "beginner" ? "초급" : "중·고급";
  const retryRecords = records.map((r) => ({ ...r, gameType: "sentence_transform" }));

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-10">
      <WrongNotebookRecorder records={records} gameType="sentence_transform" />
      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-100">
          <CheckCircle2 className="h-7 w-7 text-violet-600" />
        </div>
        <h1 className="mt-4 text-2xl font-black text-slate-800 md:text-3xl">문장 변신 완료!</h1>
        <p className="mt-2 text-sm text-slate-500">{difficultyLabel} · 서로 다른 문장 10개 · 10문제</p>
      </div>

      <div className="mt-6 rounded-2xl border-2 border-violet-100 bg-violet-50 p-6 text-center">
        <p className="text-xs font-bold text-violet-500">총 점수</p>
        <p className="mt-1 text-5xl font-black tabular-nums text-violet-700">
          {score}
          <span className="ml-1 text-lg font-bold text-violet-400">/ 100</span>
        </p>
        <p className="mt-2 text-sm font-medium text-slate-600">정확도 {accuracy}%</p>
          <ResultCelebration gameKey="sentence_transform" accuracy={accuracy} score={score} />
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <StatBox label="정답" value={`${correctCount} / ${total}`} accent="text-emerald-600" />
        <StatBox label="오답" value={`${wrongCount} / ${total}`} accent="text-red-600" />
        <StatBox
          label="최고 Combo"
          value={`×${bestCombo || 0}`}
          accent="text-amber-600"
        />
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-sm font-bold text-slate-700">단계별 정확도</p>
        <div className="mt-3 space-y-2">
          {SENTENCE_TRANSFORM_ROUND_TYPES.map((roundType) => {
            const stat = roundAccuracies?.[roundType] || { correct: 0, total: 0, accuracy: 0 };
            return (
              <div key={roundType} className="flex items-center gap-3">
                <span className="w-20 shrink-0 text-sm font-medium text-slate-600">
                  {SENTENCE_TRANSFORM_ROUND_LABELS[roundType]}
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${stat.accuracy >= 60 ? "bg-emerald-400" : stat.accuracy > 0 ? "bg-amber-400" : "bg-slate-200"}`}
                    style={{ width: `${stat.accuracy}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right text-xs font-bold tabular-nums text-slate-600">
                  {stat.correct}/{stat.total} · {stat.accuracy}%
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 저장 상태 안내 */}
      {isAuthenticated ? (
        <div className="mt-5 text-center">
          {saveState === "saving" && (
            <p className="text-sm font-medium text-slate-500">점수를 저장하고 있습니다…</p>
          )}
          {saveState === "saved" && (
            <p className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-600">
              <Save className="h-4 w-4" /> 학습 기록과 누적 점수에 저장되었습니다!
            </p>
          )}
          {saveState === "error" && (
            <p className="text-sm font-bold text-red-500">저장에 실패했습니다. 아래에서 다시 시도해 주세요.</p>
          )}
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border-2 border-amber-200 bg-amber-50 p-5 text-center">
          <p className="text-sm font-bold text-amber-800">로그인하고 점수를 저장해 보세요!</p>
          <div className="mt-3 flex flex-col justify-center gap-2 sm:flex-row">
            <Link to="/register">
              <Button className="w-full rounded-xl bg-amber-500 px-6 font-bold text-white hover:bg-amber-600 sm:w-auto">
                회원가입하고 점수 저장
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="outline" className="w-full rounded-xl px-6 sm:w-auto">
                로그인
              </Button>
            </Link>
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
        <Button
          onClick={onReplay}
          className="rounded-xl bg-violet-600 px-6 font-bold text-white hover:bg-violet-700"
        >
          <RotateCcw className="mr-2 h-4 w-4" /> 다시 플레이
        </Button>
        <Link to="/games">
          <Button variant="outline" className="w-full rounded-xl px-6 sm:w-auto">
            <Gamepad2 className="mr-2 h-4 w-4" /> 게임 학습으로
          </Button>
        </Link>
      </div>

      <div className="mt-6 flex justify-center">
        <WrongAnswerPractice records={retryRecords} title="문장 변신 오답 다시 풀기" />
      </div>

      {records.length > 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-sm font-bold text-slate-700">문제별 결과</p>
          <div className="mt-2 space-y-1.5">
            {records.map((r, i) => (
              <div
                key={i}
                className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${
                  r.isCorrect ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"
                }`}
              >
                {r.isCorrect ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span className="break-keep" dir="auto">
                  {r.prompt}
                  {!r.isCorrect && (
                    <b className="ml-1">→ {r.correctAnswer}</b>
                  )}
                  {r.combo > 1 && (
                    <span className="ml-1 inline-flex items-center gap-0.5 font-bold">
                      <Flame className="h-3 w-3" />×{r.combo}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}