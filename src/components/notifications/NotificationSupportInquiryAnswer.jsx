import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getMyInquiry, markInquiryAnswerRead } from "@/services/faqChatbotService";
import { INQUIRY_CATEGORY_LABELS, getLanguageLabel } from "@/lib/faqLanguages";
import { broadcastNotificationsChanged } from "@/lib/notificationEvents";
import { formatDateTime } from "@/lib/notificationUtils";

function shortId(id) {
  if (!id) return "";
  return id.length > 8 ? id.slice(-8) : id;
}

/**
 * 알림 상세 모달 내 '문의 답변' 영역.
 * - source_id(inquiry_id)로 본인 문의를 서버에서 다시 조회(owner 검증).
 * - 답변은 Notification에 복제하지 않고 SupportInquiry 최신 원문을 단일 원천으로 표시.
 * - 조회 후 answer_read_at 갱신 + 연결 알림 읽음 처리 + 배지 갱신 이벤트.
 * - 로딩/오류 시에도 모달 전체가 깨지지 않도록 독립 영역으로 처리.
 */
export default function NotificationSupportInquiryAnswer({ inquiryId, onClose }) {
  const [inquiry, setInquiry] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    if (!inquiryId) {
      setError(true);
      setLoading(false);
      return () => { cancelled = true; };
    }
    setLoading(true);
    setError(false);
    getMyInquiry(inquiryId)
      .then((res) => {
        if (cancelled) return;
        if (!res?.ok || !res.inquiry) {
          setError(true);
          return;
        }
        setInquiry(res.inquiry);
        if (res.inquiry.admin_answer && !res.inquiry.answer_read_at) {
          markInquiryAnswerRead(inquiryId)
            .then(() => broadcastNotificationsChanged())
            .catch(() => {});
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inquiryId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  if (error || !inquiry) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4">
        <p className="flex items-center gap-2 text-sm font-medium text-red-600">
          <AlertCircle className="h-4 w-4 shrink-0" />
          문의 답변을 불러오지 못했습니다. 나의 문의에서 다시 확인해 주세요.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-9"
          >
            닫기
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              onClose?.();
              navigate("/support?tab=mine");
            }}
            className="h-9"
          >
            나의 문의로 이동
          </Button>
        </div>
      </div>
    );
  }

  const hasTranslated = !!inquiry.admin_answer_translated;
  const langLabel = inquiry.language_code ? getLanguageLabel(inquiry.language_code) : "";

  return (
    <div className="space-y-3">
      {/* 문의 정보 */}
      <div className="rounded-xl bg-slate-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-slate-500">문의번호 {shortId(inquiry.id)}</span>
          {inquiry.category && (
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
              {INQUIRY_CATEGORY_LABELS[inquiry.category] || inquiry.category}
            </span>
          )}
          {inquiry.language_code && (
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-600">
              {langLabel}
            </span>
          )}
        </div>
        <p className="mt-1.5 break-words font-bold text-slate-800">{inquiry.subject || ""}</p>
        {inquiry.message && (
          <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs text-slate-500">
            {inquiry.message}
          </p>
        )}
      </div>

      {/* 관리자 답변 */}
      {inquiry.admin_answer ? (
        <div className="rounded-xl bg-emerald-50 p-3">
          <p className="mb-1 font-bold text-emerald-700">관리자 답변</p>
          <p className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
            {inquiry.admin_answer}
          </p>
          <div className="mt-2 space-y-0.5 text-xs text-slate-400">
            {inquiry.answered_at && (
              <p>답변일 {formatDateTime(inquiry.answered_at)}</p>
            )}
            {inquiry.updated_date &&
              inquiry.answered_at &&
              inquiry.updated_date !== inquiry.answered_at && (
                <p>마지막 수정일 {formatDateTime(inquiry.updated_date)}</p>
              )}
          </div>
          {hasTranslated && (
            <div className="mt-3 border-t border-emerald-200 pt-2">
              <p className="mb-1 text-xs font-medium text-emerald-700">
                {langLabel ? `${langLabel} 답변` : "선택한 언어 답변"}
              </p>
              <p className="max-h-[40vh] overflow-y-auto whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                {inquiry.admin_answer_translated}
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-amber-50 p-3 text-center text-sm text-amber-700">
          관리자가 문의를 확인하고 있습니다.
        </div>
      )}
    </div>
  );
}