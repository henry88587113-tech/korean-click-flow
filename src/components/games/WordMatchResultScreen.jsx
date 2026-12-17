import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Puzzle,
  RefreshCw,
  Trophy,
  XCircle,
} from "lucide-react";
import WordMatchPairReview, {
  buildWordMatchPairRows,
  parseWordMatchUserAnswerJson,
} from "@/components/games/WordMatchPairReview";
import { WrongNotebookRecorder } from "@/components/games/WrongAnswerNotebook";
import ResultCelebration from "@/components/games/ResultCelebration";

/**
 * 단어 매칭(word_match) 결과 화면 — pair 단위 부분점수 기준.
 * - 문제당 정답 pair 1개 = 1점(최대 5점), 10문제 총 50쌍 → 최대 50점.
 * - 최종 결과는 문제 10개 성공/실패가 아니라 총 50 pair 기준으로 표시한다.
 * - 5/5 문제는 초록 카드, 0~4/5 문제는 빨간 카드(부분점수는 그대로 인정·표시).
 * - 각 문제의 정답 key는 getWordMatchAnswerKey 결과(answerKeys)로 표시한다.
 * - 저장 상태(saveState)와 재시도(onRetrySave)를 지원한다.
 */
export default function WordMatchResultScreen({
  records,
  answerKeys,
  answerKeysLoading,
  saveState,
  onRetrySave,
  difficulty,
  onReplay,
}) {
  const total = records.length;
  const totalPairs = total * 5;
  // pair 기준 집계 — points는 맞힌 pair 수(0~5)
  const matchedPairs = records.reduce((sum, r) => sum + (Number(r.points) || 0), 0);
  const missedPairs = Math.max(0, totalPairs - matchedPairs);
  const accuracy = totalPairs > 0 ? Math.round((matchedPairs / totalPairs) * 100) : 0;
  const totalMistakes = records.reduce((sum, r) => sum + (r.mistakes || 0), 0);
  const levelText = difficulty === "beginner" ? "초급" : "중·고급";

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <WrongNotebookRecorder records={records} gameType="word_match" />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 py-8">
        {/* 점수 요약 — 총 50 pair 기준 */}
        <section className="rounded-2xl border border-slate-100 bg-white p-6 text-center shadow-sm">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-600">
            <Trophy className="h-6 w-6" />
          </span>
          <p className="mt-3 text-xs font-bold text-slate-500">단어 매칭 · {levelText}</p>
          <p className="mt-1 text-4xl font-black tabular-nums text-slate-800">
            {matchedPairs} <span className="text-xl font-bold text-slate-400">/ {totalPairs}점</span>
          </p>
          <div className="flex justify-center">
            <ResultCelebration gameKey="word_match" accuracy={accuracy} score={matchedPairs} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-slate-50 px-2 py-3">
              <p className="text-[11px] font-bold text-slate-500">정답 매칭</p>
              <p className="mt-0.5 text-lg font-black text-emerald-600">{matchedPairs}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-2 py-3">
              <p className="text-[11px] font-bold text-slate-500">오답·미완료</p>
              <p className="mt-0.5 text-lg font-black text-red-500">{missedPairs}</p>
            </div>
            <div className="rounded-xl bg-slate-50 px-2 py-3">
              <p className="text-[11px] font-bold text-slate-500">정확도</p>
              <p className="mt-0.5 text-lg font-black text-slate-800">{accuracy}%</p>
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-400">
            매칭 실수 {totalMistakes}회 · 정답 pair 1개 = 1점 · 총 50쌍 기준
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
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={onRetrySave}
            >
              <RefreshCw className="h-4 w-4" /> 다시 저장
            </Button>
          </div>
        )}

        {/* 10문제 전체 상세 검토 목록 */}
        <section className="mt-6">
          <h2 className="flex items-center gap-2 text-base font-black text-slate-800">
            <Puzzle className="h-4 w-4 text-blue-600" /> 문제 전체 검토
          </h2>
          <div className="mt-3 space-y-3">
            {records.map((record, index) => {
              const key = answerKeys[record.questionCode];
              const rows = buildWordMatchPairRows(record, key);
              const points = Number(record.points) || 0;
              const isFull = points >= 5;
              const parsed = parseWordMatchUserAnswerJson(record.userAnswer);
              const mistakesCount =
                Number(record.mistakes) || Number(parsed.mistakes) || 0;
              return (
                <div
                  key={`${record.questionCode || "q"}-${index}`}
                  className={
                    "rounded-2xl border p-4 shadow-sm " +
                    (isFull
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "border-red-200 bg-red-50/60")
                  }
                >
                  {/* 문제 상단 요약 */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      {isFull ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-5 w-5 shrink-0 text-red-500" />
                      )}
                      <p
                        className={
                          "text-sm font-bold " + (isFull ? "text-emerald-700" : "text-red-700")
                        }
                      >
                        문제 {index + 1}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {record.category ? (
                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-500">
                          {record.category}
                        </span>
                      ) : null}
                      <span
                        className={
                          "rounded-full px-2 py-0.5 text-[10px] font-black " +
                          (isFull ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-600")
                        }
                      >
                        +{points}점
                      </span>
                    </div>
                  </div>
                  <p
                    className={
                      "mt-1 text-xs font-medium " + (isFull ? "text-emerald-700/80" : "text-red-700/80")
                    }
                  >
                    {record.explanation}
                    {mistakesCount > 0 ? ` · 매칭 실수 ${mistakesCount}회` : ""}
                  </p>

                  {/* pair별 판정 — 맞힌 pair 초록 O / 잘못 연결 빨간 X / 미완료 주황 △ */}
                  {answerKeysLoading ? (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-slate-400">
                      <Loader2 className="h-3 w-3 animate-spin" /> 정답 불러오는 중...
                    </p>
                  ) : rows.length > 0 ? (
                    <div className="mt-2">
                      <p className="text-[11px] font-bold text-slate-400">pair별 결과</p>
                      <WordMatchPairReview rows={rows} className="mt-1" />
                    </div>
                  ) : (
                    <p className="mt-2 text-xs font-medium text-slate-400">
                      정답: 5쌍 영어 ↔ 한국어 매칭
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 하단 액션 */}
        <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {onReplay && (
            <Button
              onClick={onReplay}
              className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
            >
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