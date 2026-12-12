import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { base44 } from "@/api/base44Client";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { getExamAttemptResult } from "@/services/examService";
import ExamResultView from "@/components/exams/ExamResultView";

// 시험 결과 화면 (/korean-exams/:examId/result/:attemptId)
// - 서버가 응시자 본인(또는 관리자)인지 확인한 뒤 결과를 내려준다.
// - 응시중 기록으로 접근하면 시험 화면으로 되돌린다.
export default function KoreanExamResultPage() {
  const { examId, attemptId } = useParams();
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      setForbidden(false);
      try {
        const me = await base44.auth
          .me()
          .catch((e) => (e.status === 401 ? null : Promise.reject(e)))
          .catch(() => null);
        if (!me) {
          base44.auth.redirectToLogin(window.location.href);
          return;
        }
        const data = await getExamAttemptResult(attemptId);
        if (!alive) return;
        if (data?.result) setResult(data.result);
        else if (data?.in_progress) {
          window.location.replace(`/korean-exams/${examId}`);
          return;
        } else setError("결과를 불러오지 못했습니다.");
      } catch (e) {
        if (!alive) return;
        const status = e?.response?.status;
        if (status === 403) setForbidden(true);
        else setError(e?.response?.data?.error || "결과를 불러오지 못했습니다.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [attemptId, examId]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 md:py-10">
        <nav className="mb-4 text-xs text-slate-500">
          <Link to="/korean-exams" className="hover:text-blue-600">
            한국어 시험보기
          </Link>
          <span className="mx-1.5">/</span>
          <Link to={`/korean-exams/${examId}`} className="hover:text-blue-600">
            시험
          </Link>
          <span className="mx-1.5">/</span>
          <span className="text-slate-700">결과</span>
        </nav>

        {loading ? (
          <div className="h-72 animate-pulse rounded-2xl border border-slate-100 bg-white" />
        ) : forbidden ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-base font-semibold text-slate-700">
              본인의 응시 결과만 확인할 수 있습니다.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              다른 회원의 시험 성적은 조회할 수 없습니다.
            </p>
            <Button asChild variant="outline" className="mt-4 rounded-xl border-slate-200">
              <Link to="/my-learning?tab=exams">나의 시험 기록</Link>
            </Button>
          </div>
        ) : error || !result ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <AlertCircle className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-base font-semibold text-slate-700">결과를 불러오지 못했습니다.</p>
            <p className="mt-1 text-sm text-slate-500">{error}</p>
            <Button asChild variant="outline" className="mt-4 rounded-xl border-slate-200">
              <Link to="/korean-exams">시험 목록으로</Link>
            </Button>
          </div>
        ) : (
          <ExamResultView result={result} />
        )}
      </main>
      <SiteFooter />
    </div>
  );
}