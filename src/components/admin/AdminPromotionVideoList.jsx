import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Pencil, Trash2, Eye, ExternalLink } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import AdminPageShell from "@/components/admin/AdminPageShell";
import ResponsiveYouTubeEmbed from "@/components/common/ResponsiveYouTubeEmbed";
import { getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from "@/lib/youtubeUtils";

export default function AdminPromotionVideoList() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState(null);
  const [delTarget, setDelTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.PromotionVideo.filter({}, "sortOrder", 100);
      setItems(list || []);
    } catch (e) {
      toast({ title: "목록을 불러오지 못했습니다", description: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const togglePublished = async (v) => {
    setBusy(true);
    try {
      await base44.entities.PromotionVideo.update(v.id, { isPublished: !v.isPublished });
      toast({ title: !v.isPublished ? "공개로 전환했습니다" : "비공개로 전환했습니다" });
      await load();
    } catch (e) {
      toast({ title: "전환 실패", description: e.message });
    } finally { setBusy(false); }
  };

  const updateSort = async (v, value) => {
    const num = Number(value);
    if (Number.isNaN(num)) return;
    setBusy(true);
    try {
      await base44.entities.PromotionVideo.update(v.id, { sortOrder: num });
      await load();
    } catch (e) {
      toast({ title: "정렬 변경 실패", description: e.message });
    } finally { setBusy(false); }
  };

  const doDelete = async () => {
    if (!delTarget) return;
    setBusy(true);
    try {
      await base44.entities.PromotionVideo.delete(delTarget.id);
      toast({ title: "홍보영상이 삭제되었습니다." });
      setDelTarget(null);
      await load();
    } catch (e) {
      toast({ title: "삭제 실패", description: e.message });
    } finally { setBusy(false); }
  };

  return (
    <AdminPageShell
      title="홍보영상 관리"
      description="메인 페이지에 표시할 홍보영상을 등록·수정·삭제합니다."
      actions={
        <Link to="/admin/promotion-videos/new">
          <Button className="bg-blue-600 hover:bg-blue-700"><Plus className="mr-1 h-4 w-4" /> 새 영상 등록</Button>
        </Link>
      }
    >
      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">불러오는 중…</div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">등록된 홍보영상이 없습니다.</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3">썸네일</th>
                <th className="px-4 py-3">제목</th>
                <th className="px-4 py-3">YouTube 링크</th>
                <th className="px-4 py-3">공개</th>
                <th className="px-4 py-3">정렬</th>
                <th className="px-4 py-3">수정일</th>
                <th className="px-4 py-3">수정자</th>
                <th className="px-4 py-3 text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((v) => {
                const thumb = v.thumbnailUrl || getYouTubeThumbnailUrl(v.youtubeUrl);
                return (
                  <tr key={v.id} className="align-middle">
                    <td className="px-4 py-3">
                      {thumb ? <img src={thumb} alt={v.title} className="h-10 w-16 rounded object-cover" /> : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      <div className="flex items-center gap-2">
                        <span>{v.title}</span>
                        {v.status === "draft" && <Badge variant="secondary" className="bg-amber-100 text-amber-700">임시저장</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {v.youtubeUrl ? <a href={v.youtubeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">링크 <ExternalLink className="h-3 w-3" /></a> : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Switch checked={!!v.isPublished} disabled={busy} onCheckedChange={() => togglePublished(v)} aria-label={`${v.title} 공개 여부`} />
                        <Badge className="" variant={v.isPublished ? "default" : "secondary"}>{v.isPublished ? "공개" : "비공개"}</Badge>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Input type="number" defaultValue={v.sortOrder ?? 0} onBlur={(e) => updateSort(v, e.target.value)} className="h-8 w-20" disabled={busy} aria-label={`${v.title} 정렬 순서`} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{v.updated_date ? new Date(v.updated_date).toLocaleDateString("ko-KR") : "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{v.updatedBy || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => setPreview(v)} aria-label="미리보기"><Eye className="h-4 w-4" /></Button>
                        <Link to={`/admin/promotion-videos/${v.id}/edit`}><Button variant="ghost" size="icon" aria-label="수정"><Pencil className="h-4 w-4" /></Button></Link>
                        <Button variant="ghost" size="icon" onClick={() => setDelTarget(v)} aria-label="삭제"><Trash2 className="h-4 w-4 text-red-500" /></Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) setPreview(null); }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle className="sr-only">홍보영상 미리보기</DialogTitle></DialogHeader>
          {preview && (
            <div>
              <h3 className="mb-3 text-lg font-bold text-slate-800">{preview.title}</h3>
              <ResponsiveYouTubeEmbed embedUrl={getYouTubeEmbedUrl(preview.youtubeUrl)} title={preview.title} />
              {preview.description && <p className="mt-3 text-sm text-slate-600">{preview.description}</p>}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!delTarget} onOpenChange={(o) => { if (!o) setDelTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>이 홍보영상을 삭제하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription>삭제한 내용은 복구할 수 없습니다.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>취소</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} disabled={busy} className="bg-red-600 hover:bg-red-700">삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminPageShell>
  );
}