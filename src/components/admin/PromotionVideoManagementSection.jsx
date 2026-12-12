import { useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Film } from "lucide-react";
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
  deriveStatus,
  matchesSearch,
  withinDateRange,
  SORT_OPTIONS,
} from "@/lib/promotionVideoUtils";
import PromotionVideoKpiCards from "@/components/admin/promotion/PromotionVideoKpiCards";
import PromotionVideoFilterBar from "@/components/admin/promotion/PromotionVideoFilterBar";
import PromotionVideoCard from "@/components/admin/promotion/PromotionVideoCard";
import PromotionVideoFormDialog from "@/components/admin/promotion/PromotionVideoFormDialog";
import PromotionVideoPreviewDialog from "@/components/admin/promotion/PromotionVideoPreviewDialog";

const DEFAULT_FILTERS = { query: "", status: "all", placement: "all", range: "all" };

export default function PromotionVideoManagementSection() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortKey, setSortKey] = useState("priority");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [preview, setPreview] = useState(null);
  const [delTarget, setDelTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.PromotionVideo.filter({}, "sortOrder", 200);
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
    const arr = items.filter((v) => {
      if (filters.status !== "all" && deriveStatus(v, now) !== filters.status) return false;
      if (filters.placement !== "all" && (v.placement || "main_top") !== filters.placement)
        return false;
      const ref = v.created_date || v.startAt || v.updated_date;
      if (!withinDateRange(ref, filters.range, now)) return false;
      if (!matchesSearch(v, q)) return false;
      return true;
    });
    arr.sort((a, b) => {
      if (sortKey === "priority") {
        return (
          (a.sortOrder || 0) - (b.sortOrder || 0) ||
          new Date(b.created_date || 0) - new Date(a.created_date || 0)
        );
      }
      if (sortKey === "latest")
        return new Date(b.created_date || 0) - new Date(a.created_date || 0);
      if (sortKey === "startAt")
        return new Date(a.startAt || 0) - new Date(b.startAt || 0);
      if (sortKey === "endAt") return new Date(a.endAt || 0) - new Date(b.endAt || 0);
      return 0;
    });
    return arr;
  }, [items, filters, sortKey]);

  const onAction = async (key, v) => {
    if (key === "preview") return setPreview(v);
    if (key === "edit") {
      setEditing(v);
      setFormOpen(true);
      return;
    }
    if (key === "toggle") {
      setBusy(true);
      try {
        await base44.entities.PromotionVideo.update(v.id, {
          isPublished: !v.isPublished,
          status: !v.isPublished ? "published" : "draft",
        });
        toast({ title: !v.isPublished ? "노출로 전환했습니다" : "숨김으로 전환했습니다" });
        await load();
      } catch (e) {
        toast({ title: "전환 실패", description: e.message });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (key === "duplicate") {
      setBusy(true);
      try {
        await base44.entities.PromotionVideo.create({
          title: `${v.title} (복사)`,
          description: v.description || "",
          youtubeUrl: v.youtubeUrl || "",
          youtubeVideoId: v.youtubeVideoId || "",
          embedUrl: v.embedUrl || "",
          thumbnailUrl: v.thumbnailUrl || "",
          isPublished: false,
          status: "draft",
          sortOrder: v.sortOrder || 0,
          placement: v.placement || "main_top",
          startAt: v.startAt || "",
          endAt: v.endAt || "",
          targetAudience: v.targetAudience || "all",
          linkUrl: v.linkUrl || "",
          updatedBy: v.updatedBy || "admin",
        });
        toast({ title: "복제했습니다(초안 상태)." });
        await load();
      } catch (e) {
        toast({ title: "복제 실패", description: e.message });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (key === "delete") {
      setDelTarget(v);
      return;
    }
  };

  const doSoftDelete = async () => {
    if (!delTarget) return;
    setBusy(true);
    try {
      await base44.entities.PromotionVideo.update(delTarget.id, {
        isPublished: false,
        status: "draft",
      });
      toast({ title: "숨김(초안)으로 전환했습니다." });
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
      await base44.entities.PromotionVideo.delete(delTarget.id);
      toast({ title: "홍보영상이 삭제되었습니다." });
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
          <h2 className="text-xl font-bold text-slate-800">홍보영상 관리</h2>
          <p className="mt-1 text-sm text-slate-500">
            말문클릭 메인 페이지에 노출할 홍보영상을 등록하고 관리합니다.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading} className="rounded-xl">
            <RefreshCw className="mr-1.5 h-4 w-4" /> 새로고침
          </Button>
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="mr-1.5 h-4 w-4" /> 새 영상 등록
          </Button>
        </div>
      </div>

      <PromotionVideoKpiCards items={items} />

      <PromotionVideoFilterBar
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
          {SORT_OPTIONS.map((o) => (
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
            <Film className="h-6 w-6 text-slate-400" />
          </div>
          <p className="text-sm font-medium text-slate-700">
            등록된 홍보영상이 없습니다.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            첫 홍보영상을 등록해 말문클릭 메인에 노출해 보세요.
          </p>
          <Button
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="mt-4 rounded-xl bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="mr-1.5 h-4 w-4" /> 첫 영상 등록하기
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((v) => (
            <PromotionVideoCard key={v.id} video={v} onAction={onAction} busy={busy} />
          ))}
        </div>
      )}

      <PromotionVideoFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={load}
        editing={editing}
      />
      <PromotionVideoPreviewDialog
        open={!!preview}
        onOpenChange={(o) => {
          if (!o) setPreview(null);
        }}
        video={preview}
      />

      <AlertDialog
        open={!!delTarget}
        onOpenChange={(o) => {
          if (!o) setDelTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>이 홍보영상을 삭제하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription>
              가급적 숨김(초안)으로 전환하세요. 완전 삭제는 되돌릴 수 없습니다.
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
              숨김으로 전환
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