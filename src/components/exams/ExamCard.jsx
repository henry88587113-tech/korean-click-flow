import React from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Clock, Trophy, ArrowRight, FlaskConical } from "lucide-react";
import { examStatusMeta, examTypeLabel } from "@/components/exams/examLabels";
import ExamCover from "@/components/exams/ExamCover";
import ExamRatingSummary from "@/components/exams/ExamRatingSummary";
import ExamShareButton from "@/components/exams/ExamShareButton";
import ExamLevelBadge from "@/components/exams/ExamLevelBadge";
import { examHasDifficulty } from "@/components/exams/examDifficulty";

// 시험 목록 카드 — 상단에 해당 시험의 '실제 표지'(웹진 대표 이미지 또는 PDF 첫 페이지)를 두고,
// 그 아래 시험명·회차·문항 수·총점·시간·최근 응시 결과·시작 버튼을 표시한다.
// 관리자에게는 비공개 시험도 보이며, '테스트 응시'로 기존 응시 화면(/korean-exams/:id?test=1)을 재사용한다.
export default function ExamCard({ exam, latestAttempt, isAdmin = false, cover = null, reviewSummary = null }) {
  const status = examStatusMeta(exam.status);
  const canStart = exam.status === "published";
  const adminOnly = isAdmin && !canStart;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-blue-300 hover:shadow-lg">
      <div className="relative bg-slate-100">
        <ExamCover cover={cover} title={exam.title} />
        {/* 난이도 배지는 표지 원본을 가리지 않도록 왼쪽 아래에 겹쳐 표시한다(제목·회차는 좌측 상단). */}
        {examHasDifficulty(exam) ? (
          <div className="absolute bottom-3 left-3">
            <ExamLevelBadge exam={exam} variant="cover" />
          </div>
        ) : null}
        <div className="absolute left-3 top-3 flex flex-col items-start gap-1.5">
          <Badge variant="outline" className="border-blue-200 bg-white/95 text-blue-600 shadow-sm">
            {examTypeLabel(exam.exam_type)}
          </Badge>
          {adminOnly ? (
            <Badge variant="outline" className="border-amber-200 bg-amber-50/95 text-amber-700 shadow-sm">
              {status.label} · 관리자 전용
            </Badge>
          ) : (
            <Badge variant="outline" className={status.className + " shadow-sm"}>
              {status.label}
            </Badge>
          )}
        </div>
        {latestAttempt && !adminOnly ? (
          <div className="absolute bottom-3 right-3 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
            최근 {latestAttempt.total_score}점
            {latestAttempt.status !== "graded" ? " (채점 전)" : ""}
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-base font-bold leading-snug text-slate-800">{exam.title}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {exam.round_label ? (
            <p className="text-xs font-semibold text-blue-600">{exam.round_label}</p>
          ) : null}
          {examHasDifficulty(exam) ? <ExamLevelBadge exam={exam} variant="detail" /> : null}
        </div>
        {!adminOnly ? (
          <div className="mt-2">
            <ExamRatingSummary summary={reviewSummary} />
          </div>
        ) : null}

        <dl className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
          <div>
            <dt className="text-[11px] text-slate-500">문항 수</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-800">{exam.question_count || 0}문항</dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500">총점</dt>
            <dd className="mt-0.5 text-sm font-semibold text-slate-800">{exam.total_score || 0}점</dd>
          </div>
          <div>
            <dt className="text-[11px] text-slate-500">시간</dt>
            <dd className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-slate-800">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {exam.duration_minutes ? `${exam.duration_minutes}분` : "-"}
            </dd>
          </div>
        </dl>

        <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-500">
          {adminOnly ? (
            <>
              <FlaskConical className="h-3.5 w-3.5 text-amber-500" />
              학습자에게는 노출되지 않는 시험입니다
            </>
          ) : latestAttempt ? (
            <>
              <Trophy className="h-3.5 w-3.5 text-amber-500" />
              최근 점수 <span className="font-semibold text-slate-700">{latestAttempt.total_score}점</span>
              {latestAttempt.status !== "graded" ? " (채점 전)" : " · 응시 완료"}
            </>
          ) : (
            <>
              <Trophy className="h-3.5 w-3.5 text-slate-300" />
              아직 응시 기록이 없습니다
            </>
          )}
        </div>

        <div className="mt-4 flex-1" />
        {adminOnly ? (
          <Button
            asChild
            variant="outline"
            className="w-full rounded-xl border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 hover:text-amber-800"
          >
            <Link to={`/korean-exams/${exam.id}?test=1`}>
              <FlaskConical className="mr-1.5 h-4 w-4" />
              테스트 응시
            </Link>
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              asChild
              disabled={!canStart}
              className={
                "flex-1 rounded-xl " +
                (canStart ? "bg-blue-600 text-white hover:bg-blue-700" : "bg-slate-200 text-slate-500")
              }
            >
              <Link to={`/korean-exams/${exam.id}`} aria-disabled={!canStart}>
                시험 시작
                <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
            <ExamShareButton
              exam={exam}
              coverUrl={cover?.url || ""}
              label=""
              className="shrink-0 border-slate-200"
            />
          </div>
        )}
      </div>
    </article>
  );
}