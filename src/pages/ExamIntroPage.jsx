import React, { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Image } from "@/components/ui/image";
import { AlertCircle, ArrowRight, Clock, Layers, Loader2, LogIn, Trophy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { getExamById, getExamCovers } from "@/services/examService";
import { trackExamShare } from "@/services/examCommunityService";
import { examStatusMeta, examTypeLabel } from "@/components/exams/examLabels";
import ExamShareButton from "@/components/exams/ExamShareButton";
import ExamReviewSection from "@/components/exams/ExamReviewSection";
import ExamTrialCta from "@/components/exams/ExamTrialCta";
import ExamLevelBadge from "@/components/exams/ExamLevelBadge";
import { examHasDifficulty } from "@/components/exams/examDifficulty";

// 공유 링크로 들어오는 공개 시험 소개 페이지 (/korean-exams/:examId/intro)
// - 로그인 없이 시험 정보·후기·평균 별점을 보고, 응시는 로그인/회원가입 후 원래 시험으로 이어진다.
// - 문제지 원본 주소는 노출하지 않으며, 공개된 일반 시험만 소개·공유할 수 있다.
export default function ExamIntroPage() {
  const { examId } = useParams();
  const [loading, setLoading] = useState(true);
  const [exam, setExam] = useState(null);
  const [cover, setCover] = useState(null);
  const [user, setUser] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const visitTracked = useRef(false);

  const published = exam?.status === "published";
  const shareable = Boolean(exam) && published && exam.is_level_test !== true;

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
          e?.status === 404 || e?.status === 403 ? null : Promise.reject(e)
        );
        if (!alive) return;
        setUser(me || null);
        if (!data) {
          setNotFound(true);
          return;
        }
        setExam(data);
        getExamCovers([data.id])
          .then((covers) => {
            if (alive) setCover(covers.get(data.id) || null);
          })
          .catch(() => {});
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

  // 공유 링크 방문 집계(하루 1회, 서버 중복 제거) — 공개 시험만
  useEffect(() => {
    if (!shareable || visitTracked.current) return;
    visitTracked.current = true;
    trackExamShare({ examId, eventType: "link_visit", channel: "direct" }).catch(() => {});
  }, [shareable, examId]);

  useEffect(() => {
    if (!notFound) return undefined;
    const meta = document.createElement("meta");
    meta.name = "prerender-status-code";
    meta.content = "404";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [notFound]);

  const examPath = `/korean-exams/${examId}`;
  const loginHref = `/login?returnTo=${encodeURIComponent(examPath)}`;
  const status = exam ? examStatusMeta(exam.status) : null;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 md:py-12">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-slate-300" />
          </div>
        ) : notFound ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-base font-semibold text-slate-700">시험을 찾을 수 없습니다.</p>
            <p className="mt-1 text-sm text-slate-500">비공개로 전환되었거나 삭제된 시험일 수 있습니다.</p>
            <Button asChild variant="outline" className="mt-4 rounded-xl border-slate-200">
              <Link to="/korean-exams">시험 목록으로</Link>
            </Button>
          </div>
        ) : (
          <>
            <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="grid gap-0 md:grid-cols-[240px_1fr]">
                <div className="flex justify-center bg-slate-100 p-4">
                  <div className="relative">
                    {cover?.url ? (
                      <Image
                        src={cover.url}
                        alt={`${exam.title} 표지`}
                        fittingType="fit"
                        className="h-56 w-auto max-w-full rounded-xl object-contain shadow-sm"
                      />
                    ) : (
                      <div className="flex h-56 w-40 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-center text-[11px] text-slate-400">
                        표지 준비 중
                      </div>
                    )}
                    {/* 표지 원본을 수정하지 않고 난이도 배지만 겹쳐 표시한다(좌측 하단). */}
                    {examHasDifficulty(exam) ? (
                      <div className="absolute bottom-2 left-2">
                        <ExamLevelBadge exam={exam} variant="cover" />
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="p-5 md:p-6">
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
                    {examHasDifficulty(exam) ? <ExamLevelBadge exam={exam} variant="detail" /> : null}
                  </div>
                  <h1 className="mt-3 text-2xl font-bold text-slate-800 md:text-3xl">{exam.title}</h1>
                  <p className="mt-2 text-sm text-slate-600">
                    {exam.description ||
                      "말문클릭 한국어 시험입니다. 제출하면 서버에서 자동 채점되어 점수와 정답률을 바로 확인할 수 있습니다."}
                  </p>

                  <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <dt className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Layers className="h-3 w-3" /> 문항
                      </dt>
                      <dd className="mt-0.5 text-sm font-bold text-slate-800">{exam.question_count || 0}문항</dd>
                    </div>
                    <div>
                      <dt className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Clock className="h-3 w-3" /> 시간
                      </dt>
                      <dd className="mt-0.5 text-sm font-bold text-slate-800">
                        {exam.duration_minutes ? `${exam.duration_minutes}분` : "제한 없음"}
                      </dd>
                    </div>
                    <div>
                      <dt className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Trophy className="h-3 w-3" /> 총점
                      </dt>
                      <dd className="mt-0.5 text-sm font-bold text-slate-800">{exam.total_score || 0}점</dd>
                    </div>
                  </dl>

                  {shareable ? (
                    <>
                      {user ? (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <Button asChild className="h-12 rounded-xl bg-blue-600 px-6 text-base font-bold text-white hover:bg-blue-700">
                            <Link to={examPath}>
                              무료로 시험 보기
                              <ArrowRight className="ml-1.5 h-4 w-4" />
                            </Link>
                          </Button>
                          <ExamShareButton exam={exam} coverUrl={cover?.url || ""} label="공유" />
                        </div>
                      ) : (
                        <div className="mt-4">
                          {/* 공유 링크로 들어온 비회원의 기본 동선: 소개 → 무료 시험 시작 → 응시 */}
                          <ExamTrialCta examId={examId} exam={exam} />
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1">
                            <Link
                              to={loginHref}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-blue-600"
                            >
                              <LogIn className="h-3.5 w-3.5" />
                              이미 회원이면 로그인하고 정식 응시
                            </Link>
                            <ExamShareButton exam={exam} coverUrl={cover?.url || ""} label="공유" />
                          </div>
                        </div>
                      )}
                      <p className="mt-2 text-xs text-slate-500">
                        무료 연습시험입니다. 결제 없이 응시하고 자동 채점 결과를 확인할 수 있습니다.
                        {user ? "" : " 무료 체험은 정식 성적·학습 기록과 별도로 처리됩니다."}
                      </p>
                    </>
                  ) : (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                      이 시험은 현재 공유·소개 대상이 아닙니다(비공개 또는 레벨테스트 세트).
                    </div>
                  )}
                </div>
              </div>
            </header>

            {shareable ? <ExamReviewSection examId={examId} className="mt-6" /> : null}

            <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
              <Link to="/korean-exams" className="font-semibold text-blue-600 hover:underline">
                다른 한국어 시험 보기 →
              </Link>
              <Link to="/korean-level-test" className="font-semibold text-slate-500 hover:underline">
                내 레벨테스트 확인
              </Link>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}