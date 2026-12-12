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
import { Copy, Check, ExternalLink, QrCode } from "lucide-react";
import { buildPartnerLink } from "@/services/partnerService";
import PartnerQrPreviewDialog from "./PartnerQrPreviewDialog";

function Row({ label, value, mono }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-xs text-slate-500">{label}</span>
      <span className={`text-right text-sm text-slate-800 ${mono ? "font-mono" : ""} break-all`}>{value || "—"}</span>
    </div>
  );
}

/**
 * 신청 승인 완료 팝업.
 * 이름 / 이메일 / 국가 / partner_code / 추천 링크 / 링크 복사 / QR 보기 / 파트너 상세보기 / 닫기.
 * partner_code가 빈 경우(이미 파트너 존재)는 링크 미제공 안내.
 */
export default function ApprovalResultDialog({ open, onOpenChange, result, onShowDetail }) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  if (!result) return null;

  const code = result.partner_code || "";
  const link = code ? buildPartnerLink(code) : "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>승인 완료</DialogTitle>
            <DialogDescription>Student Partner 승인이 완료되었습니다.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Row label="신청자" value={result.applicant_name || "(이름 없음)"} />
            <Row label="이메일" value={result.applicant_email} />
            <Row label="국가" value={result.country_name} />
            <Row label="Partner Code" value={code} mono />
            <div>
              <p className="text-xs text-slate-500">추천 링크</p>
              <code className="mt-1 block break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">{link}</code>
            </div>
            {!code && (
              <p className="text-xs text-amber-600">이미 파트너로 등록된 사용자입니다. 파트너관리에서 확인하세요.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCopy} disabled={!link}>
              {copied ? <Check className="mr-1 h-4 w-4 text-emerald-500" /> : <Copy className="mr-1 h-4 w-4" />}
              링크 복사
            </Button>
            <Button variant="outline" onClick={() => setShowQr(true)} disabled={!code}>
              <QrCode className="mr-1 h-4 w-4" /> QR 보기
            </Button>
            <Button variant="outline" onClick={onShowDetail} disabled={!code}>
              <ExternalLink className="mr-1 h-4 w-4" /> 파트너 상세보기
            </Button>
            <Button onClick={() => onOpenChange(false)}>닫기</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <PartnerQrPreviewDialog open={showQr} onOpenChange={setShowQr} partnerCode={code} />
    </>
  );
}