import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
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
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";
import { Shield, AlertTriangle, Loader2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import {
  LEVEL_LABELS,
  PREMIUM_LABELS,
  formatDate,
  formatDateTime,
} from "@/lib/memberUtils";

const LEVEL_OPTIONS = [
  { value: "beginner", label: "초급자" },
  { value: "intermediate", label: "중급자" },
  { value: "advanced", label: "고급자" },
];

const PREMIUM_OPTIONS = [
  { value: "free", label: "무료" },
  { value: "premium", label: "프리미엄" },
  { value: "expired", label: "만료" },
];

function toDateInput(isoStr) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export default function MemberStatusSection({ member, onSaved }) {
  const { user, status, statusCount } = member;
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [level, setLevel] = useState(status?.current_level || "beginner");
  const [premium, setPremium] = useState(status?.premium_status || "free");
  const [reason, setReason] = useState(status?.level_change_reason || "");
  const [premiumStart, setPremiumStart] = useState(toDateInput(status?.premium_started_at));
  const [premiumEnd, setPremiumEnd] = useState(toDateInput(status?.premium_expires_at));

  const isDuplicate = (statusCount ?? 0) >= 2;

  const handleStartEdit = () => {
    setLevel(status?.current_level || "beginner");
    setPremium(status?.premium_status || "free");
    setReason(status?.level_change_reason || "");
    setPremiumStart(toDateInput(status?.premium_started_at));
    setPremiumEnd(toDateInput(status?.premium_expires_at));
    setEditing(true);
  };

  const handleSave = async () => {
    if (saving || isDuplicate) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const startDate = premiumStart ? new Date(premiumStart).toISOString() : undefined;
      const endDate = premiumEnd ? new Date(premiumEnd).toISOString() : undefined;

      if ((statusCount ?? 0) === 0) {
        await base44.entities.UserAccountStatus.create({
          owner_user_id: user.id,
          current_level: level,
          premium_status: premium,
          schema_version: 1,
          level_updated_at: now,
          ...(reason && { level_change_reason: reason }),
          ...(startDate && { premium_started_at: startDate }),
          ...(endDate && { premium_expires_at: endDate }),
        });
      } else if ((statusCount ?? 0) === 1) {
        await base44.entities.UserAccountStatus.update(status.id, {
          current_level: level,
          premium_status: premium,
          level_updated_at: now,
          ...(reason && { level_change_reason: reason }),
          ...(startDate && { premium_started_at: startDate }),
          ...(endDate && { premium_expires_at: endDate }),
        });
      }

      toast({ title: "회원 상태가 저장되었습니다." });
      setEditing(false);
      setConfirmOpen(false);
      if (onSaved) await onSaved();
    } catch {
      toast({
        title: "회원 상태를 저장하지 못했습니다.",
        description: "잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-3 flex items-center gap-2">
        <Shield className="h-4 w-4 text-blue-600" />
        <h3 className="text-sm font-bold text-slate-700">회원 레벨·이용 상태</h3>
      </div>

      {isDuplicate && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs font-medium text-amber-800">
            회원 상태 기록이 중복되어 수정할 수 없습니다.
            <br />
            데이터 확인이 필요합니다.
          </p>
        </div>
      )}

      {!editing ? (
        <>
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
            <StatusItem label="현재 레벨" value={status?.current_level ? LEVEL_LABELS[status.current_level] || status.current_level : "확인 전"} />
            <StatusItem label="프리미엄 상태" value={status?.premium_status ? PREMIUM_LABELS[status.premium_status] || status.premium_status : "확인 전"} />
            <StatusItem label="프리미엄 시작일" value={formatDate(status?.premium_started_at)} />
            <StatusItem label="프리미엄 만료일" value={formatDate(status?.premium_expires_at)} />
            <StatusItem label="마지막 레벨 변경일" value={formatDateTime(status?.level_updated_at)} />
            <StatusItem label="레벨 변경 사유" value={status?.level_change_reason || "—"} />
          </dl>
          <Button
            onClick={handleStartEdit}
            disabled={isDuplicate}
            variant="outline"
            className="mt-4 h-11 w-full sm:w-auto"
          >
            회원 상태 수정
          </Button>
        </>
      ) : (
        <div className="space-y-4">
          <div>
            <Label className="text-xs font-medium text-slate-500">현재 레벨</Label>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger className="mt-1 h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEVEL_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs font-medium text-slate-500">프리미엄 상태</Label>
            <Select value={premium} onValueChange={setPremium}>
              <SelectTrigger className="mt-1 h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PREMIUM_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs font-medium text-slate-500">레벨 변경 사유</Label>
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="변경 사유 입력 (선택)"
              className="mt-1 h-11"
            />
          </div>

          <div>
            <Label className="text-xs font-medium text-slate-500">프리미엄 시작일</Label>
            <Input
              type="date"
              value={premiumStart}
              onChange={(e) => setPremiumStart(e.target.value)}
              className="mt-1 h-11"
            />
          </div>

          <div>
            <Label className="text-xs font-medium text-slate-500">프리미엄 만료일</Label>
            <Input
              type="date"
              value={premiumEnd}
              onChange={(e) => setPremiumEnd(e.target.value)}
              className="mt-1 h-11"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              onClick={() => setConfirmOpen(true)}
              disabled={saving || isDuplicate}
              className="h-11 flex-1"
            >
              저장
            </Button>
            <Button
              onClick={() => setEditing(false)}
              disabled={saving}
              variant="outline"
              className="h-11 flex-1"
            >
              취소
            </Button>
          </div>
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={(v) => { if (!saving) setConfirmOpen(v); }}>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>회원 상태 변경 확인</AlertDialogTitle>
            <AlertDialogDescription>
              다음 변경사항을 저장하시겠습니까?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <dl className="space-y-2 text-sm">
            <ConfirmRow label="회원 이름" value={user?.full_name || user?.email || "—"} />
            <ConfirmRow label="변경 전 레벨" value={status?.current_level ? LEVEL_LABELS[status.current_level] || status.current_level : "—"} />
            <ConfirmRow label="변경 후 레벨" value={LEVEL_LABELS[level] || level} />
            <ConfirmRow label="변경 전 프리미엄" value={status?.premium_status ? PREMIUM_LABELS[status.premium_status] || status.premium_status : "—"} />
            <ConfirmRow label="변경 후 프리미엄" value={PREMIUM_LABELS[premium] || premium} />
            <ConfirmRow label="프리미엄 만료일" value={premiumEnd || "—"} />
            <ConfirmRow label="레벨 변경 사유" value={reason || "—"} />
          </dl>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving} className="h-11">취소</AlertDialogCancel>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="h-11"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : "변경사항 저장"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function StatusItem({ label, value }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm font-medium text-slate-700">{value}</dd>
    </div>
  );
}

function ConfirmRow({ label, value }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className="break-words text-right font-medium text-slate-700">{value}</dd>
    </div>
  );
}