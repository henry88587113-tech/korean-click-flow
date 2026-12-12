import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { StarRatingInput } from "@/components/review/StarRating";
import { Loader2 } from "lucide-react";
import { submitExamReview } from "@/services/examCommunityService";
import { EXAM_REVIEW_MAX_LENGTH, reviewErrorMessage, validateExamReview } from "@/lib/examCommunity";

// 시험 후기 작성/수정 — 자격은 서버가 다시 검증하며, 실패 사유를 그대로 안내한다.
export default function ExamReviewForm({ examId, initialReview = null, onSaved, onCancel }) {
  const [rating, setRating] = useState(initialReview?.rating || 0);
  const [content, setContent] = useState(initialReview?.content || "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const invalid = validateExamReview({ rating, content });
    if (invalid) {
      setError(reviewErrorMessage(invalid));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const data = await submitExamReview({ examId, rating, content: content.trim() });
      if (!data?.ok) {
        setError(reviewErrorMessage(data?.error));
        return;
      }
      onSaved?.(data);
    } catch (err) {
      setError(reviewErrorMessage(err?.response?.data?.error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-sm font-semibold text-slate-700">
        {initialReview ? "내 후기 수정" : "이 시험은 어떠셨나요?"}
      </p>
      <p className="mt-0.5 text-xs text-slate-500">
        실제로 제출한 회원만 작성할 수 있습니다. 시험 1개당 후기 1개이며 언제든 수정할 수 있습니다.
      </p>

      <div className="mt-3">
        <StarRatingInput value={rating} onChange={setRating} />
      </div>

      <Textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={4}
        maxLength={EXAM_REVIEW_MAX_LENGTH}
        placeholder="문제 난이도, 문항 구성, 다시 응시하고 싶은 이유 등을 남겨 주세요. (10자 이상)"
        className="mt-3 rounded-xl border-slate-200 bg-white text-sm"
      />
      <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
        <span>연락처·광고 링크가 포함된 후기는 검토 후 공개됩니다.</span>
        <span>
          {content.trim().length}/{EXAM_REVIEW_MAX_LENGTH}
        </span>
      </div>

      {error ? (
        <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" disabled={saving} className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
          {saving ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
          {initialReview ? "후기 수정" : "후기 등록"}
        </Button>
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} className="rounded-xl border-slate-200">
            취소
          </Button>
        ) : null}
      </div>
    </form>
  );
}