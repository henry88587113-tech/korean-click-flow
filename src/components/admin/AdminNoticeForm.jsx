import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Save } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AdminPageShell from "@/components/admin/AdminPageShell";
import NoticePreview from "@/components/admin/NoticePreview";
import ImageUrlListEditor from "@/components/notices/ImageUrlListEditor";
import YouTubePreview from "@/components/common/YouTubePreview";
import { isValidYouTubeUrl, getYouTubeEmbedUrl } from "@/lib/youtubeUtils";
import { isAllowedImageUrl } from "@/lib/validationUtils";
import { toLocalDateTimeInput, fromLocalDateTimeInput } from "@/lib/noticeUtils";

const CATEGORIES = ["공지", "대회 일정", "이벤트", "업데이트", "점검", "기타"];

export default function AdminNoticeForm({ mode = "new", noticeId }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const dirty = useRef(false);
  const [savedDraftId, setSavedDraftId] = useState(null);
  const [draftSaving, setDraftSaving] = useState(false);
  const effectiveId = mode === "edit" ? noticeId : savedDraftId;

  const [form, setForm] = useState({
    title: "", content: "", category: "공지",
    imageUrls: [""], youtubeUrl: "",
    isPinned: false, isPublished: false,
    publishAt: "", eventStartAt: "", eventEndAt: "",
  });

  const set = (k, v) => { dirty.current = true; setForm((f) => ({ ...f, [k]: v })); };

  useEffect(() => {
    if (mode !== "edit" || !noticeId) return;
    (async () => {
      try {
        const n = await base44.entities.Notice.get(noticeId);
        setForm({
          title: n.title || "",
          content: n.content || "",
          category: n.category || "공지",
          imageUrls: (n.imageUrls && n.imageUrls.length ? n.imageUrls : [""]),
          youtubeUrl: n.youtubeUrl || "",
          isPinned: !!n.isPinned,
          isPublished: !!n.isPublished,
          publishAt: toLocalDateTimeInput(n.publishAt),
          eventStartAt: toLocalDateTimeInput(n.eventStartAt),
          eventEndAt: toLocalDateTimeInput(n.eventEndAt),
        });
      } catch (e) {
        toast({ title: "불러오기 실패", description: e.message });
        navigate("/admin/notices");
      } finally { setLoading(false); }
    })();
  }, [mode, noticeId]);

  useEffect(() => {
    const handler = (e) => { if (dirty.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const trimmedImages = useMemo(
    () => (form.imageUrls || []).map((u) => (u || "").trim()).filter(Boolean),
    [form.imageUrls]
  );
  const imagesValid = trimmedImages.every((u) => isAllowedImageUrl(u)) && trimmedImages.length <= 10;
  const youtubeValid = !form.youtubeUrl || isValidYouTubeUrl(form.youtubeUrl);
  const canSave = form.title.trim() && form.content.trim() && form.category && imagesValid && youtubeValid && !saving;

  const buildPayload = () => ({
    title: form.title.trim(),
    content: form.content,
    category: form.category,
    imageUrls: trimmedImages,
    youtubeUrl: form.youtubeUrl.trim(),
    youtubeVideoId: "",
    embedUrl: form.youtubeUrl.trim() ? getYouTubeEmbedUrl(form.youtubeUrl) : "",
    isPublished: !!form.isPublished,
    isPinned: !!form.isPinned,
    publishAt: fromLocalDateTimeInput(form.publishAt) || "",
    eventStartAt: fromLocalDateTimeInput(form.eventStartAt) || "",
    eventEndAt: fromLocalDateTimeInput(form.eventEndAt) || "",
    updatedBy: user?.email || "admin",
  });

  const onDraftSave = async () => {
    if (!form.title.trim()) { toast({ title: "제목을 입력해 주세요." }); return; }
    setDraftSaving(true);
    try {
      const payload = { ...buildPayload(), status: "draft", isPublished: false };
      if (effectiveId) {
        await base44.entities.Notice.update(effectiveId, payload);
      } else {
        const created = await base44.entities.Notice.create(payload);
        if (created?.id) setSavedDraftId(created.id);
      }
      dirty.current = false;
      toast({ title: "임시저장되었습니다." });
    } catch (e) {
      toast({ title: "임시저장에 실패했습니다. 다시 시도해 주세요.", description: e.message });
    } finally { setDraftSaving(false); }
  };

  const onSave = async () => {
    if (!form.title.trim()) { toast({ title: "제목을 입력해 주세요." }); return; }
    if (!form.content.trim()) { toast({ title: "본문을 입력해 주세요." }); return; }
    if (!imagesValid) { toast({ title: "이미지를 불러올 수 있는 올바른 링크를 입력해 주세요." }); return; }
    if (form.youtubeUrl && !youtubeValid) { toast({ title: "올바른 YouTube 영상 링크를 입력해 주세요." }); return; }
    setSaving(true);
    try {
      const payload = { ...buildPayload(), status: "published" };
      if (effectiveId) {
        await base44.entities.Notice.update(effectiveId, payload);
        toast({ title: "공지사항이 수정되었습니다." });
      } else {
        await base44.entities.Notice.create(payload);
        toast({ title: "공지사항이 등록되었습니다." });
      }
      dirty.current = false;
      // 공개 완료 시 자동 '새 소식' 알림 생성(멱등·중복 방지). 실패해도 저장은 성공으로 처리.
      try {
        await base44.functions.invoke("ensureContentNotifications", {});
      } catch {
        // 알림 생성 실패는 저장 결과에 영향을 주지 않음
      }
      navigate("/admin/notices");
    } catch (e) {
      toast({ title: "저장 실패", description: e.message });
    } finally { setSaving(false); }
  };

  if (loading) {
    return <AdminPageShell title="공지사항 로딩 중"><div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">불러오는 중…</div></AdminPageShell>;
  }

  const preview = { ...form, embedUrl: form.youtubeUrl && youtubeValid ? getYouTubeEmbedUrl(form.youtubeUrl) : "" };

  return (
    <AdminPageShell
      title={mode === "edit" ? "공지사항 수정" : "공지사항 작성"}
      description="공지·대회 일정·이벤트를 작성합니다. 이미지 링크 최대 10개, YouTube 영상 1개를 추가할 수 있습니다."
      actions={<Link to="/admin/notices"><Button variant="outline"><ArrowLeft className="mr-1 h-4 w-4" /> 목록으로</Button></Link>}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="space-y-1.5">
            <Label htmlFor="n-title">제목 *</Label>
            <Input id="n-title" value={form.title} onChange={(e) => set("title", e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="n-cat">카테고리 *</Label>
            <Select value={form.category} onValueChange={(v) => set("category", v)}>
              <SelectTrigger id="n-cat"><SelectValue /></SelectTrigger>
              <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="n-content">본문 *</Label>
            <Textarea id="n-content" value={form.content} onChange={(e) => set("content", e.target.value)} rows={8} placeholder="줄바꿈이 그대로 표시됩니다." />
          </div>
          <div className="space-y-1.5">
            <Label>이미지 링크 (최대 10개)</Label>
            <ImageUrlListEditor value={form.imageUrls} onChange={(v) => set("imageUrls", v)} max={10} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="n-yt">YouTube 영상 링크 (선택, 최대 1개)</Label>
            <Input id="n-yt" value={form.youtubeUrl} onChange={(e) => set("youtubeUrl", e.target.value)} placeholder="https://www.youtube.com/watch?v=..." aria-invalid={!!(form.youtubeUrl && !youtubeValid)} />
            {form.youtubeUrl && !youtubeValid && <p className="text-xs text-red-600">올바른 YouTube 영상 링크를 입력해 주세요.</p>}
            {form.youtubeUrl && youtubeValid && <div className="mt-2"><YouTubePreview youtubeUrl={form.youtubeUrl} title={form.title} /></div>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="n-pubat">공개 예정 일시 (비워두면 즉시)</Label>
              <Input id="n-pubat" type="datetime-local" value={form.publishAt} onChange={(e) => set("publishAt", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="n-s">이벤트 시작 일시</Label>
              <Input id="n-s" type="datetime-local" value={form.eventStartAt} onChange={(e) => set("eventStartAt", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="n-e">이벤트 종료 일시</Label>
              <Input id="n-e" type="datetime-local" value={form.eventEndAt} onChange={(e) => set("eventEndAt", e.target.value)} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <Switch id="n-pin" checked={form.isPinned} onCheckedChange={(v) => set("isPinned", v)} />
              <Label htmlFor="n-pin" className="text-sm">상단 고정</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="n-pub" checked={form.isPublished} onCheckedChange={(v) => set("isPublished", v)} />
              <Label htmlFor="n-pub" className="text-sm">공개</Label>
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <Button onClick={onDraftSave} disabled={!form.title.trim() || draftSaving || saving} variant="outline"><Save className="mr-1 h-4 w-4" /> {draftSaving ? "임시저장 중…" : "임시저장"}</Button>
            <Button onClick={onSave} disabled={!canSave} className="bg-blue-600 hover:bg-blue-700"><Save className="mr-1 h-4 w-4" /> {saving ? "저장 중…" : "저장"}</Button>
          </div>
        </div>
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-700">미리보기</h3>
          <NoticePreview notice={preview} />
        </div>
      </div>
    </AdminPageShell>
  );
}