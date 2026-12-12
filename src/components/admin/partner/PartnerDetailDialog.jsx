import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Copy, Check } from "lucide-react";
import { buildPartnerLink } from "@/services/partnerService";

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? "—"
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function Row({ label, value, mono }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-xs text-slate-500">{label}</span>
      <span className={`text-right text-sm text-slate-800 ${mono ? "font-mono" : ""} break-all`}>{value || "—"}</span>
    </div>
  );
}

/**
 * 승인된 Student Partner 상세정보 Dialog.
 * 링크관리 탭의 "상세보기"와 승인 팝업의 "파트너 상세보기"에서 공통 사용.
 */
export default function PartnerDetailDialog({ open, onOpenChange, partner }) {
  const [copied, setCopied] = useState(false);
  if (!partner) return null;

  const code = partner.partner_code || "";
  const link = code ? buildPartnerLink(code) : "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>파트너 상세정보</DialogTitle>
          <DialogDescription>승인된 Student Partner 정보</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Row label="파트너명" value={partner.applicant_name || "(이름 없음)"} />
          <Row label="이메일" value={partner.applicant_email} />
          <Row label="국가" value={partner.country_name || partner.country_code} />
          <Row label="Partner Code" value={code} mono />
          <Row label="활성상태" value={partner.partner_status === "active" ? "활성" : "정지"} />
          <Row label="클릭수" value={Number(partner.total_clicks || 0).toLocaleString()} />
          <Row label="실제 추천회원수" value={Number(partner.real_referral_count ?? partner.total_signups ?? 0).toLocaleString()} />
          <Row label="수수료(원)" value={Number(partner.commission_rate || 0).toLocaleString()} />
          <Row label="승인일" value={formatDate(partner.approved_at)} />
          <div>
            <p className="text-xs text-slate-500">추천 링크</p>
            <code className="mt-1 block break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">{link}</code>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={handleCopy} disabled={!link}>
            {copied ? <Check className="mr-1 h-4 w-4 text-emerald-500" /> : <Copy className="mr-1 h-4 w-4" />}
            링크 복사
          </Button>
          <Button onClick={() => onOpenChange(false)}>닫기</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}