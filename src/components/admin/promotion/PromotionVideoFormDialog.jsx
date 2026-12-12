import { useEffect, useState } from "react";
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
import YouTubePreview from "@/components/common/YouTubePreview";
import {
  isValidYouTubeUrl,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "@/lib/youtubeUtils";
import { PLACEMENTS, AUDIENCES, toLocalInput } from "@/lib/promotionVideoUtils";

const EMPTY = {
  title: "",
  description: "",
  youtubeUrl: "",
  thumbnailUrl: "",
  placement: "main_top",
  startAt: "",
  endAt: "",
  targetAudience: "all",
  linkUrl: "",
  sortOrder: 0,
  isPublished: false,
};

const selectCls =
  "h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function PromotionVideoFormDialog({ open, onOpenChange, onSaved, editing }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        title: editing.title || "",
        description: editing.description || "",
        youtubeUrl: editing.youtubeUrl || "",
        thumbnailUrl: editing.thumbnailUrl || "",
        placement: editing.placement || "main_top",
        startAt: toLocalInput(editing.startAt),
        endAt: toLocalInput(editing.endAt),
        targetAudience: editing.targetAudience || "all",
        linkUrl: editing.linkUrl || "",
        sortOrder: editing.sortOrder ?? 0,
        isPublished: !!editing.isPublished,
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, editing]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const youtubeValid = isValidYouTubeUrl(form.youtubeUrl);

  const buildPayload = (publish) => ({
    title: form.title.trim(),
    description: form.description.trim(),
    youtubeUrl: form.youtubeUrl.trim(),
    youtubeVideoId: "",
    embedUrl: getYouTubeEmbedUrl(form.youtubeUrl),
    thumbnailUrl: form.thumbnailUrl.trim() || getYouTubeThumbnailUrl(form.youtubeUrl),
    isPublished: publish ? true : false,
    status: publish ? "published" : "draft",
    sortOrder: Number(form.sortOrder) || 0,
    placement: form.placement,
    startAt: form.startAt ? new Date(form.startAt).toISOString() : "",
    endAt: form.endAt ? new Date(form.endAt).toISOString() : "",
    targetAudience: form.targetAudience,
    linkUrl: form.linkUrl.trim(),
    updatedBy: user?.email || "admin",
  });

  const save = async (publish) => {
    if (!form.title.trim()) {
      toast({ title: "영상 제목을 입력해 주세요." });
      return;
    }
    if (!isValidYouTubeUrl(form.youtubeUrl)) {
      toast({ title: "올바른 YouTube 영상 링크를 입력해 주세요." });
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload(publish);
      if (editing?.id) {
        await base44.entities.PromotionVideo.update(editing.id, payload);
      } else {
        await base44.entities.PromotionVideo.create(payload);
      }
      if (publish) {
        try {
          await base44.functions.invoke("ensureContentNotifications", {});
        } catch {
          // 알림 생성 실패는 저장 결과에 영향을 주지 않음
        }
      }
      toast({ title: publish ? "홍보영상이 저장되었습니다." : "임시저장되었습니다." });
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
          <DialogTitle>{editing ? "홍보영상 수정" : "새 영상 등록"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="pv-title">영상 제목 *</Label>
            <Input
              id="pv-title"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="예: 1분 만에 보는 말문클릭 학습 방법"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-url">YouTube 링크 *</Label>
            <Input
              id="pv-url"
              value={form.youtubeUrl}
              onChange={(e) => set("youtubeUrl", e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              aria-invalid={!youtubeValid}
            />
            {form.youtubeUrl && !youtubeValid && (
              <p className="text-xs text-red-600">올바른 YouTube 영상 링크를 입력해 주세요.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-desc">영상 설명 (선택)</Label>
            <Textarea
              id="pv-desc"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              rows={2}
              placeholder="영상 아래에 표시할 짧은 설명"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-thumb">썸네일 이미지 URL (선택)</Label>
            <Input
              id="pv-thumb"
              value={form.thumbnailUrl}
              onChange={(e) => set("thumbnailUrl", e.target.value)}
              placeholder="비워 두면 YouTube 기본 썸네일 자동 사용"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pv-placement">노출 위치 *</Label>
              <select
                id="pv-placement"
                className={selectCls + " w-full"}
                value={form.placement}
                onChange={(e) => set("placement", e.target.value)}
              >
                {PLACEMENTS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pv-audience">대상 회원 (선택)</Label>
              <select
                id="pv-audience"
                className={selectCls + " w-full"}
                value={form.targetAudience}
                onChange={(e) => set("targetAudience", e.target.value)}
              >
                {AUDIENCES.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-link">연결 페이지 URL (선택)</Label>
            <Input
              id="pv-link"
              value={form.linkUrl}
              onChange={(e) => set("linkUrl", e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pv-start">노출 시작일 (선택)</Label>
              <Input
                id="pv-start"
                type="datetime-local"
                value={form.startAt}
                onChange={(e) => set("startAt", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pv-end">노출 종료일 (선택)</Label>
              <Input
                id="pv-end"
                type="datetime-local"
                value={form.endAt}
                onChange={(e) => set("endAt", e.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pv-sort">우선순위 (작을수록 우선)</Label>
              <Input
                id="pv-sort"
                type="number"
                value={form.sortOrder}
                onChange={(e) => set("sortOrder", e.target.value)}
              />
            </div>
            <div className="flex items-center gap-3 pt-6">
              <Label htmlFor="pv-pub" className="text-sm">
                메인 페이지 공개
              </Label>
              <Switch
                id="pv-pub"
                checked={form.isPublished}
                onCheckedChange={(v) => set("isPublished", v)}
              />
            </div>
          </div>
          {youtubeValid && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h4 className="mb-3 text-base font-bold text-slate-800">
                {form.title || "제목 미입력"}
              </h4>
              <YouTubePreview youtubeUrl={form.youtubeUrl} title={form.title} />
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            취소
          </Button>
          <Button
            variant="outline"
            onClick={() => save(false)}
            disabled={saving || !form.title.trim()}
          >
            {saving ? "처리 중…" : "임시저장"}
          </Button>
          <Button
            onClick={() => save(true)}
            disabled={saving || !form.title.trim() || !youtubeValid}
            className="bg-blue-600 hover:bg-blue-700"
          >
            {saving ? "저장 중…" : "저장"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}