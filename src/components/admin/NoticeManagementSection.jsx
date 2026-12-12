import { useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Megaphone } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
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
  deriveNoticeStatus,
  noticeMatchesSearch,
  withinDateRangeNotice,
  sortNoticesBy,
  NOTICE_SORT_OPTIONS,
} from "@/lib/noticeManagementUtils";
import NoticeKpiCards from "@/components/admin/notices/NoticeKpiCards";
import NoticeFilterBar from "@/components/admin/notices/NoticeFilterBar";
import NoticeDesktopTable from "@/components/admin/notices/NoticeDesktopTable";
import NoticeMobileCards from "@/components/admin/notices/NoticeMobileCards";
import NoticeDetailDialog from "@/components/admin/notices/NoticeDetailDialog";
import NoticeFormDialog from "@/components/admin/notices/NoticeFormDialog";

const DEFAULT_FILTERS = { query: "", status: "all", category: "all", range: "all" };

export default function NoticeManagementSection() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortKey, setSortKey] = useState("default");
  const [detail, setDetail] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [delTarget, setDelTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.Notice.filter({}, "-created_date", 200);
      setItems(list || []);
    } catch (e) {
      toast({ title: "목록을 불러오지 못했습니다", description: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const now = Date.now();
    const q = filters.query.trim().toLowerCase();
    const arr = items.filter((n) => {
      if (filters.status !== "all" && deriveNoticeStatus(n, now) !== filters.status)
        return false;
      if (filters.category !== "all" && n.category !== filters.category) return false;
      if (!withinDateRangeNotice(n.created_date, filters.range, now)) return false;
      if (!noticeMatchesSearch(n, q)) return false;
      return true;
    });
    return sortNoticesBy(arr, sortKey);
  }, [items, filters, sortKey]);

  const onTogglePin = async (n) => {
    setBusy(true);
    try {
      await base44.entities.Notice.update(n.id, { isPinned: !n.isPinned });
      toast({ title: `고정 ${n.isPinned ? "해제" : "적용"}했습니다` });
      await load();
    } catch (e) {
      toast({ title: "전환 실패", description: e.message });
    } finally {
      setBusy(false);
    }
  };

  const onTogglePublish = async (n) => {
    setBusy(true);
    try {
      const next = !n.isPublished;
      await base44.entities.Notice.update(n.id, {
        isPublished: next,
        status: next ? "published" : "draft",
      });
      toast({ title: next ? "공개로 전환했습니다" : "비공개로 전환했습니다" });
      await load();
    } catch (e) {
      toast({ title: "전환 실패", description: e.message });
    } finally {
      setBusy(false);
    }
  };

  const onEdit = (n) => {
    setEditing(n);
    setFormOpen(true);
    setDetail(null);
  };

  const onNew = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const doSoftDelete = async () => {
    if (!delTarget) return;
    setBusy(true);
    try {
      await base44.entities.Notice.update(delTarget.id, {
        isPublished: false,
        status: "draft",
      });
      toast({ title: "비공개(초안)로 전환했습니다." });
      setDelTarget(null);
      await load();
    } catch (e) {
      toast({ title: "전환 실패", description: e.message });
    } finally {
      setBusy(false);
    }
  };

  const doHardDelete = async () => {
    if (!delTarget) return;
    setBusy(true);
    try {
      await base44.entities.Notice.delete(delTarget.id);
      toast({ title: "공지사항이 삭제되었습니다." });
      setDelTarget(null);
      await load();
    } catch (e) {
      toast({ title: "삭제 실패", description: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">공지사항 관리</h2>
          <p className="mt-1 text-sm text-slate-500">
            공지·대회 일정·이벤트를 작성하고 공개 상태와 노출 기간을 관리합니다.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading} className="rounded-xl">
            <RefreshCw className="mr-1.5 h-4 w-4" /> 새로고침
          </Button>
          <Button
            onClick={onNew}
            className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="mr-1.5 h-4 w-4" /> 새 공지 작성
          </Button>
        </div>
      </div>

      <NoticeKpiCards items={items} />

      <NoticeFilterBar
        filters={filters}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_FILTERS)}
      />

      <div className="flex items-center gap-2 text-sm">
        <span className="text-slate-500">정렬:</span>
        <select
          className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value)}
          aria-label="정렬 기준"
        >
          {NOTICE_SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-12 text-sm text-slate-400">불러오는 중…</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
            <Megaphone className="h-6 w-6 text-slate-400" />
          </div>
          <p className="text-sm font-medium text-slate-700">등록된 공지사항이 없습니다.</p>
          <p className="mt-1 text-xs text-slate-500">
            첫 공지를 작성해 학습자에게 중요한 소식을 알려보세요.
          </p>
          <Button
            onClick={onNew}
            className="mt-4 rounded-xl bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="mr-1.5 h-4 w-4" /> 첫 공지 작성하기
          </Button>
        </div>
      ) : (
        <>
          <NoticeDesktopTable
            items={filtered}
            busy={busy}
            onRow={setDetail}
            onTogglePin={onTogglePin}
            onTogglePublish={onTogglePublish}
            onEdit={onEdit}
            onDelete={setDelTarget}
          />
          <NoticeMobileCards
            items={filtered}
            busy={busy}
            onRow={setDetail}
            onTogglePublish={onTogglePublish}
            onEdit={onEdit}
            onDelete={setDelTarget}
          />
        </>
      )}

      <NoticeDetailDialog
        open={!!detail}
        onOpenChange={(o) => {
          if (!o) setDetail(null);
        }}
        notice={detail}
        onEdit={onEdit}
      />

      <NoticeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={load}
        editing={editing}
      />

      <AlertDialog
        open={!!delTarget}
        onOpenChange={(o) => {
          if (!o) setDelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>이 공지사항을 삭제하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription>
              공개된 공지는 비공개(초안) 전환을 권장합니다. 완전 삭제는 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row sm:flex-wrap">
            <AlertDialogCancel disabled={busy}>취소</AlertDialogCancel>
            <Button
              variant="outline"
              onClick={doSoftDelete}
              disabled={busy}
              className="sm:mr-auto"
            >
              비공개로 전환
            </Button>
            <AlertDialogAction
              onClick={doHardDelete}
              disabled={busy}
              className="bg-red-600 hover:bg-red-700"
            >
              완전 삭제
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}