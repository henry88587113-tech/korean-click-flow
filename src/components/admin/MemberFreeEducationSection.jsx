import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GraduationCap, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { formatDateTime } from "@/lib/memberUtils";

/**
 * 관리자 전용: 회원 상세 내 무료 교육 학생 승인 토글.
 * - 승인 여부(free_education_student)와 승인 일시(approved_at)는 member.status(UserAccountStatus)에서 읽는다.
 * - 관리자 메모(note)와 승인자(approved_by)는 FreeEducationAdminNote(관리자 전용 Entity)에서 별도 조회한다.
 * - toggleFreeEducationStudent Backend가 두 Entity를 함께 갱신한다.
 */
export default function MemberFreeEducationSection({ member, onSaved }) {
  const status = member.status;
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(!!status?.free_education_student);
  const [note, setNote] = useState("");
  const [adminMeta, setAdminMeta] = useState({ approvedBy: null, approvedAt: null });
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setEnabled(!!status?.free_education_student);
  }, [status?.id, status?.free_education_student]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoaded(false);
      try {
        const res = await base44.entities.FreeEducationAdminNote.filter({
          owner_user_id: member.user.id,
        });
        const arr = Array.isArray(res) ? res : [];
        const rec = arr.length ? arr[0] : null;
        if (cancelled) return;
        setNote(rec?.note || "");
        setAdminMeta({
          approvedBy: rec?.approved_by || null,
          approvedAt: rec?.approved_at || null,
        });
      } catch (e) {
        if (!cancelled) setNote("");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [member.user.id]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await base44.functions.invoke("toggleFreeEducationStudent", {
        owner_user_id: member.user.id,
        enable: enabled,
        note,
      });
      if (res?.data?.error) throw new Error(res.data.error);
      toast({
        title: enabled
          ? "무료 교육 학생으로 승인되었습니다."
          : "무료 교육 학생 승인이 해제되었습니다.",
      });
      if (onSaved) await onSaved();
    } catch (e) {
      toast({ title: "저장하지 못했습니다.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center gap-2">
        <GraduationCap className="h-4 w-4 text-blue-600" />
        <h3 className="text-sm font-bold text-slate-700">무료 교육 학생 승인</h3>
        {enabled && (
          <Badge className="bg-emerald-50 text-emerald-600 border-emerald-200">승인됨</Badge>
        )}
      </div>

      <div className="flex items-center justify-between rounded-lg bg-white p-3">
        <Label className="text-sm text-slate-600">무료 교육 학생 승인</Label>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </div>

      <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <DetailItem label="승인일(학생 노출)" value={formatDateTime(status?.free_education_approved_at)} />
        <DetailItem
          label="승인자(관리자 전용)"
          value={adminMeta.approvedBy ? "관리자" : "—"}
        />
      </dl>

      <div className="mt-3">
        <Label className="text-xs text-slate-500">관리자 메모 (학생 비공개)</Label>
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="mt-1 h-11"
          placeholder={loaded ? "메모 (선택)" : "불러오는 중..."}
          disabled={!loaded}
        />
      </div>

      <Button
        onClick={handleSave}
        disabled={saving || !loaded}
        className="mt-3 h-11 w-full sm:w-auto"
      >
        {saving ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : null}
        저장
      </Button>
    </section>
  );
}

function DetailItem({ label, value }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-slate-700">{value}</dd>
    </div>
  );
}