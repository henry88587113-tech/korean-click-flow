import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/use-toast";
import { StarRatingDisplay } from "@/components/review/StarRating";
import { Flag, Loader2 } from "lucide-react";
import { reportExamReview } from "@/services/examCommunityService";
import { REPORT_REASON_OPTIONS, formatReviewDate, reviewErrorMessage } from "@/lib/examCommunity";

// 공개 후기 목록 + 신고. 다른 회원의 점수·개인정보는 표시하지 않는다(별점·내용·작성일만).
export default function ExamReviewList({ reviews = [], myReviewId = null, onReported }) {
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState("spam");
  const [detail, setDetail] = useState("");
  const [sending, setSending] = useState(false);

  const submitReport = async () => {
    if (!target) return;
    setSending(true);
    try {
      const data = await reportExamReview({ reviewId: target.id, reasonType: reason, description: detail });
      if (!data?.ok) {
        toast({ title: reviewErrorMessage(data?.error), variant: "destructive" });
        return;
      }
      toast({ title: "신고가 접수되었습니다.", description: "관리자 검토 후 처리됩니다." });
      setTarget(null);
      setDetail("");
      onReported?.();
    } catch (err) {
      toast({ title: reviewErrorMessage(err?.response?.data?.error), variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  if (!reviews.length) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
        아직 공개된 후기가 없습니다. 첫 후기를 남겨 보세요.
      </p>
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {reviews.map((review) => (
          <li key={review.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <StarRatingDisplay rating={review.rating} size="sm" />
              <span className="text-xs font-semibold text-slate-700">{review.rating}.0</span>
              <span className="text-xs text-slate-400">{review.author_label || "수강생"}</span>
              <span className="text-xs text-slate-300">·</span>
              <span className="text-xs text-slate-400">{formatReviewDate(review.created_date)}</span>
              {myReviewId !== review.id ? (
                <button
                  type="button"
                  onClick={() => {
                    setTarget(review);
                    setReason("spam");
                  }}
                  className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-red-500"
                >
                  <Flag className="h-3 w-3" />
                  신고
                </button>
              ) : (
                <span className="ml-auto text-[11px] font-semibold text-blue-500">내 후기</span>
              )}
            </div>
            <p className="mt-2 whitespace-pre-line break-keep text-sm leading-relaxed text-slate-700">
              {review.content}
            </p>
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(target)} onOpenChange={(v) => !v && setTarget(null)}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-800">후기 신고</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              신고 내용은 관리자만 확인합니다. 허위 신고는 제한될 수 있습니다.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {REPORT_REASON_OPTIONS.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 has-[:checked]:border-blue-300 has-[:checked]:bg-blue-50"
              >
                <input
                  type="radio"
                  name="exam-review-reason"
                  value={option.value}
                  checked={reason === option.value}
                  onChange={() => setReason(option.value)}
                  className="h-4 w-4 accent-blue-600"
                />
                {option.label}
              </label>
            ))}
          </div>

          <Textarea
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="신고 사유를 구체적으로 적어 주세요. (선택)"
            className="rounded-xl border-slate-200 text-sm"
          />

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setTarget(null)} className="rounded-xl border-slate-200">
              취소
            </Button>
            <Button onClick={submitReport} disabled={sending} className="rounded-xl bg-red-500 text-white hover:bg-red-600">
              {sending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Flag className="mr-1.5 h-4 w-4" />}
              신고하기
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}