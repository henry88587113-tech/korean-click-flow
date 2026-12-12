import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ExternalLink, AlertCircle, RotateCcw } from "lucide-react";
import { getNotificationTypeLabel, formatDateTime } from "@/lib/notificationUtils";
import { NotificationImage, NotificationYouTube } from "@/components/notifications/NotificationMedia";
import NotificationSupportInquiryAnswer from "@/components/notifications/NotificationSupportInquiryAnswer";
import NotificationBugReportAnswer from "@/components/notifications/NotificationBugReportAnswer";

/**
 * 알림 상세 모달(드롭다운과 /notifications 페이지 공통 사용).
 * - linkUrl 유무와 무관하게 항상 전체 내용 표시.
 * - 읽음 처리 실패 시 상세는 유지하고 재시도 안내.
 * - linkUrl이 있을 때만 "연결 페이지 보기" 버튼 노출.
 * - 닫기: 닫기 버튼 / ESC / 오버레이 클릭(radix Dialog 기본).
 */
export default function NotificationDetailModal({
  notification,
  open,
  onOpenChange,
  isMarkingRead,
  markReadError,
  onRetry,
  onNavigate,
}) {
  if (!notification) return null;

  const typeLabel = getNotificationTypeLabel(notification.type);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="break-words pr-8 text-base font-bold text-slate-900">
            {notification.title}
          </DialogTitle>
          <DialogDescription className="sr-only">{typeLabel}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2">
            <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
              {typeLabel}
            </span>
            {notification.isRead ? (
              <span className="text-xs text-slate-400">읽음</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-red-500">
                <span className="h-2 w-2 rounded-full bg-red-500" aria-hidden="true" />
                읽지 않음
              </span>
            )}
          </div>

          <p className="whitespace-pre-wrap break-words text-slate-700">
            {notification.message}
          </p>

          {notification.sourceType === "support_inquiry" && notification.sourceId && (
            <NotificationSupportInquiryAnswer
              inquiryId={notification.sourceId}
              onClose={() => onOpenChange(false)}
            />
          )}

          {notification.sourceType === "bug_report" && notification.sourceId && (
            <NotificationBugReportAnswer
              bugId={notification.sourceId}
              onClose={() => onOpenChange(false)}
            />
          )}

          {notification.imageUrl && (
            <NotificationImage src={notification.imageUrl} alt={notification.title} />
          )}

          {notification.youtubeUrl && (
            <NotificationYouTube url={notification.youtubeUrl} title={notification.title} />
          )}

          <dl className="space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <div className="flex gap-2">
              <dt className="shrink-0 font-medium text-slate-400">발송 시간</dt>
              <dd>{formatDateTime(notification.sentAt) || "-"}</dd>
            </div>
            {notification.expiresAt && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-slate-400">만료 시간</dt>
                <dd>{formatDateTime(notification.expiresAt)}</dd>
              </div>
            )}
          </dl>

          {markReadError && (
            <div
              className="flex flex-col gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              role="alert"
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="h-4 w-4 shrink-0" />
                읽음 처리에 실패했습니다. 다시 시도해 주세요.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetry}
                disabled={isMarkingRead}
                className="h-7 shrink-0 px-2 text-xs"
              >
                <RotateCcw className="mr-1 h-3 w-3" />
                다시 시도
              </Button>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="sm:order-first"
          >
            닫기
          </Button>
          {notification.linkUrl && (
            <Button type="button" onClick={() => onNavigate(notification.linkUrl)}>
              <ExternalLink className="mr-1.5 h-4 w-4" />
              {notification.sourceType === "support_inquiry"
                ? "나의 문의에서 전체 내용 보기"
                : notification.sourceType === "bug_report"
                ? "나의 버그 신고에서 전체 내용 보기"
                : "연결 페이지 보기"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}