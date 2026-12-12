import React, { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { listOccurrences } from "@/services/recurringNotificationService";
import {
  RECURRENCE_STATUS_META,
  OCCURRENCE_STATUS_META,
  recurrenceSummary,
  targetSummary,
  formatSeoul,
  RECURRENCE_TYPE_LABELS,
} from "@/lib/recurringNotificationForm";

export default function RecurringNotificationDetailModal({
  open,
  onOpenChange,
  notification,
}) {
  const [occurrences, setOccurrences] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !notification?.id) {
      setOccurrences([]);
      return;
    }
    setLoading(true);
    listOccurrences(notification.id)
      .then((list) => setOccurrences(Array.isArray(list) ? list : []))
      .catch(() => setOccurrences([]))
      .finally(() => setLoading(false));
  }, [open, notification?.id]);

  const n = notification || {};
  const meta = RECURRENCE_STATUS_META[n.recurrence_status] || RECURRENCE_STATUS_META.active;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>반복 알림 상세</DialogTitle>
          <DialogDescription>반복 설정과 회차별 발송 기록을 확인합니다.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.className}`}>
              {meta.label}
            </span>
            <span className="font-semibold text-slate-800">{n.title}</span>
          </div>
          <p className="whitespace-pre-line text-slate-600">{n.message}</p>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <Info label="반복 유형" value={`${RECURRENCE_TYPE_LABELS[n.recurrence_type] || "-"} · ${recurrenceSummary(n)}`} />
            <Info label="발송 대상" value={targetSummary(n)} />
            <Info label="시작일" value={n.recurrence_start_date || "-"} />
            <Info label="종료일" value={n.recurrence_end_date || "제한 없음"} />
            <Info label="최대 발송 횟수" value={n.recurrence_max_count ? `${n.recurrence_max_count}회` : "제한 없음"} />
            <Info label="다음 발송" value={formatSeoul(n.next_run_at)} />
            <Info label="최근 발송" value={formatSeoul(n.last_run_at)} />
            <Info
              label="발송 회차"
              value={`${n.occurrence_count || 0}회 (성공 ${n.success_count || 0} / 실패 ${n.failure_count || 0})`}
            />
          </div>

          {n.link_url && (
            <div className="text-slate-600">
              <span className="text-slate-400">링크: </span>
              {n.link_url}
            </div>
          )}

          {/* 회차 기록 */}
          <div>
            <h4 className="mb-2 text-sm font-semibold text-slate-700">회차별 발송 기록</h4>
            {loading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
              </div>
            ) : occurrences.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
                아직 발송된 회차가 없습니다.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">회차</th>
                      <th className="px-3 py-2 text-left">예정</th>
                      <th className="px-3 py-2 text-left">발송</th>
                      <th className="px-3 py-2 text-left">수신자</th>
                      <th className="px-3 py-2 text-left">상태</th>
                      <th className="px-3 py-2 text-left">비고</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {occurrences.map((o) => {
                      const om = OCCURRENCE_STATUS_META[o.status] || OCCURRENCE_STATUS_META.pending;
                      return (
                        <tr key={o.id}>
                          <td className="px-3 py-2 font-medium text-slate-700">{o.occurrence_index}</td>
                          <td className="px-3 py-2 text-slate-500">{formatSeoul(o.scheduled_occurrence_at)}</td>
                          <td className="px-3 py-2 text-slate-500">{formatSeoul(o.actual_sent_at)}</td>
                          <td className="px-3 py-2 text-slate-500">{o.recipient_count ?? "-"}</td>
                          <td className="px-3 py-2">
                            <span className={`rounded-full px-2 py-0.5 text-xs ${om.className}`}>{om.label}</span>
                          </td>
                          <td className="px-3 py-2 text-slate-400">
                            {o.error_message ? `시도 ${o.attempt_count || 0}회 · ${o.error_message}` : o.attempt_count > 1 ? `시도 ${o.attempt_count}회` : "-"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Info({ label, value }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="mt-0.5 text-sm text-slate-700">{value}</p>
    </div>
  );
}