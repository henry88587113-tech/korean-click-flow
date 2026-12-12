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
import { ExternalLink } from "lucide-react";
import {
  formatTargetLabel,
  formatDateTime,
} from "@/lib/notificationUtils";
import { NotificationImage, NotificationYouTube } from "@/components/notifications/NotificationMedia";
import NotificationTypeBadge from "@/components/admin/notifications/NotificationTypeBadge";
import NotificationStatusBadge from "@/components/admin/notifications/NotificationStatusBadge";
import ReadRateProgress from "@/components/admin/notifications/ReadRateProgress";
import {
  deriveKind,
  computeReadRate,
} from "@/lib/adminNotificationStats";
import { getSegmentDesc } from "@/lib/notificationSegments";

/**
 * 관리자 알림 상세 모달(읽기 전용).
 * - 알림 ID, 종류, 상태, 메시지, 대상/생성자/발송일/예약일/만료일
 * - 통계: 대상 수, 읽음 수, 읽지 않음 수, 읽음률
 * - 개인 알림: 수신자 닉네임/이메일/읽음 여부/읽은 시각
 * - 전체 공지: 수신자 요약 + 읽음/미읽음 수
 * 수정/재발송은 목록 액션에서 수행(여기서는 조회만).
 */
export default function AdminNotificationDetailModal({
  open,
  onOpenChange,
  notification,
  nameById,
  readMap,
  readDetailMap,
  nonAdminCount,
  levelCounts,
}) {
  if (!notification) return null;

  const kind = deriveKind(notification);
  const rr = computeReadRate(
    notification,
    readMap?.[notification.id] || 0,
    nonAdminCount,
    levelCounts
  );
  const unread = rr.computable ? Math.max(rr.denom - rr.read, 0) : null;
  const imageUrl = notification.image_url || "";
  const youtubeUrl = notification.youtube_url || "";
  const linkUrl = notification.link_url || "";
  const startsAt = notification.starts_at || "";
  const expiresAt = notification.expires_at || "";
  const sentAt = notification.sent_at || notification.created_date || "";
  const scheduledAt = notification.scheduled_at || "";
  const errorMessage = notification.error_message || "";
  const sendMethod = notification.send_method || "";
  const createdBy = notification.created_by_name || "";

  const isIndividual = notification.target_type === "individual";
  const targetIds = Array.isArray(notification.target_user_ids)
    ? notification.target_user_ids
    : [];
  const readerMap = readDetailMap?.[notification.id] || new Map();

  const handleNavigate = (url) => {
    if (/^https?:\/\//i.test(url)) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-words pr-8 text-base font-bold text-slate-900">
            {notification.title}
          </DialogTitle>
          <DialogDescription className="sr-only">알림 상세 내용</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <NotificationTypeBadge kind={kind} />
            <NotificationStatusBadge notification={notification} />
            <span className="font-mono text-xs text-slate-400">ID {notification.id}</span>
          </div>

          {notification.message && (
            <p className="whitespace-pre-wrap break-words text-slate-700">
              {notification.message}
            </p>
          )}

          {formatTargetLabel(notification, nameById) && (
            <div className="flex gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="shrink-0 font-medium text-slate-400">발송 대상</span>
              <span className="text-slate-600">{formatTargetLabel(notification, nameById)}</span>
            </div>
          )}

          {/* 회원 자격별 발송 대상 조건/감사 정보 */}
          {notification.target_segment && (
            <div className="rounded-xl border border-slate-100 p-3 text-xs">
              <div className="flex gap-2">
                <span className="shrink-0 font-medium text-slate-400">대상 조건</span>
                <span className="text-slate-600">{getSegmentDesc(notification.target_segment)}</span>
              </div>
              <div className="mt-1 flex gap-2">
                <span className="shrink-0 font-medium text-slate-400">예상 수신자</span>
                <span className="text-slate-600">
                  {typeof notification.recipient_count === "number"
                    ? `${notification.recipient_count.toLocaleString()}명`
                    : "상세 조건 없음"}
                </span>
              </div>
              <div className="mt-1 flex gap-2">
                <span className="shrink-0 font-medium text-slate-400">실제 생성 알림</span>
                <span className="text-slate-600">
                  {typeof notification.recipient_count === "number"
                    ? `${notification.recipient_count.toLocaleString()}건`
                    : Array.isArray(notification.target_user_ids)
                    ? `${notification.target_user_ids.length}건`
                    : "상세 조건 없음"}
                </span>
              </div>
              {typeof notification.excluded_admin_count === "number" &&
                notification.excluded_admin_count > 0 && (
                  <div className="mt-1 flex gap-2">
                    <span className="shrink-0 font-medium text-slate-400">제외</span>
                    <span className="text-slate-600">
                      관리자 {notification.excluded_admin_count.toLocaleString()}명
                    </span>
                  </div>
                )}
            </div>
          )}

          {/* 과거 알림: 세그먼트 정보 없음 안내 */}
          {!notification.target_segment &&
            notification.target_type === "individual" &&
            Array.isArray(notification.target_user_ids) &&
            notification.target_user_ids.length > 5 && (
              <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
                기존 알림(상세 조건 없음)
              </div>
            )}

          {/* 통계 */}
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="mb-2 text-xs font-bold text-slate-500">발송 성과</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="대상 수" value={rr.computable ? rr.denom : "집계 불가"} />
              <Stat label="읽음 수" value={rr.read} />
              <Stat
                label="읽지 않음"
                value={unread == null ? "—" : unread}
              />
            </div>
            <div className="mt-3">
              <p className="mb-1 text-xs text-slate-500">읽음률</p>
              <ReadRateProgress
                computable={rr.computable}
                rate={rr.rate}
                read={rr.read}
                denom={rr.denom}
              />
            </div>
          </div>

          {/* 개인 알림 수신자 목록 */}
          {isIndividual && targetIds.length > 0 && (
            <div className="rounded-xl border border-slate-100 p-3">
              <p className="mb-2 text-xs font-bold text-slate-500">수신자 ({targetIds.length})</p>
              <ul className="divide-y divide-slate-100">
                {targetIds.map((uid) => {
                  const readAt = readerMap.get(String(uid));
                  return (
                    <li key={uid} className="flex items-center justify-between py-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-700">
                          {nameById?.[uid] || uid}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {readAt ? (
                          <>
                            <span className="inline-flex rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-700">
                              읽음
                            </span>
                            <p className="mt-0.5 text-xs text-slate-400">{formatDateTime(readAt)}</p>
                          </>
                        ) : (
                          <span className="inline-flex rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">
                            미읽음
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* 전체 공지 수신자 요약 */}
          {!isIndividual && rr.computable && (
            <div className="flex gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="shrink-0 font-medium text-slate-400">수신자 요약</span>
              <span className="text-slate-600">
                읽음 {rr.read}명 / 미읽음 {unread}명 / 대상 {rr.denom}명
              </span>
            </div>
          )}

          {imageUrl && (
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-1 text-xs font-medium text-slate-400">이미지</p>
              <NotificationImage src={imageUrl} alt={notification.title} />
            </div>
          )}

          {youtubeUrl && (
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-1 text-xs font-medium text-slate-400">유튜브 영상</p>
              <NotificationYouTube url={youtubeUrl} title={notification.title} />
            </div>
          )}

          {linkUrl && (
            <div className="flex gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="shrink-0 font-medium text-slate-400">연결 페이지</span>
              <span className="min-w-0 break-all text-blue-600">{linkUrl}</span>
            </div>
          )}

          <dl className="space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
            {sendMethod && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-slate-400">발송 방식</dt>
                <dd>{sendMethod === "scheduled" ? "예약 발송" : "즉시 발송"}</dd>
              </div>
            )}
            {scheduledAt && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-slate-400">예약 발송 시각</dt>
                <dd>{formatDateTime(scheduledAt)}</dd>
              </div>
            )}
            {startsAt && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-slate-400">노출 시작</dt>
                <dd>{formatDateTime(startsAt)}</dd>
              </div>
            )}
            {sentAt && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-slate-400">
                  {notification.status === "draft" ? "작성일" : "발송일"}
                </dt>
                <dd>{formatDateTime(sentAt)}</dd>
              </div>
            )}
            {expiresAt && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-slate-400">만료일</dt>
                <dd>{formatDateTime(expiresAt)}</dd>
              </div>
            )}
            {errorMessage && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-red-400">발송 실패 사유</dt>
                <dd className="text-red-600">{errorMessage}</dd>
              </div>
            )}
            {createdBy && (
              <div className="flex gap-2">
                <dt className="shrink-0 font-medium text-slate-400">생성자</dt>
                <dd>{createdBy}</dd>
              </div>
            )}
          </dl>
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
          {linkUrl && /^https?:\/\//i.test(linkUrl) && (
            <Button type="button" onClick={() => handleNavigate(linkUrl)}>
              <ExternalLink className="mr-1.5 h-4 w-4" />
              링크 열기
            </Button>
          )}
          {linkUrl && linkUrl.startsWith("/") && (
            <Button
              type="button"
              onClick={() => {
                onOpenChange(false);
                window.location.assign(linkUrl);
              }}
            >
              <ExternalLink className="mr-1.5 h-4 w-4" />
              이동하기
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-white p-2">
      <p className="text-lg font-bold text-slate-800">{value}</p>
      <p className="text-xs text-slate-400">{label}</p>
    </div>
  );
}