import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, RefreshCw, Star, Flag, Share2, Eye } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { StarRatingDisplay } from "@/components/review/StarRating";
import { manageExamReview } from "@/services/examCommunityService";
import { EXAM_REVIEW_STATUS_LABELS, formatRating, formatReviewDate } from "@/lib/examCommunity";
import ExamTrialSection from "@/components/admin/ExamTrialSection";

// 관리자: 시험별 후기·평균 별점·공유 클릭·공유 링크 방문 통계 + 후기 검토(공개/숨김/반려).
const STATUS_STYLES = {
  pending: "border-amber-200 bg-amber-50 text-amber-700",
  published: "border-emerald-200 bg-emerald-50 text-emerald-600",
  hidden: "border-slate-200 bg-slate-100 text-slate-600",
  rejected: "border-red-200 bg-red-50 text-red-600",
};

export default function ExamCommunitySection() {
  const [stats, setStats] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [reportedOnly, setReportedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [statRes, listRes] = await Promise.all([
        manageExamReview({ action: "stats" }),
        manageExamReview({ action: "list", reported_only: reportedOnly }),
      ]);
      setStats(statRes?.ok ? statRes : null);
      setReviews(listRes?.ok ? listRes.reviews || [] : []);
      if (!statRes?.ok || !listRes?.ok) setError("데이터를 불러오지 못했습니다.");
    } catch {
      setError("데이터를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportedOnly]);

  const changeStatus = async (review, status) => {
    setBusyId(review.id);
    try {
      const data = await manageExamReview({ action: "set_status", review_id: review.id, status });
      if (!data?.ok) throw new Error();
      toast({ title: `후기를 '${EXAM_REVIEW_STATUS_LABELS[status]}' 처리했습니다.` });
      await load();
    } catch {
      toast({ title: "처리에 실패했습니다.", variant: "destructive" });
    } finally {
      setBusyId("");
    }
  };

  const overall = stats?.overall || { count: 0, average_rating: 0 };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          시험별 후기·평균 별점과 공유 유입을 확인하고, 신고된 후기를 검토합니다.
        </p>
        <Button variant="outline" onClick={load} disabled={loading} className="rounded-xl border-slate-200">
          {loading ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1.5 h-4 w-4" />}
          새로고침
        </Button>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: "공개 후기", value: `${overall.count}개` },
          { label: "평균 별점", value: `${formatRating(overall.average_rating)}점`, icon: Star },
          { label: "공유 클릭", value: `${stats?.total_share_clicks ?? 0}회`, icon: Share2 },
          { label: "공유 링크 방문", value: `${stats?.total_link_visits ?? 0}회`, icon: Eye },
          { label: "신고 대기", value: `${stats?.pending_reports ?? 0}건`, icon: Flag },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
              {card.icon ? <card.icon className="h-3 w-3" /> : null}
              {card.label}
            </p>
            <p className="mt-1 text-lg font-bold text-slate-800">{card.value}</p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">시험별 후기·공유 현황</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2 text-left font-semibold">시험</th>
                <th className="px-3 py-2 text-right font-semibold">공개 후기</th>
                <th className="px-3 py-2 text-right font-semibold">평균 별점</th>
                <th className="px-3 py-2 text-right font-semibold">공유 클릭</th>
                <th className="px-3 py-2 text-right font-semibold">링크 방문</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(stats?.stats || []).map((row) => (
                <tr key={row.exam_id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5">
                    <p className="font-semibold text-slate-800">{row.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {row.round_label || "회차 미지정"} · {row.status === "published" ? "공개" : row.status}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-700">
                    {row.reviews_published}
                    <span className="ml-1 text-[11px] font-normal text-slate-400">/ 전체 {row.reviews_total}</span>
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-slate-700">
                    {row.reviews_published ? `${formatRating(row.average_rating)}점` : "-"}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{row.share_clicks}</td>
                  <td className="px-3 py-2.5 text-right text-slate-600">{row.link_visits}</td>
                </tr>
              ))}
              {!loading && !(stats?.stats || []).length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-xs text-slate-500">
                    등록된 일반 시험이 없습니다.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-800">후기 검토</h3>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={reportedOnly}
              onChange={(e) => setReportedOnly(e.target.checked)}
              className="h-4 w-4 accent-blue-600"
            />
            신고된 후기만 보기
          </label>
        </div>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
          </div>
        ) : reviews.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-slate-500">표시할 후기가 없습니다.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {reviews.map((review) => (
              <li key={review.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StarRatingDisplay rating={review.rating} size="sm" />
                  <span className="text-xs font-semibold text-slate-700">{review.exam_title}</span>
                  <Badge variant="outline" className={STATUS_STYLES[review.status] || STATUS_STYLES.hidden}>
                    {EXAM_REVIEW_STATUS_LABELS[review.status] || review.status}
                  </Badge>
                  {review.report_count > 0 ? (
                    <Badge variant="outline" className="border-red-200 bg-red-50 text-red-600">
                      신고 {review.report_count}
                    </Badge>
                  ) : null}
                  <span className="ml-auto text-[11px] text-slate-400">{formatReviewDate(review.created_date)}</span>
                </div>
                <p className="mt-2 whitespace-pre-line break-keep text-sm text-slate-700">{review.content}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {review.status !== "published" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === review.id}
                      onClick={() => changeStatus(review, "published")}
                      className="rounded-lg border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                    >
                      공개
                    </Button>
                  ) : null}
                  {review.status !== "hidden" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === review.id}
                      onClick={() => changeStatus(review, "hidden")}
                      className="rounded-lg border-slate-200 text-slate-600"
                    >
                      숨김
                    </Button>
                  ) : null}
                  {review.status !== "rejected" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === review.id}
                      onClick={() => changeStatus(review, "rejected")}
                      className="rounded-lg border-red-200 text-red-600 hover:bg-red-50"
                    >
                      반려
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ExamTrialSection />
    </div>
  );
}