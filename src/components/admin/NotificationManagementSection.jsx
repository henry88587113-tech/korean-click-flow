import React, { useState, useMemo } from "react";
import { toast } from "sonner";
import { Loader2, AlertCircle, Send, RefreshCw, RotateCw, Ban, Trash2, Zap } from "lucide-react";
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
  cancelNotification,
  deleteNotification,
  archiveNotification,
  sendNotificationNowApi,
} from "@/services/notificationService";
import { useAdminNotifications } from "@/hooks/useAdminNotifications";
import {
  computeKpis,
  computeReadRate,
  deriveKind,
  normalizeStatus,
  matchesQuery,
  withinRange,
} from "@/lib/adminNotificationStats";
import NotificationKpiCards from "@/components/admin/notifications/NotificationKpiCards";
import NotificationFilterBar from "@/components/admin/notifications/NotificationFilterBar";
import NotificationAdminTable from "@/components/admin/notifications/NotificationAdminTable";
import NotificationAdminCards from "@/components/admin/notifications/NotificationAdminCards";
import NotificationPagination from "@/components/admin/notifications/NotificationPagination";
import NotificationSendDialog from "@/components/admin/NotificationSendDialog";
import RecurringNotificationSection from "@/components/admin/notifications/RecurringNotificationSection";
import AdminNotificationDetailModal from "@/components/admin/AdminNotificationDetailModal";

const DEFAULT_FILTERS = {
  query: "",
  kind: "all",
  status: "all",
  range: "all",
  customStart: "",
  customEnd: "",
};

const STATUS_RATE_ORDER = { scheduled: 0, sent: 1, expired: 2, cancelled: 3, failed: 4 };

export default function NotificationManagementSection() {
  const {
    items,
    loading,
    error,
    nameById,
    readMap,
    readDetailMap,
    nonAdminCount,
    levelCounts,
    reload,
  } = useAdminNotifications();

  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortKey, setSortKey] = useState("sentAt");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailItem, setDetailItem] = useState(null);
  const [confirm, setConfirm] = useState(null); // { title, desc, onConfirm }
  const [tab, setTab] = useState("single"); // single | recurring

  const kpis = useMemo(
    () => computeKpis(items, readMap, nonAdminCount, levelCounts),
    [items, readMap, nonAdminCount, levelCounts]
  );

  const filtered = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    return items.filter((n) => {
      if (!matchesQuery(n, q, nameById)) return false;
      if (filters.kind !== "all" && deriveKind(n) !== filters.kind) return false;
      if (filters.status !== "all" && normalizeStatus(n) !== filters.status) return false;
      const ref = n.sent_at || n.created_date || n.starts_at;
      if (!withinRange(ref, filters.range, filters.customStart, filters.customEnd)) return false;
      return true;
    });
  }, [items, filters, nameById]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      let av, bv;
      switch (sortKey) {
        case "title":
          av = String(a.title || "");
          bv = String(b.title || "");
          return av < bv ? -dir : av > bv ? dir : 0;
        case "sentAt":
          av = new Date(a.sent_at || a.created_date || 0).getTime();
          bv = new Date(b.sent_at || b.created_date || 0).getTime();
          return (av - bv) * dir;
        case "status":
          av = STATUS_RATE_ORDER[normalizeStatus(a)] ?? 9;
          bv = STATUS_RATE_ORDER[normalizeStatus(b)] ?? 9;
          return (av - bv) * dir;
        case "denom": {
          const ra = computeReadRate(a, readMap?.[a.id] || 0, nonAdminCount, levelCounts);
          const rb = computeReadRate(b, readMap?.[b.id] || 0, nonAdminCount, levelCounts);
          av = ra.computable ? ra.denom : -1;
          bv = rb.computable ? rb.denom : -1;
          return (av - bv) * dir;
        }
        case "rate": {
          const ra = computeReadRate(a, readMap?.[a.id] || 0, nonAdminCount, levelCounts);
          const rb = computeReadRate(b, readMap?.[b.id] || 0, nonAdminCount, levelCounts);
          av = ra.computable ? ra.rate : -1;
          bv = rb.computable ? rb.rate : -1;
          return (av - bv) * dir;
        }
        default:
          return 0;
      }
    });
    return arr;
  }, [filtered, sortKey, sortDir, readMap, nonAdminCount, levelCounts]);

  const total = sorted.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);
  const paged = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize]
  );

  const onSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setPage(1);
  };

  const openCreate = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const openDetail = (n) => {
    setDetailItem(n);
    setDetailOpen(true);
  };

  const handleAction = (n, key) => {
    if (key === "detail") return openDetail(n);
    if (key === "edit") {
      setEditing(n); // draft/scheduled 수정 모드
      setDialogOpen(true);
      return;
    }
    if (key === "resend") {
      setEditing(n); // sent/failed/expired → 새 알림으로 재발송(기존 발송 로직 재사용)
      setDialogOpen(true);
      return;
    }
    if (key === "sendNow") {
      setConfirm({
        title: "예약 알림을 지금 즉시 발송하시겠습니까?",
        desc: "예약 시각 도래 전에 지금 바로 발송합니다. 이미 발송/취소된 알림은 전환되지 않습니다.",
        onConfirm: async () => {
          try {
            await sendNotificationNowApi(n.id);
            toast.success("예약 알림을 즉시 발송했습니다.");
            reload();
          } catch (e) {
            toast.error(e?.message || "즉시 발송에 실패했습니다. 다시 시도해 주세요.");
          }
        },
      });
      return;
    }
    if (key === "cancel") {
      setConfirm({
        title: "예약을 취소하시겠습니까?",
        desc: "이 알림은 회원에게 더 이상 표시되지 않습니다.",
        onConfirm: async () => {
          try {
            await cancelNotification(n.id);
            toast.success("예약을 취소했습니다.");
            reload();
          } catch {
            toast.error("취소하지 못했습니다.");
          }
        },
      });
      return;
    }
    if (key === "delete") {
      const isUnsent = n.status === "draft" || n.status === "scheduled";
      setConfirm({
        title: isUnsent
          ? "아직 발송되지 않은 알림을 삭제하시겠습니까?"
          : "발송 기록을 관리자 목록에서 제거하시겠습니까?",
        desc: isUnsent
          ? "발송 전 알림이 영구 삭제됩니다."
          : "회원이 받은 알림은 삭제되지 않고 관리자 발송 목록에서만 숨겨집니다.",
        onConfirm: async () => {
          try {
            if (isUnsent) await deleteNotification(n.id);
            else await archiveNotification(n.id);
            toast.success(isUnsent ? "삭제했습니다." : "관리자 목록에서 제거되었습니다.");
            reload();
          } catch {
            toast.error("처리하지 못했습니다. 다시 시도해 주세요.");
          }
        },
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* 헤더 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">알림 발송 관리</h2>
          <p className="mt-1 text-sm text-slate-500">
            회원에게 발송된 알림과 공지의 상태를 관리합니다.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={reload}
            className="rounded-xl"
            disabled={loading}
            aria-label="새로고침"
          >
            <RefreshCw className="mr-1.5 h-4 w-4" />
            새로고침
          </Button>
          {tab === "single" && (
            <Button
              onClick={openCreate}
              className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
            >
              <Send className="mr-2 h-4 w-4" />
              새 알림 발송
            </Button>
          )}
        </div>
      </div>

      {/* 탭 전환: 1회성 발송 / 반복 알림 */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
        <button
          type="button"
          onClick={() => setTab("single")}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
            tab === "single" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"
          }`}
        >
          발송 알림
        </button>
        <button
          type="button"
          onClick={() => setTab("recurring")}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
            tab === "recurring" ? "bg-white text-slate-800 shadow-sm" : "text-slate-500"
          }`}
        >
          반복 알림
        </button>
      </div>

      {tab === "recurring" ? (
        <RecurringNotificationSection />
      ) : (
      <>
      {/* KPI */}
      <NotificationKpiCards kpis={kpis} />

      {/* 필터·검색 */}
      <NotificationFilterBar
        filters={filters}
        onChange={(f) => {
          setFilters(f);
          setPage(1);
        }}
        onReset={resetFilters}
      />

      {/* 본문 */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-red-200 bg-red-50 px-6 py-12 text-center">
          <AlertCircle className="h-6 w-6 text-red-400" />
          <p className="mt-2 text-sm text-red-600">
            알림 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.
          </p>
          <Button variant="outline" onClick={reload} className="mt-3 rounded-xl">
            다시 시도
          </Button>
        </div>
      ) : total === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          아직 발송된 알림이 없습니다.
        </div>
      ) : (
        <>
          {/* 데스크톱 테이블 */}
          <div className="hidden md:block">
            <NotificationAdminTable
              items={paged}
              nameById={nameById}
              readMap={readMap}
              nonAdminCount={nonAdminCount}
              levelCounts={levelCounts}
              sortKey={sortKey}
              sortDir={sortDir}
              onSort={onSort}
              onAction={handleAction}
              onOpenDetail={openDetail}
            />
          </div>
          {/* 모바일 카드 */}
          <div className="md:hidden">
            <NotificationAdminCards
              items={paged}
              nameById={nameById}
              readMap={readMap}
              nonAdminCount={nonAdminCount}
              levelCounts={levelCounts}
              onAction={handleAction}
              onOpenDetail={openDetail}
            />
          </div>

          <NotificationPagination
            page={safePage}
            pageSize={pageSize}
            total={total}
            onPage={(p) => setPage(Math.min(Math.max(1, p), pages))}
            onPageSize={(s) => {
              setPageSize(s);
              setPage(1);
            }}
          />
        </>
      )}

      </>)}

      <NotificationSendDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onSaved={reload}
        editing={editing}
      />

      <AdminNotificationDetailModal
        open={detailOpen}
        onOpenChange={setDetailOpen}
        notification={detailItem}
        nameById={nameById}
        readMap={readMap}
        readDetailMap={readDetailMap}
        nonAdminCount={nonAdminCount}
        levelCounts={levelCounts}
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