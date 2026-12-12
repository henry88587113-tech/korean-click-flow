import React from "react";

export function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const CHANNEL_LABEL = {
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  facebook: "Facebook",
  naver_cafe: "네이버 카페",
  community: "기타 커뮤니티",
  other: "기타 SNS / 채널",
};

export function channelLabel(v) {
  return CHANNEL_LABEL[v] || v || "—";
}

export function ApplicationStatusBadge({ status }) {
  const map = {
    pending: { cls: "bg-amber-50 text-amber-700 border-amber-200", label: "대기" },
    approved: { cls: "bg-emerald-50 text-emerald-700 border-emerald-200", label: "승인" },
    rejected: { cls: "bg-rose-50 text-rose-700 border-rose-200", label: "거절" },
  };
  const m = map[status] || { cls: "bg-slate-50 text-slate-600 border-slate-200", label: status || "—" };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${m.cls}`}>
      {m.label}
    </span>
  );
}

export function PartnerStatusBadge({ status }) {
  const map = {
    active: { cls: "bg-emerald-50 text-emerald-700 border-emerald-200", label: "활성" },
    suspended: { cls: "bg-slate-100 text-slate-500 border-slate-200", label: "정지" },
    inactive: { cls: "bg-slate-100 text-slate-500 border-slate-200", label: "비활성" },
  };
  const m = map[status] || { cls: "bg-slate-50 text-slate-600 border-slate-200", label: status || "—" };
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${m.cls}`}>
      {m.label}
    </span>
  );
}

export function ChannelBadge({ channel }) {
  const map = {
    instagram: "bg-pink-50 text-pink-600 border-pink-100",
    tiktok: "bg-slate-100 text-slate-700 border-slate-200",
    youtube: "bg-red-50 text-red-600 border-red-100",
    facebook: "bg-blue-50 text-blue-600 border-blue-100",
    naver_cafe: "bg-green-50 text-green-700 border-green-100",
    community: "bg-violet-50 text-violet-600 border-violet-100",
    other: "bg-slate-50 text-slate-600 border-slate-200",
  };
  const cls = map[channel] || "bg-slate-50 text-slate-600 border-slate-200";
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${cls}`}>
      {channelLabel(channel)}
    </span>
  );
}

export function CountryBadge({ name, code }) {
  const label = name || code || "미상";
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
      {label}
    </span>
  );
}

export function CodeBadge({ code }) {
  return (
    <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-700">
      {code || "—"}
    </span>
  );
}

export function PlainBadge({ children }) {
  return (
    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600">
      {children}
    </span>
  );
}