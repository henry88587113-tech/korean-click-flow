import React from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CheckCircle2, CircleSlash, MinusCircle, XCircle } from "lucide-react";
import { examTypeLabel, levelTestLabel } from "@/components/exams/examLabels";
import ExamReviewSection from "@/components/exams/ExamReviewSection";
import ExamShareButton from "@/components/exams/ExamShareButton";

function formatDateTime(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });
}

function StatCard({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-800">{value}</p>
      {sub ? <p className="mt-0.5 text-[11px] text-slate-400">{sub}</p> : null}
    </div>
  );
}

function ChoiceMark({ choice }) {
  const marks = { 1: "①", 2: "②", 3: "③", 4: "④" };
  return <span className="text-base">{marks[choice] || "–"}</span>;
}

// 시험 결과 화면(채점 완료). 정답·해설은 관리자가 공개한 경우에만 서버가 내려준다.
// mode="guest": 비회원 무료 체험 결과 — 후기·공유는 숨기고, 안내 버튼(guestActions)을 대신 보여 준다.
export default function ExamResultView({ result, mode = "member", guestActions = null }) {
  const { attempt, exam, summary, rows, reveal_answers: reveal, area_stats: areaStats } = result;
  const guest = mode === "guest";
  // 레벨테스트·비공개 시험·비회원 체험은 후기·공유 대상이 아니다(서버에서도 동일하게 차단).
  const reviewable =
    !guest && Boolean(exam) && exam.status === "published" && exam.is_level_test !== true;

  return (
    <div className="space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-600">
            {exam ? examTypeLabel(exam.exam_type) : "시험"}
          </Badge>
          <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-600">
            채점 완료
          </Badge>
          {guest ? (
            <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-600">
              무료 체험 결과 · 정식 성적과 별도
            </Badge>
          ) : null}
          {attempt.is_test_attempt ? (
            <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
              테스트 응시
            </Badge>
          ) : null}
          {exam?.is_level_test ? (
            <Badge variant="outline" className="border-indigo-200 bg-indigo-50 text-indigo-600">
              레벨테스트 · {levelTestLabel(exam.level_code, exam.set_label)}
            </Badge>
          ) : null}
          <span className="text-xs font-medium text-slate-500">
            {exam?.round_label || ""} · v{attempt.exam_version}
          </span>
        </div>
        <h1 className="mt-3 text-2xl font-bold text-slate-800">{attempt.exam_title || exam?.title}</h1>
        <p className="mt-1 text-sm text-slate-500">
          응시 일시 {formatDateTime(attempt.started_at)} · 제출 {formatDateTime(attempt.submitted_at)}
        </p>

        <div className="mt-5 rounded-xl bg-slate-50 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-500">획득 점수</p>
              <p className="mt-1 text-3xl font-bold text-blue-600">
                {attempt.total_score}
                <span className="ml-1 text-base font-semibold text-slate-400">
                  / {attempt.max_score}점
                </span>
              </p>
            </div>
            <p className="text-sm font-semibold text-slate-600">
              점수 환산 {attempt.score_percent}% · 정답률 {summary.accuracy_percent}%
            </p>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="총 문항" value={`${summary.question_count}문항`} />
        <StatCard
          label="정답"
          value={`${summary.correct_count}문항`}
          sub={<span className="text-emerald-600">정답률 {summary.accuracy_percent}%</span>}
        />
        <StatCard label="오답" value={`${summary.wrong_count}문항`} sub="답했지만 틀린 문항" />
        <StatCard label="미응답" value={`${summary.unanswered_count}문항`} sub="0점 처리" />
      </div>

      {Array.isArray(areaStats) && areaStats.length > 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-bold text-slate-800">평가 영역별 정답률</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            정답 CSV의 평가영역(6번째 열)을 등록한 시험에서만 표시됩니다. 낮은 영역부터 확인해 보세요.
          </p>
          <div className="mt-3 space-y-2">
            {[...areaStats]
              .sort((a, b) => a.accuracy_percent - b.accuracy_percent)
              .map((a) => (
                <div key={a.area} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 truncate text-xs font-semibold text-slate-600">{a.area}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${a.accuracy_percent >= 70 ? "bg-emerald-500" : a.accuracy_percent >= 40 ? "bg-amber-400" : "bg-red-400"}`}
                      style={{ width: `${Math.min(100, Math.max(0, a.accuracy_percent))}%` }}
                    />
                  </div>
                  <span className="w-24 shrink-0 text-right text-xs font-medium text-slate-500">
                    {a.correct_count}/{a.question_count} · {a.accuracy_percent}%
                  </span>
                </div>
              ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-800">문항별 결과</h2>
          <p className="text-xs text-slate-500">
            {reveal
              ? "정답·해설이 공개된 시험입니다."
              : guest
                ? "무료 체험에서는 정답·해설을 공개하지 않습니다."
                : "정답·해설은 관리자가 공개하지 않은 시험입니다."}
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {rows.map((row) => (
            <div key={row.question_number} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="w-10 shrink-0 text-sm font-bold text-slate-700">{row.question_number}번</span>
              <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
                내 답 <ChoiceMark choice={row.selected_choice} />
                {row.selected_choice === 0 ? <span className="text-xs text-slate-400">(미응답)</span> : null}
              </span>
              <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold">
                {row.is_correct ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    <span className="text-emerald-600">정답</span>
                  </>
                ) : row.selected_choice === 0 ? (
                  <>
                    <MinusCircle className="h-4 w-4 text-slate-400" />
                    <span className="text-slate-500">미응답</span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 text-red-500" />
                    <span className="text-red-600">오답</span>
                  </>
                )}
                <span className="ml-2 text-slate-500">{row.points_earned} / {row.max_points}점</span>
              </span>

              {reveal ? (
                <div className="w-full rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                    정답 <ChoiceMark choice={row.correct_choice} />
                  </span>
                  {row.explanation ? <span className="ml-3">해설: {row.explanation}</span> : null}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {reviewable ? (
        <ExamReviewSection examId={exam?.id || attempt.exam_id} />
      ) : null}

      {guest ? (
        guestActions
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild className="rounded-xl">
            <Link to="/korean-exams">다른 시험 보기</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-xl border-slate-200">
            <Link to="/my-learning?tab=exams">나의 시험 기록</Link>
          </Button>
          {reviewable ? <ExamShareButton exam={exam} label="시험 공유" /> : null}
        </div>
      )}

      {summary.unanswered_count > 0 ? (
        <p className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <CircleSlash className="h-3.5 w-3.5" />
          미응답 문항은 0점으로 채점되었습니다.
        </p>
      ) : null}
    </div>
  );
}