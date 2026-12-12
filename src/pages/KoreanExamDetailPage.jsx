import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertCircle,
  BookOpen,
  Clock,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  Layers,
  Loader2,
  Play,
  RotateCcw,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { getExamById, getMyActiveAttempt, startExamAttempt } from "@/services/examService";
import { examStatusMeta, examTypeLabel } from "@/components/exams/examLabels";
import ExamRunner from "@/components/exams/ExamRunner";
import ExamReviewSection from "@/components/exams/ExamReviewSection";
import ExamShareButton from "@/components/exams/ExamShareButton";

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 last:border-0">
      <span className="inline-flex items-center gap-2 text-sm text-slate-500">
        <Icon className="h-4 w-4 text-slate-400" />
        {label}
      </span>
      <span className="text-sm font-semibold text-slate-800">{value}</span>
    </div>
  );
}

// 시험 응시 페이지 (/korean-exams/:examId)
// - 처음에는 안내 화면, 응시를 시작하면 같은 경로에서 응시 화면(ExamRunner)으로 전환된다.
// - 응시 기록 생성/답안 저장/채점은 모두 서버 함수가 담당하고, 학습자는 정답에 접근할 수 없다.
export default function KoreanExamDetailPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [user, setUser] = useState(null);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [runner, setRunner] = useState(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState("");
  // 관리자 시험 관리 목록에서 '테스트 응시'로 들어온 경우(?test=1) 안내 화면을 건너뛰고 바로 응시한다.
  const autoTestStartedRef = useRef(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const me = await base44.auth
          .me()
          .catch((e) => (e.status === 401 ? null : Promise.reject(e)))
          .catch(() => null);
        const data = await getExamById(examId).catch((e) =>
          e.status === 404 ? null : Promise.reject(e)
        );
        if (!alive) return;
        setUser(me || null);
        if (!data) {
          setNotFound(true);
          return;
        }
        setExam(data);
        if (me) {
          const attempt = await getMyActiveAttempt(examId, me.id).catch(() => null);
          if (alive) setActiveAttempt(attempt);
        }
      } catch {
        if (alive) setNotFound(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [examId]);

  useEffect(() => {
    if (!notFound) return undefined;
    const meta = document.createElement("meta");
    meta.name = "prerender-status-code";
    meta.content = "404";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [notFound]);

  const handleStart = async (testMode = false) => {
    if (!user) {
      base44.auth.redirectToLogin(window.location.href);
      return;
    }
    setStarting(true);
    setStartError("");
    try {
      const data = await startExamAttempt(examId, testMode);
      // 응시 도중 제한시간이 이미 끝난 기록이면 서버가 채점·마감한 결과 화면으로 보낸다.
      if (data?.expired && data?.attempt?.id) {
        navigate(`/korean-exams/${examId}/result/${data.attempt.id}`);
        return;
      }
      setRunner({
        exam: data.exam,
        attempt: data.attempt,
        questions: data.questions || [],
        initialAnswers: data.answers || [],
        paper: data.paper || { pdf_url: "", webzine_url: "" },
        timeLimit: data.time_limit || null,
      });
    } catch (e) {
      setStartError(e?.response?.data?.error || "시험을 시작하지 못했습니다.");
    } finally {
      setStarting(false);
    }
  };

  // 관리자 '테스트 응시' 진입: 로딩·권한 확인 후 한 번만 테스트 응시를 시작한다.
  useEffect(() => {
    if (loading || !exam || !user || runner || starting) return;
    if (user.role !== "admin") return;
    if (new URLSearchParams(window.location.search).get("test") !== "1") return;
    if (autoTestStartedRef.current) return;
    autoTestStartedRef.current = true;
    handleStart(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, exam, user, runner, starting]);

  if (runner) {
    return (
      <ExamRunner
        exam={runner.exam}
        attempt={runner.attempt}
        questions={runner.questions}
        initialAnswers={runner.initialAnswers}
        paper={runner.paper}
        timeLimit={runner.timeLimit}
        onSubmitted={(data) =>
          navigate(`/korean-exams/${examId}/result/${data.result.attempt.id}`)
        }
        onExit={() => {
          setRunner(null);
          base44.auth.isAuthenticated().then((ok) => {
            if (ok && user?.id) getMyActiveAttempt(examId, user.id).then(setActiveAttempt);
          });
        }}
      />
    );
  }

  const status = exam ? examStatusMeta(exam.status) : null;
  const canStartNew = exam?.status === "published";
  const hasActive = Boolean(activeAttempt);
  // 관리자 테스트 응시 모드: 비공개 시험이라도 관리자만 연습 응시할 수 있다.
  const isAdmin = user?.role === "admin";
  const canAdminTest = Boolean(exam) && isAdmin && !canStartNew;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <nav className="mb-4 text-xs text-slate-500">
          <Link to="/korean-exams" className="hover:text-blue-600">
            한국어 시험보기
          </Link>
          <span className="mx-1.5">/</span>
          <span className="text-slate-700">{exam?.title || "시험 안내"}</span>
        </nav>

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl border border-slate-100 bg-white" />
        ) : notFound ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-base font-semibold text-slate-700">시험을 찾을 수 없습니다.</p>
            <Button asChild variant="outline" className="mt-4 rounded-xl border-slate-200">
              <Link to="/korean-exams">시험 목록으로</Link>
            </Button>
          </div>
        ) : (
          <>
            <header className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-600">
                  {examTypeLabel(exam.exam_type)}
                </Badge>
                {status ? (
                  <Badge variant="outline" className={status.className}>
                    {status.label}
                  </Badge>
                ) : null}
                {exam.round_label ? (
                  <span className="text-xs font-medium text-slate-500">{exam.round_label}</span>
                ) : null}
                <span className="text-xs text-slate-400">v{exam.current_version || 1}</span>
              </div>
              <h1 className="mt-3 text-2xl font-bold text-slate-800 md:text-3xl">{exam.title}</h1>
              {exam.description ? (
                <p className="mt-2 text-sm text-slate-600">{exam.description}</p>
              ) : null}
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="rounded-xl bg-slate-50 px-4 py-2">
                  <InfoRow icon={Layers} label="문항 수" value={`${exam.question_count || 0}문항`} />
                  <InfoRow icon={BookOpen} label="총점" value={`${exam.total_score || 0}점`} />
                  <InfoRow
                    icon={Clock}
                    label="응시 시간"
                    value={
                      exam.duration_minutes ? `${exam.duration_minutes}분 (제한시간)` : "제한 없음"
                    }
                  />
                </div>
                <div className="rounded-xl bg-slate-50 px-4 py-2">
                  <InfoRow
                    icon={FileText}
                    label="문제지"
                    value={
                      exam.pdf_file_uri ? "PDF 등록됨" : exam.webzine_url ? "웹진 등록됨" : "미등록"
                    }
                  />
                  <InfoRow
                    icon={RotateCcw}
                    label="재응시"
                    value={exam.allow_retake === false ? "불가" : "가능"}
                  />
                  <InfoRow
                    icon={exam.reveal_answers ? Eye : EyeOff}
                    label="정답·해설 공개"
                    value={exam.reveal_answers ? "제출 후 공개" : "비공개"}
                  />
                </div>
              </div>
            </header>

            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-800">응시 안내</h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-600">
                <li>문제지는 왼쪽(모바일은 ‘문제지’ 탭)에서 보고, 오른쪽 답안지에서 ①②③④를 선택합니다.</li>
                <li>선택한 답안은 서버에 자동 저장되어 새로고침해도 그대로 복구됩니다.</li>
                <li>제출하면 서버에서 자동 채점되며, 제출 후에는 답안을 수정할 수 없습니다.</li>
                <li>미응답 문항은 0점으로 처리됩니다.</li>
                {exam.duration_minutes ? (
                  <li className="font-semibold text-slate-700">
                    제한 시간은 {exam.duration_minutes}분이며, 응시 화면 상단에 남은 시간이
                    표시됩니다. 남은 시간이 5분 이하이면 빨간색으로 경고하고, 시간이 종료되면 저장된
                    답안으로 자동 제출·채점됩니다. (미응답 문항은 0점)
                  </li>
                ) : (
                  <li className="font-semibold text-slate-700">
                    이 시험은 응시 시간 제한이 없습니다. 시간에 쫓기지 않고 풀 수 있습니다.
                  </li>
                )}
              </ul>

              {startError ? (
                <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                  {startError}
                </p>
              ) : null}

              {!canStartNew && !hasActive && !canAdminTest ? (
                <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  현재 응시할 수 없는 시험입니다. (공개 상태: {status?.label || "-"})
                </p>
              ) : null}

              {canAdminTest ? (
                <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                  비공개 시험입니다. 관리자만 학습자와 같은 화면으로 연습 응시할 수 있으며, 이 기록은
                  운영 지표(응시 건수·평균 점수)에서 제외됩니다.
                </p>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                {hasActive ? (
                  <>
                    <Button
                      onClick={() => handleStart(false)}
                      disabled={starting}
                      className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
                    >
                      {starting ? (
                        <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="mr-1.5 h-4 w-4" />
                      )}
                      이어서 응시하기
                    </Button>
                    <span className="text-xs text-slate-500">
                      저장된 답안이 그대로 복구됩니다.
                    </span>
                  </>
                ) : canStartNew ? (
                  <Button
                    onClick={() => handleStart(false)}
                    disabled={starting}
                    className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
                  >
                    {starting ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="mr-1.5 h-4 w-4" />
                    )}
                    {user ? "시험 시작" : "로그인하고 응시하기"}
                  </Button>
                ) : canAdminTest ? (
                  <Button
                    onClick={() => handleStart(true)}
                    disabled={starting}
                    className="rounded-xl bg-amber-500 text-white hover:bg-amber-600"
                  >
                    {starting ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <FlaskConical className="mr-1.5 h-4 w-4" />
                    )}
                    관리자 테스트 응시
                  </Button>
                ) : null}

                {exam.status === "published" && exam.is_level_test !== true ? (
                  <ExamShareButton exam={exam} label="공유" />
                ) : null}

                {user ? (
                  <Link
                    to="/my-learning?tab=exams"
                    className="text-sm font-semibold text-blue-600 hover:underline"
                  >
                    나의 시험 기록 보기
                  </Link>
                ) : (
                  <Link to="/login" className="text-sm font-semibold text-blue-600 hover:underline">
                    로그인
                  </Link>
                )}
              </div>

              {!user ? (
                <p className="mt-3 text-xs text-slate-400">시험 응시는 로그인한 회원만 가능합니다.</p>
              ) : null}
            </section>

            {exam.status === "published" && exam.is_level_test !== true ? (
              <ExamReviewSection examId={examId} className="mt-6" />
            ) : null}
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}