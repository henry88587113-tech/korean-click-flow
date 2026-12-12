import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/use-toast";
import { ArrowLeft, BookOpen, CheckCircle2, Loader2, PencilLine, TriangleAlert } from "lucide-react";
import ExamPaperPane from "@/components/exams/ExamPaperPane";
import ExamAnswerPanel from "@/components/exams/ExamAnswerPanel";
import ExamMobileAnswerBar from "@/components/exams/ExamMobileAnswerBar";
import ExamSubmitDialog from "@/components/exams/ExamSubmitDialog";
import ExamCountdown from "@/components/exams/ExamCountdown";
import {
  refreshExamPaperUrl,
  saveExamAttemptAnswer,
  submitExamAttempt,
} from "@/services/examService";

// 정식 응시(회원) 기본 동작 — 비회원 체험은 actions 로 같은 화면·로직을 그대로 재사용한다.
const MEMBER_ACTIONS = {
  saveAnswer: (attemptId, questionNumber, choice) =>
    saveExamAttemptAnswer(attemptId, questionNumber, choice),
  submit: (attemptId) => submitExamAttempt(attemptId),
  refreshPaper: (examId) => refreshExamPaperUrl(examId),
};

// 응시 화면 본체.
// PC: 왼쪽 문제지 / 오른쪽 답안 패널(기존 구성 유지).
// 모바일: 문제지를 보면서 화면 하단 고정 답안 바로 ①②③④를 선택하고, 저장 성공 시 다음 문항으로 자동 이동한다.
// 답안은 선택 즉시 서버에 저장되어 새로고침 후에도 복구된다.
export default function ExamRunner({
  exam,
  attempt,
  questions,
  initialAnswers,
  paper,
  timeLimit,
  actions,
  badge,
  onSubmitted,
  onExit,
}) {
  const api = actions || MEMBER_ACTIONS;
  const total = questions.length;
  const [answers, setAnswers] = useState(() => {
    const map = {};
    for (const a of initialAnswers || []) {
      const n = Number(a.question_number);
      const choice = Number(a.selected_choice);
      if (n >= 1 && choice >= 1) map[n] = choice;
    }
    return map;
  });
  const [current, setCurrent] = useState(1);
  const [mobileTab, setMobileTab] = useState("paper");
  const [saveState, setSaveState] = useState("saved");
  // 저장에 실패한 선택(문항·답) — 재시도 버튼이 같은 값을 다시 저장한다.
  const [lastFailed, setLastFailed] = useState(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paperState, setPaperState] = useState(paper || { pdf_url: "", webzine_url: "" });
  const [refreshingPaper, setRefreshingPaper] = useState(false);
  const [timeUp, setTimeUp] = useState(false);
  // 문제지를 넓게 볼지(답안 패널 접기) 여부 — PC 전용 보기 옵션
  const [paperWide, setPaperWide] = useState(false);

  const queueRef = useRef(Promise.resolve());
  const aliveRef = useRef(true);
  const expireRef = useRef(false);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);

  // 제한시간 종료: 저장된 답안으로 서버가 채점·마감한 결과를 받아 결과 화면으로 넘긴다.
  // 중복 호출(타이머 종료 + 사용자 제출 + 저장 거부 응답)에는 서버가 기존 결과를 그대로 돌려준다.
  const handleTimeUp = async () => {
    if (expireRef.current) return;
    expireRef.current = true;
    setTimeUp(true);
    setSubmitting(true);
    try {
      await queueRef.current.catch(() => {});
      const data = await api.submit(attempt.id);
      if (!data?.result) throw new Error("채점 결과를 받지 못했습니다.");
      if (aliveRef.current) onSubmitted(data);
    } catch (e) {
      expireRef.current = false;
      if (!aliveRef.current) return;
      setSubmitting(false);
      toast({
        title: "시간 종료 처리에 실패했습니다.",
        description: e?.response?.data?.error || e.message,
        variant: "destructive",
      });
    }
  };

  // 자동 이동 판정은 비동기 저장이 끝난 시점의 최신 문항을 봐야 하므로 ref로도 유지한다.
  const currentRef = useRef(1);
  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  // 마지막으로 선택한 값 — 빠르게 연속 선택할 때 먼저 끝난 저장으로 화면이 넘어가지 않게 한다.
  const latestSelectRef = useRef({ questionNumber: 0, choice: 0 });

  // 선택한 답안을 기존 저장 API로 순차 저장한다(마지막 선택이 항상 서버 최종값).
  // 성공 여부를 돌려주므로 호출 측이 '다음 문항 이동' 여부를 결정한다.
  const saveAnswerNow = (questionNumber, choice) => {
    const task = queueRef.current
      .catch(() => {})
      .then(() => api.saveAnswer(attempt.id, questionNumber, choice))
      .then(() => true)
      .catch((e) => {
        // 서버가 제한시간 마감(409)을 알리면 즉시 자동 제출로 전환한다.
        if (e?.response?.status === 409) handleTimeUp();
        return false;
      });
    queueRef.current = task;
    return task;
  };

  // 답안 선택 → 저장 → (autoAdvance일 때) 다음 문항으로 이동.
  // 저장에 실패하면 이동하지 않고 오류·재시도 상태만 남긴다.
  const commitAnswer = async (questionNumber, choice, { autoAdvance }) => {
    latestSelectRef.current = { questionNumber, choice };
    setAnswers((prev) => ({ ...prev, [questionNumber]: choice }));
    setSaveState("saving");
    setLastFailed(null);
    const ok = await saveAnswerNow(questionNumber, choice);
    if (!aliveRef.current) return;
    if (!ok) {
      setSaveState("error");
      setLastFailed({ questionNumber, choice });
      return;
    }
    setSaveState("saved");
    const latest = latestSelectRef.current;
    if (
      autoAdvance &&
      latest.questionNumber === questionNumber &&
      latest.choice === choice &&
      currentRef.current === questionNumber &&
      questionNumber < total
    ) {
      setCurrent(questionNumber + 1);
    }
  };

  // PC 답안 패널: 자동 이동 없이 기존 동작 그대로 저장만 한다.
  const handleSelect = (choice) => {
    if (timeUp) return;
    void commitAnswer(currentRef.current, choice, { autoAdvance: false });
  };

  // 모바일 하단 답안 바: 저장 성공 후 다음 문항으로 자동 이동(마지막 문항은 이동·자동 제출 없음).
  const handleMobileSelect = (choice) => {
    if (timeUp) return;
    void commitAnswer(currentRef.current, choice, { autoAdvance: true });
  };

  // 저장 실패 재시도 — 실패한 같은 문항·같은 답안을 다시 저장한다.
  const handleRetrySave = () => {
    if (!lastFailed) return;
    void commitAnswer(lastFailed.questionNumber, lastFailed.choice, { autoAdvance: true });
  };

  const handleRefreshPaper = async () => {
    setRefreshingPaper(true);
    try {
      const data = await api.refreshPaper(exam.id);
      setPaperState({ pdf_url: data?.pdf_url || "", webzine_url: data?.webzine_url || "" });
    } catch {
      toast({ title: "문제지를 다시 불러오지 못했습니다.", variant: "destructive" });
    } finally {
      setRefreshingPaper(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      // 진행 중인 답안 저장이 끝난 뒤 제출한다.
      await queueRef.current.catch(() => {});
      const data = await api.submit(attempt.id);
      if (!data?.result) throw new Error("채점 결과를 받지 못했습니다.");
      onSubmitted(data);
    } catch (e) {
      toast({
        title: "제출에 실패했습니다.",
        description: e?.response?.data?.error || e.message,
        variant: "destructive",
      });
      setSubmitting(false);
      setConfirmOpen(false);
    }
  };

  const saveLabel =
    saveState === "saving"
      ? "답안 저장 중…"
      : saveState === "error"
        ? "저장 실패"
        : "저장 완료";

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-2 px-3 py-2.5 lg:px-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={onExit}
            className="h-9 rounded-lg px-2 text-slate-500"
          >
            <ArrowLeft className="mr-1 h-4 w-4" />
            나가기
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-800">{exam.title}</p>
            <p className="text-[11px] text-slate-500">
              {total}문항 · v{attempt.exam_version}
              {timeLimit?.minutes ? ` · 제한 ${timeLimit.minutes}분` : " · 시간 무제한"}
            </p>
          </div>
          {badge ? (
            <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-600">
              {badge}
            </Badge>
          ) : null}
          {attempt.is_test_attempt ? (
            <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700">
              테스트 응시
            </Badge>
          ) : null}
          {timeLimit && timeLimit.remaining_seconds !== null && timeLimit.remaining_seconds !== undefined ? (
            <ExamCountdown seconds={timeLimit.remaining_seconds} onExpire={handleTimeUp} />
          ) : null}
          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-600">
            응답 {answeredCount} / {total}
          </Badge>
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
              saveState === "error" ? "text-red-500" : "text-slate-400"
            }`}
          >
            {saveState === "saving" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : saveState === "error" ? (
              <TriangleAlert className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {saveLabel}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-[1500px] px-3 pb-44 pt-3 lg:px-6 lg:pb-6">
        {timeUp ? (
          <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600">
            응시 시간이 종료되었습니다. 저장된 답안으로 자동 제출·채점 중입니다.
          </p>
        ) : null}
        {/* 모바일: 문제지·답안지를 큰 버튼으로 즉시 전환(카카오톡 인앱 브라우저 포함) */}
        <div className="mb-3 grid grid-cols-2 gap-2 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("paper")}
            aria-pressed={mobileTab === "paper"}
            className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition ${
              mobileTab === "paper"
                ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <BookOpen className="h-4 w-4" />
            문제지
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("answers")}
            aria-pressed={mobileTab === "answers"}
            className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition ${
              mobileTab === "answers"
                ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            <PencilLine className="h-4 w-4" />
            답안지
            <span
              className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                mobileTab === "answers" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
              }`}
            >
              {answeredCount}/{total}
            </span>
          </button>
        </div>

        {/* 문제지 영역을 넓게 확보하고 답안 패널은 오른쪽에 유지한다.
            '문제지 크게 보기'를 켜면 답안 패널만 접히고 상단 카운트다운은 그대로 보인다. */}
        <div
          className={`grid gap-4 ${
            paperWide
              ? "lg:grid-cols-1"
              : "lg:grid-cols-[minmax(0,2.1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)]"
          }`}
        >
          <section
            className={`${mobileTab === "paper" ? "block" : "hidden"} lg:block h-[70vh] min-h-[420px] lg:h-[calc(100vh-100px)]`}
          >
            <ExamPaperPane
              pdfUrl={paperState.pdf_url}
              webzineUrl={paperState.webzine_url}
              title={exam.title}
              onRefresh={handleRefreshPaper}
              refreshing={refreshingPaper}
              wide={paperWide}
              onToggleWide={() => setPaperWide((v) => !v)}
            />
          </section>

          <aside
            className={`${mobileTab === "answers" ? "block" : "hidden"} ${
              paperWide ? "lg:hidden" : "lg:block"
            } lg:sticky lg:top-20 lg:self-start`}
          >
            <ExamAnswerPanel
              total={total}
              current={current}
              answers={answers}
              onSelect={handleSelect}
              onMove={(delta) =>
                setCurrent((prev) => Math.min(total, Math.max(1, prev + delta)))
              }
              onJump={(number) => {
                setCurrent(number);
                setMobileTab("answers");
              }}
              onSubmit={() => setConfirmOpen(true)}
              submitting={submitting}
              saveState={saveState}
            />
          </aside>
        </div>
      </main>

      {/* 모바일 전용: 문제지를 보면서 바로 답을 고르는 하단 고정 답안 바.
          정식 회원 응시·비회원 체험 모두 같은 ExamRunner를 쓰므로 동일하게 적용된다. */}
      <ExamMobileAnswerBar
        total={total}
        current={current}
        answers={answers}
        selected={answers[current] || 0}
        onSelect={handleMobileSelect}
        onPrev={() => setCurrent((prev) => Math.max(1, prev - 1))}
        onNext={() => setCurrent((prev) => Math.min(total, prev + 1))}
        onRetry={handleRetrySave}
        saveState={saveState}
        onSubmit={() => setConfirmOpen(true)}
        submitting={submitting}
        disabled={timeUp || submitting}
        allAnswered={answeredCount >= total}
      />

      <ExamSubmitDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        total={total}
        answeredCount={answeredCount}
        submitting={submitting}
        onConfirm={handleSubmit}
      />
    </div>
  );
}