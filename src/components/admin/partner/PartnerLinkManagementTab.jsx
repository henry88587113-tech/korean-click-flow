import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Copy, Check, Eye, QrCode, Search, Link2 } from "lucide-react";
import PartnerEmptyState from "./PartnerEmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getAdminPartnerData, buildPartnerLink } from "@/services/partnerService";
import PartnerDetailDialog from "./PartnerDetailDialog";
import PartnerQrPreviewDialog from "./PartnerQrPreviewDialog";
import { PartnerStatusBadge, CountryBadge, CodeBadge } from "./partnerAdminHelpers";

function RowCopyButton({ link }) {
  const [copied, setCopied] = useState(false);
  const handle = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <Button size="sm" variant="outline" className="h-8 px-2" onClick={handle} disabled={!link}>
      {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
    </Button>
  );
}

function MetricBadge({ label, value, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-50 text-slate-600",
    blue: "bg-blue-50 text-blue-600",
    violet: "bg-violet-50 text-violet-600",
    emerald: "bg-emerald-50 text-emerald-600",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${tones[tone] || tones.slate}`}>
      <span className="opacity-70">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
    </span>
  );
}

export default function PartnerLinkManagementTab() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [qrCode, setQrCode] = useState("");
  const [search, setSearch] = useState("");
  const [country, setCountry] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = async () => {
    setLoading(true);
    try {
      const res = await getAdminPartnerData("partners");
      setData(res.partners || []);
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const countries = useMemo(() => {
    const set = new Set();
    data.forEach((p) => {
      const c = p.country_code || p.country_name;
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }, [data]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((p) => {
      if (country !== "all" && (p.country_code || p.country_name) !== country) return false;
      if (statusFilter !== "all" && p.partner_status !== statusFilter) return false;
      if (q) {
        const hay = [p.applicant_name, p.applicant_email, p.partner_code].filter(Boolean).join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, search, country, statusFilter]);

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="파트너 이름 · 이메일 · 코드 검색"
            className="pl-9"
          />
        </div>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-600"
        >
          <option value="all">국가 전체</option>
          {countries.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-600"
        >
          <option value="all">상태 전체</option>
          <option value="active">활성</option>
          <option value="suspended">정지</option>
          <option value="inactive">비활성</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <PartnerEmptyState icon={Link2} title="승인된 파트너가 없습니다." sub="신청관리에서 승인해 주세요." />
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const link = p.partner_code ? buildPartnerLink(p.partner_code) : "";
            return (
              <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-600">
                      {(p.applicant_name || p.applicant_email || "?").trim().charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {p.applicant_name || "(이름 없음)"}
                      </p>
                      <p className="truncate text-xs text-slate-500">{p.applicant_email || "—"}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <CodeBadge code={p.partner_code} />
                    <CountryBadge name={p.country_name} code={p.country_code} />
                    <PartnerStatusBadge status={p.partner_status} />
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <code
                    className="flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600"
                    title={link}
                  >
                    {link || "—"}
                  </code>
                  <div className="flex items-center gap-1.5">
                    <RowCopyButton link={link} />
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() => setQrCode(p.partner_code)}
                      disabled={!p.partner_code}
                    >
                      <QrCode className="mr-1 h-3.5 w-3.5" /> QR
                    </Button>
                    <Button size="sm" variant="outline" className="h-8" onClick={() => setDetail(p)}>
                      <Eye className="mr-1 h-3.5 w-3.5" /> 상세
                    </Button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
                  <MetricBadge label="클릭" value={Number(p.total_clicks || 0).toLocaleString()} tone="blue" />
                  <MetricBadge label="가입" value={Number(p.real_referral_count ?? 0).toLocaleString()} tone="violet" />
                  <MetricBadge label="Premium" value={Number(p.premium_conversions ?? 0).toLocaleString()} tone="emerald" />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PartnerDetailDialog
        open={!!detail}
        onOpenChange={(o) => {
          if (!o) setDetail(null);
        }}
        partner={detail}
      />
      <PartnerQrPreviewDialog
        open={!!qrCode}
        onOpenChange={(o) => {
          if (!o) setQrCode("");
        }}
        partnerCode={qrCode}
      />
    </div>
  );
}