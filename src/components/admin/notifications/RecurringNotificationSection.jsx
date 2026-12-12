import React, { useState, useMemo, useCallback, useEffect } from "react";
import { toast } from "sonner";
import {
  Loader2,
  AlertCircle,
  RefreshCw,
  Repeat,
  Pause,
  Play,
  Zap,
  Pencil,
  Ban,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  listRecurring,
  manageRecurringApi,
} from "@/services/recurringNotificationService";
import {
  RECURRENCE_STATUS_META,
  recurrenceSummary,
  targetSummary,
  formatSeoul,
} from "@/lib/recurringNotificationForm";
import RecurringNotificationSendDialog from "./RecurringNotificationSendDialog";
import RecurringNotificationDetailModal from "./RecurringNotificationDetailModal";

export default function RecurringNotificationSection() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailItem, setDetailItem] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const list = await listRecurring();
      setItems(list);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const kpis = useMemo(() => {
    const k = { active: 0, paused: 0, completed: 0, cancelled: 0, failed: 0, total: items.length, occurrences: 0, success: 0 };
    for (const n of items) {
      const st = n.recurrence_status || "active";
      if (k[st] !== undefined) k[st]++;
      k.occurrences += Number(n.occurrence_count) || 0;
      k.success += Number(n.success_count) || 0;
    }
    return k;
  }, [items]);

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (n) => {
    setEditing(n);
    setDialogOpen(true);
  };
  const openDetail = (n) => {
    setDetailItem(n);
    setDetailOpen(true);
  };

  const runAction = async (n, action, successMsg) => {
    try {
      await manageRecurringApi(n.id, action);
      toast.success(successMsg);
      reload();
    } catch (e) {
      toast.error(e?.message || "처리에 실패했습니다.");
    }
  };

  const handleAction = (n, key) => {
    if (key === "detail") return openDetail(n);
    if (key === "edit") return openEdit(n);
    if (key === "pause") {
      return setConfirm({
        title: "반복 알림을 일시정지하시겠습니까?",
        desc: "자동 발송이 중단됩니다. 언제든 다시 시작할 수 있습니다.",
        onConfirm: () => runAction(n, "pause", "반복 알림을 일시정지했습니다."),
      });
    }
    if (key === "resume") {
      return setConfirm({
        title: "반복 알림을 다시 시작하시겠습니까?",
        desc: "다음 발송 시각부터 자동 발송이 재개됩니다.",
        onConfirm: () => runAction(n, "resume", "반복 알림을 다시 시작했습니다."),
      });
    }
    if (key === "sendNextNow") {
      return setConfirm({
        title: "다음 회차를 지금 즉시 발송하시겠습니까?",
        desc: "예정 시각과 무관하게 다음 회차를 즉시 발송합니다.",
        onConfirm: () => runAction(n, "sendNextNow", "다음 회차를 즉시 발송했습니다."),
      });
    }
    if (key === "cancel") {
      return setConfirm({
        title: "반복 알림을 종료(취소)하시겠습니까?",
        desc: "이후 자동 발송이 중단됩니다. 취소 후에는 되돌릴 수 없습니다.",
        onConfirm: () => runAction(n, "cancel", "반복 알림을 종료했습니다."),
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">반복 알림 관리</h2>
          <p className="mt-1 text-sm text-slate-500">
            매일/매주/매월 자동 발송되는 반복 알림의 일정·상태·회차 기록을 관리합니다.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={reload} className="rounded-xl" disabled={loading}>
            <RefreshCw className="mr-1.5 h-4 w-4" />
            새로고침
          </Button>
          <Button onClick={openCreate} className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
            <Repeat className="mr-2 h-4 w-4" />
            새 반복 알림
          </Button>
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "전체", value: kpis.total },
          { label: "진행 중", value: kpis.active, cls: "text-emerald-600" },
          { label: "일시정지", value: kpis.paused, cls: "text-amber-600" },
          { label: "완료", value: kpis.completed, cls: "text-slate-600" },
          { label: "취소", value: kpis.cancelled, cls: "text-rose-600" },
          { label: "총 발송 회차", value: kpis.success, cls: "text-blue-600" },
        ].map((c) => (
          <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs text-slate-500">{c.label}</p>
            <p className={`mt-1 text-2xl font-bold ${c.cls || "text-slate-800"}`}>{c.value}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-red-200 bg-red-50 px-6 py-12 text-center">
          <AlertCircle className="h-6 w-6 text-red-400" />
          <p className="mt-2 text-sm text-red-600">반복 알림 목록을 불러오지 못했습니다.</p>
          <Button variant="outline" onClick={reload} className="mt-3 rounded-xl">
            다시 시도
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          등록된 반복 알림이 없습니다.
        </div>
      ) : (
        <div className="grid gap-3">
          {items.map((n) => {
            const meta = RECURRENCE_STATUS_META[n.recurrence_status] || RECURRENCE_STATUS_META.active;
            return (
              <div
                key={n.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.className}`}>
                        {meta.label}
                      </span>
                      <span className="text-sm font-semibold text-slate-800 truncate">
                        {n.title}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{n.message}</p>
                    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                      <span>🔁 {recurrenceSummary(n)}</span>
                      <span>👤 {targetSummary(n)}</span>
                      <span>다음: {formatSeoul(n.next_run_at)}</span>
                      <span>최근: {formatSeoul(n.last_run_at)}</span>
                      <span>
                        회차 {n.occurrence_count || 0}
                        {n.recurrence_max_count ? ` / ${n.recurrence_max_count}` : ""}
                        (성공 {n.success_count || 0})
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => handleAction(n, "detail")} className="rounded-lg">
                      <Eye className="mr-1 h-3.5 w-3.5" /> 상세
                    </Button>
                    {n.recurrence_status === "active" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleAction(n, "sendNextNow")} className="rounded-lg">
                          <Zap className="mr-1 h-3.5 w-3.5" /> 즉시 발송
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleAction(n, "pause")} className="rounded-lg">
                          <Pause className="mr-1 h-3.5 w-3.5" /> 일시정지
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleAction(n, "edit")} className="rounded-lg">
                          <Pencil className="mr-1 h-3.5 w-3.5" /> 수정
                        </Button>
                      </>
                    )}
                    {n.recurrence_status === "paused" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleAction(n, "resume")} className="rounded-lg">
                          <Play className="mr-1 h-3.5 w-3.5" /> 다시 시작
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleAction(n, "edit")} className="rounded-lg">
                          <Pencil className="mr-1 h-3.5 w-3.5" /> 수정
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleAction(n, "cancel")} className="rounded-lg text-rose-600">
                          <Ban className="mr-1 h-3.5 w-3.5" /> 종료
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RecurringNotificationSendDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={reload}
        editing={editing}
      />
      <RecurringNotificationDetailModal
        open={detailOpen}
        onOpenChange={setDetailOpen}
        notification={detailItem}
      />

      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.desc}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const fn = confirm?.onConfirm;
                setConfirm(null);
                if (fn) fn();
              }}
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              확인
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}