import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  CheckCircle2,
  Hash,
  Loader2,
  RefreshCw,
  Trophy,
  XCircle,
} from "lucide-react";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";
import ResultCelebration from "@/components/games/ResultCelebration";

/**
 * 낱말 퍼즐(word_puzzle) 결과 화면 — 10단어 100점 기준.
 * - 맞힌 단어 초록 O 카드 / 틀린·미완료 단어 빨간 X 카드.
 * - 정답은 getWordPuzzleAnswerKey 결과(게임 종료 후 로드)로 표시한다.
 * - 저장 상태(saveState)와 재시도(onRetrySave)를 지원한다.
 */
export default function WordPuzzleResultScreen({
  records,
  answerKey,
  answerKeyLoading,
  saveState,
  onRetrySave,
  difficulty,
  onReplay,
}) {
  const list = Array.isArray(records) ? records : [];
  const total = Math.max(1, list.length);
  const solved = list.filter((r) => r?.isCorrect).length;
  const missed = total - solved;
  const accuracy = Math.round((solved / total) * 100);
  const totalMistakes = list.reduce((sum, r) => sum + (Number(r?.mistakes) || 0), 0);
  const score = solved * 10;
  const levelText =
    difficulty === "beginner"
      ? "초급"
      : difficulty === "intermediate"
      ? "중급"
      : difficulty === "advanced"
      ? "고급"
      : "중·고급";

  // 정답 key — { puzzle_id, category, level, words: [{word_no, direction, clue, answer}] }
  const questionCode = list[0]?.questionCode || "";
  const keyWords = answerKey?.[questionCode]?.words || [];
  const answerByWordNo = {};
  keyWords.forEach((w) => {
    answerByWordNo[Number(w.word_no)] = String(w.answer || "");
  });

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <WrongNotebookRecorder records={records} gameType="word_puzzle" />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8">
        {/* 점수 요약 */}
        <section className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
            <Trophy className="h-6 w-6" />
          </span>
          <p className="mt-3 text-xs font-bold text-slate-500">낱말 퍼즐 · {levelText}</p>
          <p className="mt-1 text-4xl font-black tabular-nums text-slate-800">
            {score} <span className="text-xl font-bold text-slate-400">/ 100점</span>
          </p>
          <div className="flex justify-center">
            <ResultCelebration gameKey="word_puzzle" accuracy={accuracy} score={score} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 px-2 py-3">
              <p className="text-[11px] font-bold text-slate-500">정답</p>
              <p className="mt-0.5 text-lg font-black text-emerald-600">{solved}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-2 py-3">
              <p className="text-[11px] font-bold text-slate-500">오답·미완료</p>
              <p className="mt-0.5 text-lg font-black text-red-500">{missed}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-2 py-3">
              <p className="text-[11px] font-bold text-slate-500">정확도</p>
              <p className="mt-0.5 text-lg font-black text-slate-800">{accuracy}%</p>
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-400">
            오답 시도 {totalMistakes}회 · 단어당 10점 · 총 10단어 기준
          </p>
        </section>

        {/* 저장 상태 */}
        {saveState === "saving" && (
          <p className="mt-4 flex items-center justify-center gap-2 text-sm font-medium text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> 학습 기록을 저장하고 있어요...
          </p>
        )}
        {saveState === "saved" && (
          <p className="mt-4 text-center text-sm font-bold text-emerald-600">
            ✅ 학습 기록이 저장되었어요.
          </p>
        )}
        {saveState === "error" && (
          <div className="mt-4 text-center">
            <p className="text-sm font-bold text-red-500">
              학습 기록 저장에 실패했어요. 다시 시도해 주세요.
            </p>
            <Button variant="outline" size="sm" className="mt-2" onClick={onRetrySave}>
              <RefreshCw className="h-4 w-4" /> 다시 저장
            </Button>
          </div>
        )}

        {/* 10단어 전체 상세 검토 목록 */}
        <section className="mt-6">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-800">
            <Hash className="h-4 w-4 text-blue-600" /> 단어 전체 검토
          </h2>
          <div className="mt-3 space-y-3">
            {list.map((record, index) => {
              const isCorrect = !!record?.isCorrect;
              const correctAnswer = answerByWordNo[Number(record?.wordNo)] || record?.correctAnswer || "";
              const mistakesCount = Number(record?.mistakes) || 0;
              return (
                <div
                  key={`${record?.questionCode || "q"}-${index}`}
                  className={
                    "rounded-2xl border p-4 shadow-sm " +
                    (isCorrect
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "border-red-200 bg-red-50/60")
                  }
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {isCorrect ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-5 w-5 shrink-0 text-red-500" />
                      )}
                      <p className={"text-sm font-bold " + (isCorrect ? "text-emerald-700" : "text-red-700")}>
                        {index + 1}번 단어
                      </p>
                    </div>
                    <span
                      className={
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black " +
                        (isCorrect ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600")
                      }
                    >
                      {isCorrect ? "O +10점" : "X 0점"}
                    </span>
                  </div>
                  <p className="mt-1 break-keep text-xs font-medium text-slate-600">{record?.prompt}</p>
                  <div className="mt-2 space-y-1 text-xs">
                    <p className="text-slate-600">
                      내 답:{" "}
                      <span className={isCorrect ? "font-bold text-emerald-700" : "font-bold text-red-600"}>
                        {record?.answerStatus === "timeout" && !record?.userAnswer
                          ? "시간 종료 · 미응답"
                          : record?.userAnswer || "(빈 답)"}
                      </span>
                    </p>
                    {!isCorrect &&
                      (answerKeyLoading ? (
                        <p className="flex items-center gap-1.5 text-slate-400">
                          <Loader2 className="h-3 w-3 animate-spin" /> 정답 불러오는 중...
                        </p>
                      ) : correctAnswer ? (
                        <p className="text-slate-600">
                          정답: <span className="font-bold text-blue-700">{correctAnswer}</span>
                        </p>
                      ) : null)}
                    <p className={"font-medium " + (isCorrect ? "text-emerald-700/80" : "text-red-700/80")}>
                      {record?.explanation}
                      {mistakesCount > 0 ? ` · 오답 시도 ${mistakesCount}회` : ""}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 하단 액션 */}
        <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {onReplay && (
            <Button onClick={onReplay} className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
              <RefreshCw className="h-4 w-4" /> 다시 도전
            </Button>
          )}
          <Link to="/games">
            <Button variant="outline" className="w-full rounded-xl sm:w-auto">
              <ArrowLeft className="h-4 w-4" /> 게임 목록
            </Button>
          </Link>
          <Link to="/my-learning">
            <Button variant="outline" className="w-full rounded-xl sm:w-auto">
              학습 기록 보기
            </Button>
          </Link>
        </div>
      </main>
    </div>
  );
}