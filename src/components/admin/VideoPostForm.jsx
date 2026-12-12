import React, { useEffect, useMemo, useState } from "react";
import { Play } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TV_CATEGORIES, getCategoryLabelKo } from "@/lib/tvCategories";
import { parseYouTubeUrl } from "@/lib/youtube";
import useTvAutoThumbnail from "@/hooks/useTvAutoThumbnail";

// 관리자 영상 등록/수정 form (기존 Admin UI와 동일한 한국어 고정 UI).
// - YouTube URL 입력 즉시 영상 ID 추출 + 썸네일/영상 미리보기
// - 저장 payload에는 youtube_url / youtube_video_id만 담기고 iframe·HTML은 절대 저장되지 않는다.

const emptyForm = {
  category: "",
  title: "",
  youtube_url: "",
  description: "",
  custom_thumbnail_url: "",
  is_published: false,
  sort_order: 0,
};

export default function VideoPostForm({ open, onOpenChange, initialVideo, onSubmit, submitting }) {
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});

  const editing = !!initialVideo?.id;
  const parsedId = useMemo(() => parseYouTubeUrl(form.youtube_url), [form.youtube_url]);

  useEffect(() => {
    if (open) {
      setForm(
        initialVideo?.id
          ? {
              category: initialVideo.category || "",
              title: initialVideo.title || "",
              youtube_url: initialVideo.youtube_url || "",
              description: initialVideo.description || "",
              custom_thumbnail_url: initialVideo.custom_thumbnail_url || "",
              is_published: !!initialVideo.is_published,
              sort_order: Number(initialVideo.sort_order) || 0,
            }
          : emptyForm
      );
      setErrors({});
    }
  }, [open, initialVideo]);

  // 커스텀 썸네일 최우선, 없으면 hqdefault 기본 표시 (maxres는 확인되면 업그레이드)
  const { src: thumbSrc, handleError: handleThumbError } = useTvAutoThumbnail(
    form.custom_thumbnail_url || undefined,
    parsedId
  );

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!form.category) next.category = "카테고리를 선택해 주세요.";
    if (!form.title.trim()) next.title = "제목을 입력해 주세요.";
    if (!form.youtube_url.trim()) next.youtube_url = "YouTube 링크를 입력해 주세요.";
    else if (!parsedId) next.youtube_url = "올바른 YouTube 링크를 입력해 주세요.";
    if (form.custom_thumbnail_url.trim() && !/^https?:\/\//i.test(form.custom_thumbnail_url.trim())) {
      next.custom_thumbnail_url = "올바른 이미지 URL을 입력해 주세요.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    onSubmit({
      category: form.category,
      title: form.title.trim(),
      youtube_url: form.youtube_url.trim(),
      description: form.description.trim(),
      custom_thumbnail_url: form.custom_thumbnail_url.trim() || null,
      is_published: form.is_published,
      sort_order: Number(form.sort_order) || 0,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-slate-800">
            {editing ? "영상 수정" : "새 영상 등록"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* 카테고리 */}
          <div>
            <Label htmlFor="video-post-category" className="text-sm font-semibold text-slate-700">
              카테고리
            </Label>
            <div className="mt-1.5">
              <Select
                value={form.category}
                onValueChange={(v) => setField("category", v)}
              >
                <SelectTrigger id="video-post-category" className="rounded-xl">
                  <SelectValue placeholder="카테고리 선택" />
                </SelectTrigger>
                <SelectContent>
                  {TV_CATEGORIES.map((c) => (
                    <SelectItem key={c.key} value={c.key}>
                      {getCategoryLabelKo(c.key)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {errors.category && <p className="mt-1 text-xs font-semibold text-red-600">{errors.category}</p>}
          </div>

          {/* 제목 */}
          <div>
            <Label htmlFor="video-post-title" className="text-sm font-semibold text-slate-700">
              제목
            </Label>
            <Input
              id="video-post-title"
              value={form.title}
              onChange={(e) => setField("title", e.target.value)}
              placeholder="영상 제목"
              className="mt-1.5 rounded-xl"
              maxLength={200}
            />
            {errors.title && <p className="mt-1 text-xs font-semibold text-red-600">{errors.title}</p>}
          </div>

          {/* YouTube URL */}
          <div>
            <Label htmlFor="video-post-url" className="text-sm font-semibold text-slate-700">
              YouTube URL
            </Label>
            <Input
              id="video-post-url"
              value={form.youtube_url}
              onChange={(e) => setField("youtube_url", e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="mt-1.5 rounded-xl"
              inputMode="url"
            />
            {errors.youtube_url && (
              <p className="mt-1 text-xs font-semibold text-red-600">{errors.youtube_url}</p>
            )}
            {!errors.youtube_url && parsedId && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                <span className="font-semibold text-slate-600">영상 ID:</span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{parsedId}</span>
                <span className="text-slate-400">(썸네일이 자동 생성됩니다)</span>
              </div>
            )}
          </div>

          {/* 썸네일 / 영상 미리보기 */}
          {parsedId && thumbSrc && (
            <div className="overflow-hidden rounded-xl border border-slate-100 bg-slate-50 p-3">
              <img
                src={thumbSrc}
                onError={handleThumbError}
                alt="영상 썸네일 미리보기"
                className="aspect-video w-full rounded-lg object-cover"
              />
            </div>
          )}

          {/* 설명 */}
          <div>
            <Label htmlFor="video-post-description" className="text-sm font-semibold text-slate-700">
              설명
            </Label>
            <textarea
              id="video-post-description"
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="영상 설명 (선택)"
              rows={3}
              maxLength={2000}
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
          </div>

          {/* 커스텀 썸네일 URL */}
          <div>
            <Label htmlFor="video-post-thumb" className="text-sm font-semibold text-slate-700">
              커스텀 썸네일 URL (선택)
            </Label>
            <Input
              id="video-post-thumb"
              value={form.custom_thumbnail_url}
              onChange={(e) => setField("custom_thumbnail_url", e.target.value)}
              placeholder="https://..."
              className="mt-1.5 rounded-xl"
              inputMode="url"
            />
            {errors.custom_thumbnail_url && (
              <p className="mt-1 text-xs font-semibold text-red-600">{errors.custom_thumbnail_url}</p>
            )}
          </div>

          {/* 공개 여부 */}
          <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
            <div>
              <Label htmlFor="video-post-published" className="text-sm font-semibold text-slate-700">
                공개 여부
              </Label>
              <p className="mt-0.5 text-xs text-slate-400">
                {form.is_published ? "공개 — /tv 목록에 표시됩니다" : "비공개 — 관리자에게만 보입니다"}
              </p>
            </div>
            <Switch
              id="video-post-published"
              checked={form.is_published}
              onCheckedChange={(v) => setField("is_published", v)}
            />
          </div>

          {/* 정렬 순서 */}
          <div>
            <Label htmlFor="video-post-sort" className="text-sm font-semibold text-slate-700">
              정렬 순서
            </Label>
            <Input
              id="video-post-sort"
              type="number"
              min={0}
              value={form.sort_order}
              onChange={(e) => setField("sort_order", Number(e.target.value))}
              className="mt-1.5 rounded-xl"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            취소
          </Button>
          <Button
            type="button"
            className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? "저장 중..." : "저장"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}