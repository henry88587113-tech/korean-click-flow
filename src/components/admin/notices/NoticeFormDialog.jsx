import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import ImageUrlListEditor from "@/components/notices/ImageUrlListEditor";
import YouTubePreview from "@/components/common/YouTubePreview";
import {
  isValidYouTubeUrl,
  getYouTubeEmbedUrl,
} from "@/lib/youtubeUtils";
import { isAllowedImageUrl } from "@/lib/validationUtils";
import {
  toLocalDateTimeInput,
  fromLocalDateTimeInput,
} from "@/lib/noticeUtils";
import { NOTICE_CATEGORIES } from "@/lib/noticeManagementUtils";

const EMPTY = {
  title: "",
  content: "",
  category: "공지",
  imageUrls: [""],
  youtubeUrl: "",
  isPinned: false,
  isPublished: false,
  publishAt: "",
  eventStartAt: "",
  eventEndAt: "",
};

const selectCls =
  "h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full";

export default function NoticeFormDialog({ open, onOpenChange, onSaved, editing }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [draftSaving, setDraftSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        title: editing.title || "",
        content: editing.content || "",
        category: NOTICE_CATEGORIES.includes(editing.category) ? editing.category : "공지",
        imageUrls:
          editing.imageUrls && editing.imageUrls.length ? editing.imageUrls : [""],
        youtubeUrl: editing.youtubeUrl || "",
        isPinned: !!editing.isPinned,
        isPublished: !!editing.isPublished,
        publishAt: toLocalDateTimeInput(editing.publishAt),
        eventStartAt: toLocalDateTimeInput(editing.eventStartAt),
        eventEndAt: toLocalDateTimeInput(editing.eventEndAt),
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, editing]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const trimmedImages = useMemo(
    () => (form.imageUrls || []).map((u) => (u || "").trim()).filter(Boolean),
    [form.imageUrls]
  );
  const imagesValid =
    trimmedImages.every((u) => isAllowedImageUrl(u)) && trimmedImages.length <= 10;
  const youtubeValid = !form.youtubeUrl || isValidYouTubeUrl(form.youtubeUrl);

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
    if (!form.title.trim()) {
      toast({ title: "제목을 입력해 주세요." });
      return;
    }
    setDraftSaving(true);
    try {
      const payload = { ...buildPayload(), status: "draft", isPublished: false };
      if (editing?.id) {
        await base44.entities.Notice.update(editing.id, payload);
      } else {
        await base44.entities.Notice.create(payload);
      }
      toast({ title: "임시저장되었습니다." });
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      toast({ title: "임시저장 실패", description: e.message });
    } finally {
      setDraftSaving(false);
    }
  };

  const onSave = async () => {
    if (!form.title.trim()) {
      toast({ title: "제목을 입력해 주세요." });
      return;
    }
    if (!form.content.trim()) {
      toast({ title: "본문을 입력해 주세요." });
      return;
    }
    if (!imagesValid) {
      toast({ title: "이미지를 불러올 수 있는 올바른 링크를 입력해 주세요." });
      return;
    }
    if (form.youtubeUrl && !youtubeValid) {
      toast({ title: "올바른 YouTube 영상 링크를 입력해 주세요." });
      return;
    }
    setSaving(true);
    try {
      const payload = { ...buildPayload(), status: "published" };
      if (editing?.id) {
        await base44.entities.Notice.update(editing.id, payload);
        toast({ title: "공지사항이 수정되었습니다." });
      } else {
        await base44.entities.Notice.create(payload);
        toast({ title: "공지사항이 등록되었습니다." });
      }
      try {
        await base44.functions.invoke("ensureContentNotifications", {});
      } catch {
        // 알림 생성 실패는 저장 결과에 영향을 주지 않음
      }
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      toast({ title: "저장 실패", description: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "공지사항 수정" : "새 공지 작성"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="n-title">제목 *</Label>
            <Input
              id="n-title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="n-cat">카테고리 *</Label>
              <select
                id="n-cat"
                className={selectCls}
                value={form.category}
                onChange={(e) => set("category", e.target.value)}
              >
                {NOTICE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="n-pubat">공개 예정 일시 (비워두면 즉시)</Label>
              <Input
                id="n-pubat"
                type="datetime-local"
                value={form.publishAt}
                onChange={(e) => set("publishAt", e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="n-content">본문 *</Label>
            <Textarea
              id="n-content"
              value={form.content}
              onChange={(e) => set("content", e.target.value)}
              rows={7}
              placeholder="줄바꿈이 그대로 표시됩니다."
            />
          </div>
          <div className="space-y-1.5">
            <Label>이미지 링크 (최대 10개)</Label>
            <ImageUrlListEditor
              value={form.imageUrls}
              onChange={(v) => set("imageUrls", v)}
              max={10}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="n-yt">YouTube 영상 링크 (선택, 최대 1개)</Label>
            <Input
              id="n-yt"
              value={form.youtubeUrl}
              onChange={(e) => set("youtubeUrl", e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              aria-invalid={!!(form.youtubeUrl && !youtubeValid)}
            />
            {form.youtubeUrl && !youtubeValid && (
              <p className="text-xs text-red-600">
                올바른 YouTube 영상 링크를 입력해 주세요.
              </p>
            )}
            {form.youtubeUrl && youtubeValid && (
              <div className="mt-2">
                <YouTubePreview youtubeUrl={form.youtubeUrl} title={form.title} />
              </div>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="n-s">이벤트 시작 일시</Label>
              <Input
                id="n-s"
                type="datetime-local"
                value={form.eventStartAt}
                onChange={(e) => set("eventStartAt", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="n-e">이벤트 종료 일시</Label>
              <Input
                id="n-e"
                type="datetime-local"
                value={form.eventEndAt}
                onChange={(e) => set("eventEndAt", e.target.value)}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-2">
              <Switch
                id="n-pin"
                checked={form.isPinned}
                onCheckedChange={(v) => set("isPinned", v)}
              />
              <Label htmlFor="n-pin" className="text-sm">
                상단 고정
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="n-pub"
                checked={form.isPublished}
                onCheckedChange={(v) => set("isPublished", v)}
              />
              <Label htmlFor="n-pub" className="text-sm">
                공개
              </Label>
            </div>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving || draftSaving}>
            취소
          </Button>
          <Button
            variant="outline"
            onClick={onDraftSave}
            disabled={!form.title.trim() || draftSaving || saving}
          >
            {draftSaving ? "임시저장 중…" : "임시저장"}
          </Button>
          <Button
            onClick={onSave}
            disabled={!form.title.trim() || !form.content.trim() || saving}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {saving ? "저장 중…" : "저장"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}