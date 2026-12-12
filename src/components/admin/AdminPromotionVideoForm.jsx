import { useEffect, useRef, useState } from "react";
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
import AdminPageShell from "@/components/admin/AdminPageShell";
import YouTubePreview from "@/components/common/YouTubePreview";
import { isValidYouTubeUrl, getYouTubeEmbedUrl, getYouTubeThumbnailUrl } from "@/lib/youtubeUtils";

export default function AdminPromotionVideoForm({ mode = "new", videoId }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const dirty = useRef(false);
  const [savedDraftId, setSavedDraftId] = useState(null);
  const [draftSaving, setDraftSaving] = useState(false);
  const effectiveId = mode === "edit" ? videoId : savedDraftId;

  const [form, setForm] = useState({
    title: "",
    description: "",
    youtubeUrl: "",
    thumbnailUrl: "",
    isPublished: false,
    sortOrder: 0,
  });

  const set = (k, v) => { dirty.current = true; setForm((f) => ({ ...f, [k]: v })); };

  useEffect(() => {
    if (mode !== "edit" || !videoId) return;
    (async () => {
      try {
        const v = await base44.entities.PromotionVideo.get(videoId);
        setForm({
          title: v.title || "",
          description: v.description || "",
          youtubeUrl: v.youtubeUrl || "",
          thumbnailUrl: v.thumbnailUrl || "",
          isPublished: !!v.isPublished,
          sortOrder: v.sortOrder ?? 0,
        });
      } catch (e) {
        toast({ title: "불러오기 실패", description: e.message });
        navigate("/admin/promotion-videos");
      } finally { setLoading(false); }
    })();
  }, [mode, videoId]);

  useEffect(() => {
    const handler = (e) => { if (dirty.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  const youtubeValid = isValidYouTubeUrl(form.youtubeUrl);
  const canSave = form.title.trim() && youtubeValid && !saving;

  const buildPayload = () => {
    const autoThumb = form.thumbnailUrl.trim() || getYouTubeThumbnailUrl(form.youtubeUrl);
    return {
      title: form.title.trim(),
      description: form.description.trim(),
      youtubeUrl: form.youtubeUrl.trim(),
      youtubeVideoId: "",
      embedUrl: getYouTubeEmbedUrl(form.youtubeUrl),
      thumbnailUrl: autoThumb,
      isPublished: !!form.isPublished,
      sortOrder: Number(form.sortOrder) || 0,
      updatedBy: user?.email || "admin",
    };
  };

  const onDraftSave = async () => {
    if (!form.title.trim()) { toast({ title: "영상 제목을 입력해 주세요." }); return; }
    setDraftSaving(true);
    try {
      const payload = { ...buildPayload(), status: "draft", isPublished: false };
      if (effectiveId) {
        await base44.entities.PromotionVideo.update(effectiveId, payload);
      } else {
        const created = await base44.entities.PromotionVideo.create(payload);
        if (created?.id) setSavedDraftId(created.id);
      }
      dirty.current = false;
      toast({ title: "임시저장되었습니다." });
    } catch (e) {
      toast({ title: "임시저장에 실패했습니다. 다시 시도해 주세요.", description: e.message });
    } finally { setDraftSaving(false); }
  };

  const onSave = async () => {
    if (!form.title.trim()) { toast({ title: "영상 제목을 입력해 주세요." }); return; }
    if (!youtubeValid) { toast({ title: "올바른 YouTube 영상 링크를 입력해 주세요." }); return; }
    setSaving(true);
    try {
      const payload = { ...buildPayload(), status: "published" };
      if (effectiveId) {
        await base44.entities.PromotionVideo.update(effectiveId, payload);
        toast({ title: "홍보영상이 저장되었습니다." });
      } else {
        await base44.entities.PromotionVideo.create(payload);
        toast({ title: "홍보영상이 저장되었습니다." });
      }
      dirty.current = false;
      // 공개 완료 시 자동 '새 소식' 알림 생성(멱등·중복 방지). 실패해도 저장은 성공으로 처리.
      try {
        await base44.functions.invoke("ensureContentNotifications", {});
      } catch {
        // 알림 생성 실패는 저장 결과에 영향을 주지 않음
      }
      navigate("/admin/promotion-videos");
    } catch (e) {
      toast({ title: "저장 실패", description: e.message });
    } finally { setSaving(false); }
  };

  if (loading) {
    return <AdminPageShell title="홍보영상 로딩 중"><div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">불러오는 중…</div></AdminPageShell>;
  }

  return (
    <AdminPageShell
      title={mode === "edit" ? "홍보영상 수정" : "홍보영상 등록"}
      description="YouTube 링크를 입력하면 메인 페이지에서 임베드 영상으로 표시됩니다."
      actions={
        <Link to="/admin/promotion-videos">
          <Button variant="outline"><ArrowLeft className="mr-1 h-4 w-4" /> 목록으로</Button>
        </Link>
      }
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="space-y-1.5">
            <Label htmlFor="pv-title">영상 제목 *</Label>
            <Input id="pv-title" value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="예: 1분 만에 보는 말문클릭 학습 방법" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-desc">영상 설명</Label>
            <Textarea id="pv-desc" value={form.description} onChange={(e) => set("description", e.target.value)} rows={3} placeholder="영상 아래에 표시할 짧은 설명" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-url">YouTube 링크 *</Label>
            <Input id="pv-url" value={form.youtubeUrl} onChange={(e) => set("youtubeUrl", e.target.value)} placeholder="https://www.youtube.com/watch?v=..." aria-invalid={!youtubeValid} />
            {form.youtubeUrl && !youtubeValid && <p className="text-xs text-red-600">올바른 YouTube 영상 링크를 입력해 주세요.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-thumb">썸네일 이미지 URL (선택)</Label>
            <Input id="pv-thumb" value={form.thumbnailUrl} onChange={(e) => set("thumbnailUrl", e.target.value)} placeholder="비워 두면 YouTube 기본 썸네일 자동 사용" />
          </div>
          <div className="flex items-center gap-3">
            <Label htmlFor="pv-pub" className="text-sm">메인 페이지 공개</Label>
            <Switch id="pv-pub" checked={form.isPublished} onCheckedChange={(v) => set("isPublished", v)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pv-sort">정렬 순서 (작을수록 우선)</Label>
            <Input id="pv-sort" type="number" value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} />
          </div>
          <div className="flex gap-2 pt-2">
            <Button onClick={onDraftSave} disabled={!form.title.trim() || draftSaving || saving} variant="outline"><Save className="mr-1 h-4 w-4" /> {draftSaving ? "임시저장 중…" : "임시저장"}</Button>
            <Button onClick={onSave} disabled={!canSave} className="bg-blue-600 hover:bg-blue-700"><Save className="mr-1 h-4 w-4" /> {saving ? "저장 중…" : "저장"}</Button>
          </div>
        </div>
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-700">미리보기</h3>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h4 className="mb-3 text-lg font-bold text-slate-800">{form.title || "제목 미입력"}</h4>
            {youtubeValid ? (
              <YouTubePreview youtubeUrl={form.youtubeUrl} title={form.title} />
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-2xl bg-slate-100 text-sm text-slate-400">유효한 YouTube 링크를 입력하면 미리보기가 표시됩니다.</div>
            )}
            {form.description && <p className="mt-3 text-sm text-slate-600">{form.description}</p>}
          </div>
        </div>
      </div>
    </AdminPageShell>
  );
}