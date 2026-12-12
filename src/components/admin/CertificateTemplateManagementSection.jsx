import { useEffect, useMemo, useState } from "react";
import { Plus, RefreshCw, Award, Pencil, Trash2, Star, Wand2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { isTemplateUsable } from "@/lib/certificateUtilsClient";
import CertificateTemplateFormDialog from "@/components/admin/CertificateTemplateFormDialog";
import SampleCertificateGenerator from "@/components/admin/SampleCertificateGenerator";

const STATUS_META = {
  draft: { label: "초안", cls: "bg-slate-100 text-slate-500 border-slate-200" },
  active: { label: "활성", cls: "bg-emerald-50 text-emerald-600 border-emerald-200" },
  archived: { label: "보관", cls: "bg-slate-100 text-slate-500 border-slate-200" },
};

export default function CertificateTemplateManagementSection() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [delTarget, setDelTarget] = useState(null);
  const [sampleOpen, setSampleOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [list, recs] = await Promise.all([
        base44.entities.CertificateTemplate.filter({}, "-created_date", 200),
        base44.entities.CertificateRecord.filter({}, "-created_date", 200),
      ]);
      setItems(Array.isArray(list) ? list : []);
      setRecords(Array.isArray(recs) ? recs : []);
    } catch (e) {
      toast({ title: "목록을 불러오지 못했습니다", description: e.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const kpi = useMemo(() => {
    const active = items.filter((t) => t.status === "active").length;
    const draft = items.filter((t) => t.status === "draft").length;
    const archived = items.filter((t) => t.status === "archived").length;
    const defaults = items.filter((t) => t.isDefault).length;
    const noFile = items.filter((t) => t.status === "active" && !t.fileUrl).length;
    const issued = records.filter((r) => r.status === "active").length;
    const revoked = records.filter((r) => r.status === "revoked").length;
    return { total: items.length, active, draft, archived, defaults, noFile, issued, revoked };
  }, [items, records]);

  const onEdit = (t) => { setEditing(t); setFormOpen(true); };
  const onNew = () => { setEditing(null); setFormOpen(true); };
  const onDelete = async () => {
    if (!delTarget) return;
    try {
      await base44.entities.CertificateTemplate.delete(delTarget.id);
      toast({ title: "템플릿이 삭제되었습니다." });
      setDelTarget(null);
      await load();
    } catch (e) {
      toast({ title: "삭제 실패", description: e.message });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">수료증 템플릿 관리</h2>
          <p className="mt-1 text-sm text-slate-500">
            과정별 수료증 템플릿을 등록하고 발급 조건·합성 좌표를 설정합니다. 템플릿 파일이 없는 과정은 자동 발급되지 않습니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSampleOpen(true)} className="rounded-xl">
            <Wand2 className="mr-1.5 h-4 w-4" /> 샘플 수료증 만들기
          </Button>
          <Button variant="outline" onClick={load} disabled={loading} className="rounded-xl">
            <RefreshCw className="mr-1.5 h-4 w-4" /> 새로고침
          </Button>
          <Button onClick={onNew} className="rounded-xl bg-blue-600 text-white hover:bg-blue-700">
            <Plus className="mr-1.5 h-4 w-4" /> 템플릿 등록
          </Button>
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="전체 템플릿" value={kpi.total} />
        <Kpi label="활성" value={kpi.active} accent="emerald" />
        <Kpi label="초안" value={kpi.draft} />
        <Kpi label="보관" value={kpi.archived} />
        <Kpi label="기본 템플릿" value={kpi.defaults} accent="blue" />
        <Kpi label="파일 없는 활성" value={kpi.noFile} accent="amber" />
        <Kpi label="발급된 수료증" value={kpi.issued} accent="emerald" />
        <Kpi label="취소된 수료증" value={kpi.revoked} accent="red" />
      </div>

      {kpi.noFile > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
          파일이 없는 활성 템플릿 {kpi.noFile}건이 있습니다. 템플릿 파일이 없으면 학생 발급이 금지됩니다.
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12 text-sm text-slate-400">불러오는 중…</div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-10 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
            <Award className="h-6 w-6 text-slate-400" />
          </div>
          <p className="text-sm font-medium text-slate-700">등록된 수료증 템플릿이 없습니다.</p>
          <p className="mt-1 text-xs text-slate-500">템플릿을 등록하면 학생에게 수료증 발급이 활성화됩니다.</p>
          <Button onClick={onNew} className="mt-4 rounded-xl bg-blue-600 text-white hover:bg-blue-700">
            <Plus className="mr-1.5 h-4 w-4" /> 템플릿 등록하기
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((t) => {
            const meta = STATUS_META[t.status] || STATUS_META.draft;
            const usable = isTemplateUsable(t);
            const issuedCount = records.filter((r) => r.template_id === t.id && r.status === "active").length;
            return (
              <div key={t.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4">
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-slate-800">{t.courseName}</h3>
                    <p className="truncate text-xs text-slate-500">{t.name}</p>
                  </div>
                  <Badge variant="outline" className={meta.cls}>{meta.label}</Badge>
                </div>
                <div className="mb-2 flex flex-wrap gap-1">
                  <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200">{t.language?.toUpperCase()}</Badge>
                  <Badge variant="outline" className="bg-slate-50 text-slate-500 border-slate-200">{t.orientation === "portrait" ? "세로" : "가로"}</Badge>
                  {t.isDefault && (
                    <Badge variant="outline" className="bg-blue-50 text-blue-600 border-blue-200">
                      <Star className="mr-0.5 h-3 w-3" /> 기본
                    </Badge>
                  )}
                  {t.requireAdminApproval && (
                    <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200">승인형</Badge>
                  )}
                </div>
                {t.fileUrl ? (
                  <img src={t.fileUrl} alt={t.courseName} className="mb-2 max-h-32 w-full rounded-lg border border-slate-100 object-contain" />
                ) : (
                  <div className="mb-2 rounded-lg bg-slate-50 p-3 text-center text-xs text-slate-400">파일 없음</div>
                )}
                <div className="mb-2 text-xs text-slate-500">
                  발급 {issuedCount}건 · {usable ? "발급 가능" : "발급 불가"}
                </div>
                <div className="mt-auto flex gap-2">
                  <Button size="sm" variant="outline" className="h-9 min-h-[44px] flex-1" onClick={() => onEdit(t)}>
                    <Pencil className="mr-1 h-4 w-4" /> 수정
                  </Button>
                  <Button size="sm" variant="outline" className="h-9 min-h-[44px]" onClick={() => setDelTarget(t)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SampleCertificateGenerator open={sampleOpen} onOpenChange={setSampleOpen} onSaved={load} />

      <CertificateTemplateFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        onSaved={load}
        editing={editing}
      />

      <AlertDialog open={!!delTarget} onOpenChange={(o) => { if (!o) setDelTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>이 템플릿을 삭제하시겠습니까?</AlertDialogTitle>
            <AlertDialogDescription>
              이미 발급된 수료증 기록은 유지됩니다. 템플릿 삭제 후에는 해당 과정의 신규 발급이 불가능합니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>취소</AlertDialogCancel>
            <AlertDialogAction onClick={onDelete} className="bg-red-600 hover:bg-red-700">삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Kpi({ label, value, accent }) {
  const cls = accent === "emerald" ? "text-emerald-600"
    : accent === "blue" ? "text-blue-600"
    : accent === "amber" ? "text-amber-600"
    : accent === "red" ? "text-red-600"
    : "text-slate-800";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${cls}`}>{value}</div>
    </div>
  );
}