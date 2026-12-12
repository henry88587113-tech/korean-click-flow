import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { buildPartnerLink, buildQrImageUrl } from "@/services/partnerService";

/**
 * 파트너 추천링크 QR 미리보기 Dialog.
 * 링크관리 탭 · 승인 완료 팝업에서 공통 사용. link/QR은 partner_code에서 파생(중복 저장 금지).
 */
export default function PartnerQrPreviewDialog({ open, onOpenChange, partnerCode }) {
  if (!partnerCode) return null;
  const link = buildPartnerLink(partnerCode);
  const qr = buildQrImageUrl(link, 240);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>QR 코드</DialogTitle>
          <DialogDescription>Partner Code: {partnerCode}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-3">
          {qr && <img src={qr} alt="QR" width={200} height={200} className="rounded-lg border border-slate-200" />}
          <code className="block break-all rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">{link}</code>
        </div>
      </DialogContent>
    </Dialog>
  );
}