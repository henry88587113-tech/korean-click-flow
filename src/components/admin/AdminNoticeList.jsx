import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Pencil, Trash2, Search, Pin } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import AdminPageShell from "@/components/admin/AdminPageShell";
import { sortNotices, formatDate, formatDateRange } from "@/lib/noticeUtils";

const CATEGORIES = ["전체", "공지", "대회 일정", "이벤트", "업데이트", "점검", "기타"];

export default function AdminNoticeList() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cat, setCat] = useState("전체");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState("created");
  const [delTarget, setDelTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await base44.entities.Notice.filter({}, "-created_date", 200);
      setItems(list || []);
    } catch (e) {
      toast({ title: "목록을 불러오지 못했습니다", description: e.message });
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    let arr = items;
    if (cat !== "전체") arr = arr.filter((n) => n.category === cat);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      arr = arr.filter((n) => (n.title || "").toLowerCase().includes(q));
    }
    if (sortBy === "publish") {
      arr = sortNotices(arr);
    } else {
      arr = [...arr].sort((a, b) => (new Date(b.created_date || 0).getTime() - new Date(a.created_date || 0).getTime()));
    }
    return arr;
  }, [items, cat, query, sortBy]);

  const toggle = async (n, field, label) => {
    setBusy(true);
    try {
      await base44.entities.Notice.update(n.id, { [field]: !n[field] });
      toast({ title: `${label} ${n[field] ? "해제" : "적용"}했습니다` });
      await load();
    } catch (e) { toast({ title: "전환 실패", description: e.message }); }
    finally { setBusy(false); }
  };

  const doDelete = async () => {
    if (!delTarget) return;
    setBusy(true);
    try {
      await base44.entities.Notice.delete(delTarget.id);
      toast({ title: "공지사항이 삭제되었습니다." });
      setDelTarget(null);
      await load();
    } catch (e) { toast({ title: "삭제 실패", description: e.message }); }
    finally { setBusy(false); }
  };

  return (
    <AdminPageShell
      title="공지사항 관리"
      description="공지·대회 일정·이벤트를 작성·수정·삭제하고 공개를 관리합니다."
      actions={
        <Link to="/admin/notices/new">
          <Button className="bg-blue-600 hover:bg-blue-700"><Plus className="mr-1 h-4 w-4" /> 새 공지 작성</Button>
        </Link>
      }
    >
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center">
        <div className="relative md:w-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="제목 검색" className="pl-9" aria-label="제목 검색" />
        </div>
        <Select value={cat} onValueChange={setCat}>
          <SelectTrigger className="md:w-44" aria-label="카테고리 필터"><SelectValue /></SelectTrigger>
          <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={sortBy} onValueChange={setSortBy}>
          <SelectTrigger className="md:w-44" aria-label="정렬 기준"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="created">작성일순</SelectItem>
            <SelectItem value="publish">공개일순</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">불러오는 중…</div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-500">조건에 맞는 공지사항이 없습니다.</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-3 py-3">고정</th>
                <th className="px-3 py-3">카테고리</th>
                <th className="px-3 py-3">제목</th>
                <th className="px-3 py-3">공개</th>
                <th className="px-3 py-3">공개예정일</th>
                <th className="px-3 py-3">이벤트 기간</th>
                <th className="px-3 py-3">조회수</th>
                <th className="px-3 py-3">작성일</th>
                <th className="px-3 py-3 text-right">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((n) => (
                <tr key={n.id} className="align-middle">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-1">
                      <Switch checked={!!n.isPinned} disabled={busy} onCheckedChange={() => toggle(n, "isPinned", "고정")} aria-label={`${n.title} 고정 여부`} />
                      {n.isPinned && <Pin className="h-3 w-3 text-amber-500" />}
                    </div>
                  </td>
                  <td className="px-3 py-3"><Badge className="" variant="secondary">{n.category}</Badge></td>
                  <td className="px-3 py-3 font-medium text-slate-800">
                  <div className="flex items-center gap-2">
                    <span>{n.title}</span>
                    {n.status === "draft" && <Badge variant="secondary" className="bg-amber-100 text-amber-700">임시저장</Badge>}
                  </div>
                </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <Switch checked={!!n.isPublished} disabled={busy} onCheckedChange={() => toggle(n, "isPublished", "공개")} aria-label={`${n.title} 공개 여부`} />
                      <Badge className="" variant={n.isPublished ? "default" : "secondary"}>{n.isPublished ? "공개" : "비공개"}</Badge>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500">{formatDate(n.publishAt) || "즉시"}</td>
                  <td className="px-3 py-3 text-xs text-slate-500">{formatDateRange(n.eventStartAt, n.eventEndAt) || "—"}</td>
                  <td className="px-3 py-3 text-xs text-slate-500">{n.viewCount || 0}</td>
                  <td className="px-3 py-3 text-xs text-slate-500">{formatDate(n.created_date)}</td>
                  <td className="px-3 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Link to={`/admin/notices/${n.id}/edit`}><Button variant="ghost" size="icon" aria-label="수정"><Pencil className="h-4 w-4" /></Button></Link>
                      <Button variant="ghost" size="icon" onClick={() => setDelTarget(n)} aria-label="삭제"><Trash2 className="h-4 w-4 text-red-500" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AlertDialog open={!!delTarget} onOpenChange={(o) => { if (!o) setDelTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>이 공지사항을 삭제하시겠습니까?</AlertDialogTitle>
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