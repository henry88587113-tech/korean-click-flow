import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { ArrowRight, Loader2, ShieldCheck, UserPlus } from "lucide-react";
import { base44 } from "@/api/base44Client";
import {
  getExamTrialPaper,
  rememberTrialSignup,
  startExamTrial,
  submitExamTrial,
} from "@/services/examTrialService";
import {
  clearGuestAnswers,
  readGuestAnswers,
  trialErrorMessage,
  trialResultComment,
  writeGuestAnswers,
} from "@/lib/examTrial";
import ExamRunner from "@/components/exams/ExamRunner";
import ExamResultView from "@/components/exams/ExamResultView";
import ExamTrialSetRunner from "@/components/exams/ExamTrialSetRunner";

// 비회원 무료 체험(/korean-exams/:examId/trial)
// - 공유 링크로 들어온 방문자가 회원가입 없이 '그 시험의 실제 문제지(웹진/PDF)'를
//   정식 답안 패널로 1회 응시한다(PC: 문제지+답안, 모바일: 문제지·답안 탭 — 기존 ExamRunner 재사용).
// - 문항·채점은 서버가 해당 응시 버전의 정답 CSV(ExamQuestion)로만 계산하며 정답 번호는 내려오지 않는다.
// - 정식 ExamAttempt·회원 학습 기록·관리자 통계에는 포함되지 않는다(체험 세션에만 기록).
export default function ExamTrialPage() {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [blocked, setBlocked] = useState(null);
  const [result, setResult] = useState(null);
  const [initialAnswers, setInitialAnswers] = useState([]);
  const [signedIn, setSignedIn] = useState(false);
  const [setSubmitting, setSetSubmitting] = useState(false);
  const [setError, setSetError] = useState("");
  const answersRef = useRef({});

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setBlocked(null);
      const me = await base44.auth.me().catch(() => null);
      if (alive) setSignedIn(Boolean(me));

      const res = await startExamTrial(examId);
      if (!alive) return;
      if (!res?.ok) {
        setBlocked({ code: res?.code, message: trialErrorMessage(res?.code, res?.error) });
        setLoading(false);
        return;
      }
      setData(res);
      if (res.completed && res.result) {
        setResult(res.result);
      } else {
        // 새로고침해도 풀던 답안이 남도록 브라우저에 임시 보관한다(제출 시 삭제).
        const saved = readGuestAnswers(res.session_id);
        const map = {};
        for (const a of saved) map[a.question_number] = a.selected_choice;
        answersRef.current = map;
        setInitialAnswers(saved);
      }
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [examId]);

  const total = Number(data?.question_count) || 0;

  // 기존 응시 화면(ExamRunner)에 비회원 동작만 주입한다 — 레이아웃·카운트다운·제출 확인은 그대로 재사용.
  const actions = useMemo(() => {
    if (!data?.session_id) return undefined;
    const sessionId = data.session_id;
    return {
      saveAnswer: async (_attemptId, questionNumber, choice) => {
        answersRef.current = { ...answersRef.current, [questionNumber]: choice };
        writeGuestAnswers(sessionId, answersRef.current);
      },
      submit: async (id) => {
        const selections = Array.from(
          { length: total },
          (_, i) => Number(answersRef.current[i + 1]) || 0
        );
        const res = await submitExamTrial({ sessionId: id, selections });
        if (!res?.ok) {
          const error = new Error(res?.error || "채점하지 못했습니다.");
          error.code = res?.code;
          throw error;
        }
        return res;
      },
      refreshPaper: () => getExamTrialPaper(sessionId),
    };
  }, [data?.session_id, total]);

  const examPath = `/korean-exams/${examId}`;
  const introPath = `${examPath}/intro`;
  const registerHref = `/register?returnTo=${encodeURIComponent(examPath)}`;
  // '다른 시험 풀어보기'는 가입/로그인을 거쳐 일반 한국어 시험 목록으로 이동한다.
  const listRegisterHref = "/register?returnTo=%2Fkorean-exams";
  const listLoginHref = "/login?returnTo=%2Fkorean-exams";

  // 체험 세트(5문항) 모드: 문제·보기를 화면에서 직접 고르고 제출하면 서버 함수가 채점한다.
  const handleTrialSetSubmit = async (selections) => {
    if (!data?.session_id || setSubmitting) return;
    setSetSubmitting(true);
    setSetError("");
    try {
      const res = await submitExamTrial({ sessionId: data.session_id, selections });
      if (!res?.ok || !res?.result) {
        setSetError(res?.error || "채점하지 못했습니다. 잠시 후 다시 시도해 주세요.");
        return;
      }
      setResult(res.result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setSetError(e?.message || "채점하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSetSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
      </div>
    );
  }

  if (blocked) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <SiteHeader />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-base font-semibold text-slate-700">{blocked.message}</p>
            <p className="mt-1 text-sm text-slate-500">
              무료 체험은 공개된 일반 시험 중 관리자가 체험을 허용한 시험에만 제공되며, 정식 응시는
              회원가입 후 이용할 수 있습니다.
            </p>
            <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
              <Button asChild variant="outline" className="rounded-xl border-slate-200">
                <Link to={introPath}>시험 소개로 돌아가기</Link>
              </Button>
              <Button asChild variant="outline" className="rounded-xl border-slate-200">
                <Link to="/korean-exams">다른 시험 보기</Link>
              </Button>
              <Button asChild className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
                <Link to={registerHref}>회원가입하고 정식 응시</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (result) {
    const percent = Math.round(Number(result?.summary?.score_percent) || 0);
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <SiteHeader />
        <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 md:py-10">
          <nav className="mb-4 text-xs text-slate-500">
            <Link to="/korean-exams" className="hover:text-blue-600">
              한국어 시험보기
            </Link>
            <span className="mx-1.5">/</span>
            <Link to={introPath} className="hover:text-blue-600">
              시험 소개
            </Link>
            <span className="mx-1.5">/</span>
            <span className="text-slate-700">무료 체험 결과</span>
          </nav>

          <p className="mb-4 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs text-blue-900/80">
            무료 체험 결과입니다. 정식 시험 성적·나의 학습 기록·관리자 통계에는 포함되지 않으며, 같은
            시험의 무료 체험은 1회만 가능합니다.
          </p>

          <ExamResultView
            result={result}
            mode="guest"
            guestActions={
              <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4">
                <p className="text-sm font-semibold text-slate-700">
                  {trialResultComment(percent)}
                </p>

                {/* 비회원 기본 동선의 마지막 단계: 다른 시험 풀어보기 → 가입/로그인 → 시험 목록 */}
                <Button
                  asChild
                  className="mt-3 h-14 w-full rounded-xl bg-blue-600 text-base font-bold text-white hover:bg-blue-700"
                  onClick={() => rememberTrialSignup(examId)}
                >
                  <Link to={signedIn ? "/korean-exams" : listRegisterHref}>
                    다른 시험 풀어보기
                    <ArrowRight className="ml-1.5 h-5 w-5" />
                  </Link>
                </Button>
                <p className="mt-2 text-center text-[11px] text-slate-500">
                  {signedIn
                    ? "내 레벨에 맞는 한국어 시험을 골라 응시해 보세요."
                    : "회원가입을 마치면 한국어 시험 목록으로 이동합니다."}
                </p>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <Button
                    asChild
                    variant="outline"
                    className="h-11 flex-1 rounded-xl border-slate-200 bg-white"
                    onClick={() => rememberTrialSignup(examId)}
                  >
                    <Link to={signedIn ? examPath : registerHref}>
                      {signedIn ? "이 시험 정식으로 응시하기" : "이 시험으로 가입하고 응시하기"}
                    </Link>
                  </Button>
                  {signedIn ? null : (
                    <Button
                      asChild
                      variant="outline"
                      className="h-11 flex-1 rounded-xl border-slate-200 bg-white"
                      onClick={() => rememberTrialSignup(examId)}
                    >
                      <Link to={listLoginHref}>
                        <UserPlus className="mr-1.5 h-4 w-4" />
                        로그인
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            }
          />
        </main>
        <SiteFooter />
      </div>
    );
  }

  if (data?.trial_mode === "set") {
    return (
      <>
        <ExamTrialSetRunner
          title={data?.exam?.title || "무료 체험"}
          introText={data?.intro_text || ""}
          questions={data?.questions || []}
          submitting={setSubmitting}
          onSubmit={handleTrialSetSubmit}
          onExit={() => navigate(introPath)}
        />
        {setError ? (
          <div className="fixed inset-x-0 bottom-24 z-40 mx-auto max-w-md rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 shadow">
            {setError}
          </div>
        ) : null}
      </>
    );
  }

  return (
    <ExamRunner
      exam={data?.exam}
      attempt={{
        id: data?.session_id,
        exam_version: data?.exam_version || 1,
        is_test_attempt: false,
      }}
      questions={Array.from({ length: total }, (_, i) => ({ question_number: i + 1 }))}
      initialAnswers={initialAnswers}
      paper={data?.paper}
      timeLimit={data?.time_limit}
      actions={actions}
      badge={`무료 체험 · ${total}문항 · 1회 응시`}
      onSubmitted={(res) => {
        clearGuestAnswers(data?.session_id);
        setResult(res?.result || null);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
      onExit={() => navigate(introPath)}
    />
  );
}