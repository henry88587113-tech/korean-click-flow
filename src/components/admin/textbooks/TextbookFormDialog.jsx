import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  adminCreateTextbook,
  adminUpdateTextbook,
} from "@/services/textbookService";

const SUBJECT_OPTIONS = [
  { value: "korean", label: "한국어" },
  { value: "english", label: "영어" },
  { value: "myanmar_korean", label: "미얀마 한국어" },
  { value: "other", label: "기타" },
];
const LEVEL_OPTIONS = [
  { value: "intro", label: "입문" },
  { value: "beginner", label: "초보" },
  { value: "elementary", label: "초급" },
  { value: "intermediate", label: "중급" },
  { value: "advanced", label: "고급" },
];
const BOOK_TYPE_OPTIONS = [
  { value: "main", label: "본교재" },
  { value: "appendix", label: "부록" },
  { value: "gamebook", label: "게임북" },
  { value: "speaking", label: "말하기 훈련" },
  { value: "topik", label: "TOPIK" },
];
const ACCESS_OPTIONS = [
  { value: "public", label: "공개" },
  { value: "member", label: "회원 전용" },
  { value: "premium", label: "Premium 전용" },
];
const VIEWER_TYPE_OPTIONS = [
  { value: "heyzine", label: "Heyzine (외부 뷰어)" },
  { value: "internal", label: "자체 뷰어 (준비 중)" },
];

const EMPTY_FORM = {
  slug: "",
  title: "",
  subtitle: "",
  subject: "korean",
  level: "beginner",
  level_label: "",
  book_type: "main",
  series_name: "",
  cover_image_url: "",
  viewer_type: "heyzine",
  external_embed_url: "",
  access_type: "public",
  description: "",
  page_count: "",
  sort_order: 0,
  is_published: false,
};

function toFormValues(item) {
  if (!item) return { ...EMPTY_FORM };
  return {
    slug: item.slug || "",
    title: item.title || "",
    subtitle: item.subtitle || "",
    subject: item.subject || "korean",
    level: item.level || "beginner",
    level_label: item.level_label || "",
    book_type: item.book_type || "main",
    series_name: item.series_name || "",
    cover_image_url: item.cover_image_url || "",
    viewer_type: item.viewer_type || "heyzine",
    external_embed_url: item.external_embed_url || "",
    access_type: item.access_type || "public",
    description: item.description || "",
    page_count: item.page_count ?? "",
    sort_order: item.sort_order ?? 0,
    is_published: !!item.is_published,
  };
}

export default function TextbookFormDialog({ open, onOpenChange, editing, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setForm(toFormValues(editing));
      setError("");
    }
  }, [open, editing]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!String(form.slug).trim()) return setError("슬러그를 입력하세요. (예: korean-a1-1)");
    if (!String(form.title).trim()) return setError("교재 제목을 입력하세요.");
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...form,
        page_count: form.page_count === "" ? undefined : Number(form.page_count),
        sort_order: Number(form.sort_order) || 0,
      };
      if (payload.page_count === undefined) delete payload.page_count;
      const resp = editing
        ? await adminUpdateTextbook(editing.id, payload)
        : await adminCreateTextbook(payload);
      if (!resp || resp.ok === false) {
        setError(
          resp?.error === "duplicate_slug"
            ? "이미 사용 중인 슬러그입니다."
            : resp?.error === "invalid_slug"
              ? "슬러그는 소문자 영숫자와 하이픈만 사용할 수 있습니다."
              : resp?.error || "저장에 실패했습니다."
        );
        return;
      }
      onSaved();
      onOpenChange(false);
    } catch {
      setError("저장에 실패했습니다. 잠시 후 다시 시도하세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "교재 수정" : "신규 교재 등록"}</DialogTitle>
          <DialogDescription>
            Heyzine URL과 표지 URL은 이곳에서만 입력하며, 사용자에게는 직접 노출되지 않습니다.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tb-slug">슬러그 (URL용, 필수)</Label>
              <Input id="tb-slug" value={form.slug} onChange={(e) => setField("slug", e.target.value)} placeholder="korean-a1-1" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-title">교재 제목 (필수)</Label>
              <Input id="tb-title" value={form.title} onChange={(e) => setField("title", e.target.value)} placeholder="한국어 초보 A1-1" required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-subtitle">부제</Label>
              <Input id="tb-subtitle" value={form.subtitle} onChange={(e) => setField("subtitle", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-series">시리즈명</Label>
              <Input id="tb-series" value={form.series_name} onChange={(e) => setField("series_name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>학습 언어</Label>
              <Select value={form.subject} onValueChange={(v) => setField("subject", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SUBJECT_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>레벨</Label>
              <Select value={form.level} onValueChange={(v) => setField("level", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LEVEL_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-level-label">세부 레벨 표시명</Label>
              <Input id="tb-level-label" value={form.level_label} onChange={(e) => setField("level_label", e.target.value)} placeholder="A1-1" />
            </div>
            <div className="space-y-1.5">
              <Label>교재 유형</Label>
              <Select value={form.book_type} onValueChange={(v) => setField("book_type", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {BOOK_TYPE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>접근 권한</Label>
              <Select value={form.access_type} onValueChange={(v) => setField("access_type", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ACCESS_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>뷰어 유형</Label>
              <Select value={form.viewer_type} onValueChange={(v) => setField("viewer_type", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {VIEWER_TYPE_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-cover">표지 이미지 URL</Label>
              <p className="text-xs text-slate-500">
                Heyzine URL을 입력하면 표지를 자동으로 가져옵니다. 자동으로 가져오지 못한 경우에만 직접 입력하세요.
              </p>
              <Input id="tb-cover" value={form.cover_image_url} onChange={(e) => setField("cover_image_url", e.target.value)} placeholder="https://..." />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-embed">Heyzine URL</Label>
              <Input id="tb-embed" value={form.external_embed_url} onChange={(e) => setField("external_embed_url", e.target.value)} placeholder="https://heyzine.com/..." />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-page-count">페이지 수</Label>
              <Input id="tb-page-count" type="number" min="0" value={form.page_count} onChange={(e) => setField("page_count", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tb-sort">정렬 순서</Label>
              <Input id="tb-sort" type="number" value={form.sort_order} onChange={(e) => setField("sort_order", e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tb-desc">설명</Label>
            <Textarea id="tb-desc" value={form.description} onChange={(e) => setField("description", e.target.value)} rows={3} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setField("is_published", e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600"
            />
            공개 (카탈로그 노출)
          </label>

          {error && <p className="text-sm font-medium text-red-600">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              취소
            </Button>
            <Button type="submit" disabled={saving} className="bg-blue-600 hover:bg-blue-700">
              {saving ? "저장 중…" : editing ? "수정 저장" : "등록"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}