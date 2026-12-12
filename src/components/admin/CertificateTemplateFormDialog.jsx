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
import { Loader2, Upload } from "lucide-react";
import { DEFAULT_CERTIFICATE_COORDINATES } from "@/lib/certificateUtilsClient";

const selectCls =
  "h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 w-full";

const EMPTY = {
  name: "",
  courseName: "",
  language: "ko",
  orientation: "landscape",
  fileUrl: "",
  fileType: "",
  status: "draft",
  startAt: "",
  endAt: "",
  isDefault: false,
  minCompletedGames: 0,
  minScore: 0,
  minAccuracy: 0,
  minLearningDays: 0,
  minLearningSeconds: 0,
  minTotalQuestions: 0,
  requiredGameTypes: "",
  requiredLevelAssessment: false,
  examPassScore: 0,
  requireAdminApproval: false,
  coordinatesJson: "",
  adminNote: "",
};

function toLocalDateTimeInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fromLocalDateTimeInput(v) {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d.getTime())) return "";
  return d.toISOString();
}

export default function CertificateTemplateFormDialog({ open, onOpenChange, onSaved, editing }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setForm({
        name: editing.name || "",
        courseName: editing.courseName || "",
        language: editing.language || "ko",
        orientation: editing.orientation || "landscape",
        fileUrl: editing.fileUrl || "",
        fileType: editing.fileType || "",
        status: editing.status || "draft",
        startAt: toLocalDateTimeInput(editing.startAt),
        endAt: toLocalDateTimeInput(editing.endAt),
        isDefault: !!editing.isDefault,
        minCompletedGames: Number(editing.minCompletedGames) || 0,
        minScore: Number(editing.minScore) || 0,
        minAccuracy: Number(editing.minAccuracy) || 0,
        minLearningDays: Number(editing.minLearningDays) || 0,
        minLearningSeconds: Number(editing.minLearningSeconds) || 0,
        minTotalQuestions: Number(editing.minTotalQuestions) || 0,
        requiredGameTypes: Array.isArray(editing.requiredGameTypes) ? editing.requiredGameTypes.join(", ") : "",
        requiredLevelAssessment: !!editing.requiredLevelAssessment,
        examPassScore: Number(editing.examPassScore) || 0,
        requireAdminApproval: !!editing.requireAdminApproval,
        coordinatesJson: editing.coordinatesJson || "",
        adminNote: editing.adminNote || "",
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, editing]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const res = await base44.integrations.Core.UploadFile({ file: f });
      const url = res?.file_url || res?.data?.file_url;
      if (!url) throw new Error("no url");
      const type = (f.type || "").includes("pdf") ? "pdf" : (f.name.split(".").pop() || "").toLowerCase();
      set("fileUrl", url);
      set("fileType", type === "jpg" ? "jpg" : type === "jpeg" ? "jpeg" : type === "pdf" ? "pdf" : "png");
      toast({ title: "템플릿 파일이 업로드되었습니다." });
    } catch {
      toast({ title: "업로드 실패", variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const buildPayload = () => ({
    name: form.name.trim(),
    courseName: form.courseName.trim(),
    language: form.language,
    orientation: form.orientation,
    fileUrl: form.fileUrl,
    fileType: form.fileType || (form.fileUrl ? "png" : ""),
    status: form.status,
    startAt: fromLocalDateTimeInput(form.startAt) || "",
    endAt: fromLocalDateTimeInput(form.endAt) || "",
    isDefault: !!form.isDefault,
    minCompletedGames: Number(form.minCompletedGames) || 0,
    minScore: Number(form.minScore) || 0,
    minAccuracy: Number(form.minAccuracy) || 0,
    minLearningDays: Number(form.minLearningDays) || 0,
    minLearningSeconds: Number(form.minLearningSeconds) || 0,
    minTotalQuestions: Number(form.minTotalQuestions) || 0,
    requiredGameTypes: form.requiredGameTypes.split(",").map((s) => s.trim()).filter(Boolean),
    requiredLevelAssessment: !!form.requiredLevelAssessment,
    examPassScore: Number(form.examPassScore) || 0,
    requireAdminApproval: !!form.requireAdminApproval,
    coordinatesJson: form.coordinatesJson.trim(),
    adminNote: form.adminNote,
    uploadedBy: user?.email || "admin",
  });

  const onSave = async () => {
    if (!form.name.trim() || !form.courseName.trim()) {
      toast({ title: "템플릿 이름과 과정명을 입력해 주세요." });
      return;
    }
    if (form.status === "active" && !form.fileUrl) {
      toast({ title: "활성 템플릿은 파일 업로드가 필요합니다." });
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload();
      if (editing?.id) {
        await base44.entities.CertificateTemplate.update(editing.id, payload);
        toast({ title: "템플릿이 수정되었습니다." });
      } else {
        await base44.entities.CertificateTemplate.create(payload);
        toast({ title: "템플릿이 등록되었습니다." });
      }
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      toast({ title: "저장 실패", description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const fillDefaultCoords = () => {
    set("coordinatesJson", JSON.stringify(DEFAULT_CERTIFICATE_COORDINATES[form.orientation], null, 2));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "수료증 템플릿 수정" : "새 수료증 템플릿"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4 py-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>템플릿 이름 *</Label>
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>과정명 *</Label>
              <Input value={form.courseName} onChange={(e) => set("courseName", e.target.value)} />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>언어</Label>
              <select className={selectCls} value={form.language} onChange={(e) => set("language", e.target.value)}>
                <option value="ko">한국어</option>
                <option value="en">English</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>방향</Label>
              <select className={selectCls} value={form.orientation} onChange={(e) => set("orientation", e.target.value)}>
                <option value="landscape">가로</option>
                <option value="portrait">세로</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>상태</Label>
              <select className={selectCls} value={form.status} onChange={(e) => set("status", e.target.value)}>
                <option value="draft">초안</option>
                <option value="active">활성</option>
                <option value="archived">보관</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>템플릿 파일 (PNG/JPG/PDF)</Label>
            <input
              type="file"
              accept="image/png,image/jpeg,application/pdf"
              onChange={handleUpload}
              disabled={uploading}
              className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-white"
            />
            {form.fileUrl && (
              <p className="text-[11px] text-emerald-600 break-all">업로드됨: {form.fileUrl}</p>
            )}
            {form.fileUrl && form.fileType !== "pdf" && (
              <img src={form.fileUrl} alt="preview" className="mt-1 max-h-32 rounded-lg border border-slate-100" />
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>적용 시작일</Label>
              <Input type="datetime-local" value={form.startAt} onChange={(e) => set("startAt", e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>적용 종료일</Label>
              <Input type="datetime-local" value={form.endAt} onChange={(e) => set("endAt", e.target.value)} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
            <h4 className="mb-2 text-sm font-semibold text-slate-700">수료 발급 조건</h4>
            <div className="grid gap-3 sm:grid-cols-3">
              <NumField label="최소 완료 게임" value={form.minCompletedGames} onChange={(v) => set("minCompletedGames", v)} />
              <NumField label="최소 완료 문제" value={form.minTotalQuestions} onChange={(v) => set("minTotalQuestions", v)} />
              <NumField label="최소 정확도(%)" value={form.minAccuracy} onChange={(v) => set("minAccuracy", v)} />
              <NumField label="최소 학습일" value={form.minLearningDays} onChange={(v) => set("minLearningDays", v)} />
              <NumField label="최소 학습시간(초)" value={form.minLearningSeconds} onChange={(v) => set("minLearningSeconds", v)} />
              <NumField label="최소 점수" value={form.minScore} onChange={(v) => set("minScore", v)} />
              <NumField label="시험 합격 점수" value={form.examPassScore} onChange={(v) => set("examPassScore", v)} />
            </div>
            <div className="mt-3 space-y-1.5">
              <Label>필수 게임 유형(쉼표 구분)</Label>
              <Input value={form.requiredGameTypes} onChange={(e) => set("requiredGameTypes", e.target.value)} placeholder="typing, fill_blank, ..." />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-6">
              <SwitchRow id="rt-level" checked={form.requiredLevelAssessment} onChange={(v) => set("requiredLevelAssessment", v)} label="공식 레벨평가 완료 필요" />
              <SwitchRow id="rt-approve" checked={form.requireAdminApproval} onChange={(v) => set("requireAdminApproval", v)} label="관리자 승인 필요" />
              <SwitchRow id="rt-default" checked={form.isDefault} onChange={(v) => set("isDefault", v)} label="기본 템플릿" />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>합성 좌표(JSON, 선택)</Label>
              <Button type="button" variant="outline" size="sm" onClick={fillDefaultCoords}>
                기본 좌표 채우기
              </Button>
            </div>
            <Textarea
              rows={4}
              value={form.coordinatesJson}
              onChange={(e) => set("coordinatesJson", e.target.value)}
              placeholder="비워두면 방향에 따른 기본 좌표 사용. 정밀 편집은 데스크톱 권장."
              className="font-mono text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <Label>관리자 메모</Label>
            <Textarea rows={2} value={form.adminNote} onChange={(e) => set("adminNote", e.target.value)} />
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>취소</Button>
          <Button onClick={onSave} disabled={saving} className="bg-blue-600 hover:bg-blue-700">
            {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null} 저장
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NumField({ label, value, onChange }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input type="number" min={0} value={value} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </div>
  );
}
function SwitchRow({ id, checked, onChange, label }) {
  return (
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="text-sm font-normal">{label}</Label>
    </div>
  );
}