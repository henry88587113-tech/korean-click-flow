import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Loader2, MessageSquare, PencilLine } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ExamRatingSummary from "@/components/exams/ExamRatingSummary";
import ExamReviewForm from "@/components/exams/ExamReviewForm";
import ExamReviewList from "@/components/exams/ExamReviewList";
import { getExamReviewData } from "@/services/examCommunityService";
import { EXAM_REVIEW_STATUS_LABELS } from "@/lib/examCommunity";

// 시험 상세·결과·소개 화면 공통 후기 영역.
// 작성 자격(정상 제출 여부)은 서버가 판정해 can_write 로 내려주며, 화면은 그 값만 따른다.
export default function ExamReviewSection({ examId, className = "" }) {
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const me = await base44.auth
          .me()
          .catch((e) => (e.status === 401 ? null : Promise.reject(e)))
          .catch(() => null);
        const result = await getExamReviewData(examId);
        if (!alive) return;
        setUser(me || null);
        if (result?.ok) setData(result);
        else setError("후기를 불러오지 못했습니다.");
      } catch {
        if (alive) setError("후기를 불러오지 못했습니다.");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [examId, reloadKey]);

  const myReview = data?.my_review || null;
  const canWrite = Boolean(data?.can_write);
  const showForm = canWrite && (editing || !myReview);
  const loginHref = `/login?returnTo=${encodeURIComponent(
    typeof window !== "undefined" ? window.location.pathname : "/korean-exams"
  )}`;

  return (
    <section className={"rounded-2xl border border-slate-200 bg-white p-5 " + className}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-1.5 text-base font-bold text-slate-800">
          <MessageSquare className="h-4 w-4 text-blue-500" />
          후기 · 별점
        </h2>
        <ExamRatingSummary summary={data?.summary} size="md" />
      </div>

      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
        </div>
      ) : error ? (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-4 text-center">
          <p className="text-xs text-slate-500">{error}</p>
          <Button variant="outline" size="sm" onClick={() => setReloadKey((n) => n + 1)} className="mt-2 rounded-xl border-slate-200">
            다시 시도
          </Button>
        </div>
      ) : (
        <>
          {showForm ? (
            <div className="mt-4">
              <ExamReviewForm
                examId={examId}
                initialReview={myReview}
                onCancel={myReview ? () => setEditing(false) : undefined}
                onSaved={() => {
                  setEditing(false);
                  setReloadKey((n) => n + 1);
                }}
              />
            </div>
          ) : null}

          {myReview && !editing ? (
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-blue-700">
                  내 후기 · {EXAM_REVIEW_STATUS_LABELS[myReview.status] || myReview.status}
                </p>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                >
                  <PencilLine className="h-3.5 w-3.5" />
                  수정
                </button>
              </div>
              <p className="mt-1 whitespace-pre-line break-keep text-sm text-slate-700">{myReview.content}</p>
              {myReview.status !== "published" ? (
                <p className="mt-2 text-[11px] text-blue-600">
                  {myReview.status === "pending"
                    ? "연락처·광고 링크가 포함되어 검토 후 공개됩니다."
                    : "관리자 검토로 공개가 제한된 후기입니다. 내용을 수정해 다시 등록할 수 있습니다."}
                </p>
              ) : null}
            </div>
          ) : null}

          {!canWrite && !loading ? (
            <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
              {!user ? (
                <>
                  <Link to={loginHref} className="font-semibold text-blue-600 hover:underline">
                    로그인
                  </Link>
                  {" 후 시험을 제출하면 후기와 별점을 남길 수 있습니다."}
                </>
              ) : (
                "이 시험을 제출한 회원만 후기를 작성할 수 있습니다. 시험을 먼저 응시해 주세요."
              )}
            </p>
          ) : null}

          <div className="mt-4">
            <ExamReviewList
              reviews={data?.reviews || []}
              myReviewId={myReview?.id || null}
              onReported={() => setReloadKey((n) => n + 1)}
            />
          </div>
        </>
      )}
    </section>
  );
}