import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Check, X, ChevronDown, ChevronRight, Search, ClipboardList } from "lucide-react";
import PartnerEmptyState from "./PartnerEmptyState";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { getAdminPartnerData, reviewPartnerApplication } from "@/services/partnerService";
import ApprovalResultDialog from "./ApprovalResultDialog";
import PartnerDetailDialog from "./PartnerDetailDialog";
import { ApplicationStatusBadge, ChannelBadge, CountryBadge, formatDate } from "./partnerAdminHelpers";

const STATUS_FILTERS = [
  { key: "pending", label: "대기" },
  { key: "approved", label: "승인" },
  { key: "rejected", label: "거절" },
  { key: "all", label: "전체" },
];

export default function PartnerApplicationsTab() {
  const [status, setStatus] = useState("pending");
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [note, setNote] = useState({});
  const [busyId, setBusyId] = useState("");
  const [expanded, setExpanded] = useState({});
  const [approvalResult, setApprovalResult] = useState(null);
  const [detailPartner, setDetailPartner] = useState(null);
  const [search, setSearch] = useState("");
  const [country, setCountry] = useState("all");

  const load = async () => {
    setLoading(true);
    try {
      const res = await getAdminPartnerData("applications", { status: "all" });
      setAll(res.applications || []);
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(
    () => ({
      pending: all.filter((a) => a.status === "pending").length,
      approved: all.filter((a) => a.status === "approved").length,
      rejected: all.filter((a) => a.status === "rejected").length,
      all: all.length,
    }),
    [all]
  );

  const countries = useMemo(() => {
    const set = new Set();
    all.forEach((a) => {
      const c = a.country_code || a.country_name;
      if (c) set.add(c);
    });
    return Array.from(set).sort();
  }, [all]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((a) => {
      if (status !== "all" && a.status !== status) return false;
      if (country !== "all" && (a.country_code || a.country_name) !== country) return false;
      if (q) {
        const hay = [a.applicant_name, a.applicant_email, a.promotion_channel_info, a.promotion_channel]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [all, status, country, search]);

  const handleReview = async (id, action) => {
    setBusyId(id);
    try {
      const reviewNote = note[id] || "";
      const res = await reviewPartnerApplication(id, action, reviewNote);
      if (action === "approve" && res?.ok && res.status === "approved") {
        const app = all.find((a) => a.id === id);
        setApprovalResult({
          applicant_name: app?.applicant_name || "(이름 없음)",
          applicant_email: app?.applicant_email || "",
          country_name: app?.country_name || app?.country_code || "—",
          partner_code: res.partner_code || "",
          partner_id: res.partner_id || "",
        });
      }
      setNote((n) => ({ ...n, [id]: "" }));
      await load();
    } catch {} finally {
      setBusyId("");
    }
  };

  const showDetailFromApproval = () => {
    if (!approvalResult) return;
    setDetailPartner({
      applicant_name: approvalResult.applicant_name,
      applicant_email: "",
      country_name: approvalResult.country_name,
      partner_code: approvalResult.partner_code,
      partner_status: "active",
      total_clicks: 0,
      total_signups: 0,
      commission_rate: 5000,
      approved_at: new Date().toISOString(),
    });
    setApprovalResult(null);
  };

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s.key}
            onClick={() => setStatus(s.key)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
              status === s.key
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {s.label}
            <span
              className={`rounded-full px-1.5 text-[11px] ${
                status === s.key ? "bg-white/20" : "bg-slate-100 text-slate-500"
              }`}
            >
              {counts[s.key]}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="이름 · 이메일 · SNS 계정/URL 검색"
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
      </div>

      {filtered.length === 0 ? (
        <PartnerEmptyState icon={ClipboardList} title="해당 조건의 신청이 없습니다." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full min-w-[920px] text-sm">
            <thead className="bg-slate-50/70">
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="w-10 py-3 px-3"></th>
                <th className="py-3 px-3">신청자</th>
                <th className="py-3 px-3">국가</th>
                <th className="py-3 px-3">신청일</th>
                <th className="py-3 px-3">SNS</th>
                <th className="py-3 px-3">계정/URL</th>
                <th className="py-3 px-3">지원 동기</th>
                <th className="py-3 px-3">상태</th>
                <th className="py-3 px-3 text-right">관리</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((a) => {
                const open = !!expanded[a.id];
                const motivation = a.motivation || "";
                return (
                  <React.Fragment key={a.id}>
                    <tr className="border-b border-slate-100 hover:bg-slate-50/40">
                      <td className="py-3 px-3">
                        <button
                          onClick={() => setExpanded((e) => ({ ...e, [a.id]: !open }))}
                          className="text-slate-400 hover:text-slate-600"
                          aria-label="상세 펼치기"
                        >
                          {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">
                            {(a.applicant_name || "?").trim().charAt(0).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-800">
                              {a.applicant_name || "(이름 없음)"}
                            </p>
                            <p className="truncate text-xs text-slate-500">{a.applicant_email || "—"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <CountryBadge name={a.country_name} code={a.country_code} />
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500">{formatDate(a.created_at)}</td>
                      <td className="py-3 px-3">
                        <ChannelBadge channel={a.promotion_channel} />
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className="block max-w-[180px] truncate text-xs text-slate-600"
                          title={a.promotion_channel_info}
                        >
                          {a.promotion_channel_info || "—"}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="line-clamp-2 max-w-[260px] text-xs leading-5 text-slate-600">
                          {motivation || "—"}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <ApplicationStatusBadge status={a.status} />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex justify-end gap-1.5">
                          {a.status === "pending" ? (
                            <>
                              <Button
                                size="sm"
                                onClick={() => handleReview(a.id, "approve")}
                                disabled={busyId === a.id}
                                className="h-8 bg-emerald-600 hover:bg-emerald-700"
                              >
                                <Check className="mr-1 h-3.5 w-3.5" /> 승인
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleReview(a.id, "reject")}
                                disabled={busyId === a.id}
                                className="h-8 border-rose-200 text-rose-600 hover:bg-rose-50"
                              >
                                <X className="mr-1 h-3.5 w-3.5" /> 거절
                              </Button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                    {open && (
                      <tr className="bg-slate-50/50">
                        <td colSpan={9} className="px-6 py-4">
                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="space-y-3">
                              <div>
                                <p className="text-[11px] font-bold uppercase text-slate-400">지원 동기</p>
                                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                                  {a.motivation || "—"}
                                </p>
                              </div>
                              {a.promotion_channel_info && (
                                <div>
                                  <p className="text-[11px] font-bold uppercase text-slate-400">SNS · 커뮤니티</p>
                                  <p className="mt-1 break-all text-sm text-slate-700">{a.promotion_channel_info}</p>
                                </div>
                              )}
                              {a.review_note && a.status !== "pending" && (
                                <div>
                                  <p className="text-[11px] font-bold uppercase text-slate-400">검토 메모</p>
                                  <p className="mt-1 text-sm text-slate-600">{a.review_note}</p>
                                </div>
                              )}
                            </div>
                            {a.status === "pending" && (
                              <div className="space-y-2">
                                <p className="text-[11px] font-bold uppercase text-slate-400">
                                  검토 메모 / 거절 사유 (선택)
                                </p>
                                <Textarea
                                  className="min-h-[80px]"
                                  placeholder="승인/거절 시 전달할 메모 (선택)"
                                  value={note[a.id] || ""}
                                  onChange={(e) => setNote((n) => ({ ...n, [a.id]: e.target.value }))}
                                  maxLength={1000}
                                />
                                <div className="flex gap-2">
                                  <Button
                                    size="sm"
                                    onClick={() => handleReview(a.id, "approve")}
                                    disabled={busyId === a.id}
                                    className="bg-emerald-600 hover:bg-emerald-700"
                                  >
                                    <Check className="mr-1 h-4 w-4" /> 승인
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleReview(a.id, "reject")}
                                    disabled={busyId === a.id}
                                    className="border-rose-200 text-rose-600 hover:bg-rose-50"
                                  >
                                    <X className="mr-1 h-4 w-4" /> 거절
                                  </Button>
                                </div>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ApprovalResultDialog
        open={!!approvalResult}
        onOpenChange={(o) => {
          if (!o) setApprovalResult(null);
        }}
        result={approvalResult}
        onShowDetail={showDetailFromApproval}
      />
      <PartnerDetailDialog
        open={!!detailPartner}
        onOpenChange={(o) => {
          if (!o) setDetailPartner(null);
        }}
        partner={detailPartner}
      />
    </div>
  );
}