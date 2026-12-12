import React from "react";

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
      <span className="text-xs text-slate-500">{label}</span>
      <span className="text-sm font-medium text-slate-800">{value || "—"}</span>
    </div>
  );
}

/**
 * 파트너 정보 카드. 등급 시스템이 없으므로 "Student Partner"로만 표시(새 등급 로직 생성 금지).
 */
export default function PartnerInfoCard({ partner }) {
  const statusLabel = partner?.partner_status === "active" ? "활성" : partner?.partner_status === "suspended" ? "정지" : "—";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="text-sm font-bold text-slate-800">파트너 정보</h3>
      <div className="mt-2">
        <Row label="Partner Code" value={partner?.partner_code} />
        <Row label="국가" value={partner?.country_name || partner?.country_code} />
        <Row label="파트너 상태" value={statusLabel} />
        <Row label="파트너 등급" value="Student Partner" />
      </div>
    </div>
  );
}