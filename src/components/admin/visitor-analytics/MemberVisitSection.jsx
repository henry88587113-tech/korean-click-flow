import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Users, Search, ChevronUp, ChevronDown } from "lucide-react";
import { useAdminMembers } from "@/hooks/useAdminMembers";
import { useSignupAttributions } from "@/hooks/useSignupAttributions";
import { getDisplayName } from "@/lib/memberUtils";
import { maskEmail } from "@/lib/visitorAnalyticsStats";
import { signupSourceLabel, deviceLabel as signupDeviceLabel } from "@/lib/attributionStats";
import MemberVisitDetailDialog from "./MemberVisitDetailDialog";

const TZ = "Asia/Seoul";

function kstDate(iso) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(iso));
}
function todayKst() { return kstDate(new Date().toISOString()); }
function kstTime(iso) {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(iso));
}
function addDays(dateStr, delta) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

const FILTERS = [
  { key: "all", label: "전체" },
  { key: "today", label: "오늘 방문" },
  { key: "today_none", label: "오늘 미방문" },
  { key: "week5", label: "최근 7일 5일 이상" },
  { key: "week_none", label: "최근 7일 미방문" },
];

function formatLastVisit(iso, today, yesterday) {
  if (!iso) return "기록 없음";
  const d = kstDate(iso);
  if (d === today) return `오늘 ${kstTime(iso)}`;
  if (d === yesterday) return `어제 ${kstTime(iso)}`;
  return d.replaceAll("-", ".");
}

function computeStreak(dateSet) {
  if (dateSet.size === 0) return 0;
  const dates = [...dateSet].sort();
  let cursor = dates[dates.length - 1];
  let streak = 0;
  while (dateSet.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export default function MemberVisitSection({ sessions }) {
  const { members, loading } = useAdminMembers();
  const { attributions: signupAttributions } = useSignupAttributions();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sortKey, setSortKey] = useState("lastVisit");
  const [sortDir, setSortDir] = useState("desc");
  const [detailMember, setDetailMember] = useState(null);

  // 회원별 가입 Attribution 매핑 (userId → 기록)
  const attrMap = useMemo(() => {
    const m = new Map();
    for (const a of signupAttributions || []) m.set(a.owner_user_id, a);
    return m;
  }, [signupAttributions]);

  const today = todayKst();
  const yesterday = addDays(today, -1);
  const win7Start = addDays(today, -6);
  const win30Start = addDays(today, -29);

  const rows = useMemo(() => {
    const byUser = new Map();
    for (const s of sessions || []) {
      if (!s.is_authenticated || !s.user_id) continue;
      if (!byUser.has(s.user_id)) byUser.set(s.user_id, []);
      byUser.get(s.user_id).push(s);
    }
    const out = [];
    for (const m of members) {
      if (!m?.user || m.user.role === "admin") continue;
      const userSessions = byUser.get(m.user.id) || [];
      const dateSet = new Set();
      let lastSeenMs = 0;
      let lastCountry = "";
      for (const s of userSessions) {
        const ls = s.last_seen_at || s.started_at;
        if (!ls) continue;
        dateSet.add(kstDate(ls));
        const t = new Date(ls).getTime();
        if (t > lastSeenMs) { lastSeenMs = t; lastCountry = s.country_code || ""; }
      }
      const days7 = [...dateSet].filter((d) => d >= win7Start && d <= today).length;
      const days30 = [...dateSet].filter((d) => d >= win30Start && d <= today).length;
      const streak = computeStreak(dateSet);
      const email = m.user.email || "";
      const country = m?.profile?.country_code || lastCountry || "";
      const attr = attrMap.get(m.user.id) || null;
      out.push({
        id: m.user.id,
        name: getDisplayName(m),
        email,
        emailMasked: maskEmail(email),
        country: country ? country.toUpperCase() : "-",
        joinedAtLabel: m.user?.created_date ? kstDate(m.user.created_date) : "-",
        signupSourceLabel: attr ? signupSourceLabel(attr.signup_source) : "-",
        signupCampaign: attr?.signup_campaign || "-",
        signupDeviceLabel: attr ? signupDeviceLabel(attr.signup_device) : "-",
        playedBeforeLabel: attr
          ? attr.game_played_before_signup
            ? "게임 체험 후 가입"
            : "바로 가입"
          : "-",
        todayVisited: dateSet.has(today),
        days7,
        days30,
        lastVisitMs: lastSeenMs,
        lastVisitLabel: formatLastVisit(lastSeenMs ? new Date(lastSeenMs).toISOString() : null, today, yesterday),
        streak,
        dateSet,
      });
    }
    return out;
  }, [members, sessions, attrMap, today, yesterday, win7Start, win30Start]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !(`${r.name} ${r.email}`.toLowerCase().includes(q))) return false;
      if (filter === "today") return r.todayVisited;
      if (filter === "today_none") return !r.todayVisited;
      if (filter === "week5") return r.days7 >= 5;
      if (filter === "week_none") return r.days7 === 0;
      return true;
    });
  }, [rows, search, filter]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    const dir = sortDir === "asc" ? 1 : -1;
    arr.sort((a, b) => {
      let av, bv;
      if (sortKey === "name") { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (sortKey === "days7") { av = a.days7; bv = b.days7; }
      else if (sortKey === "days30") { av = a.days30; bv = b.days30; }
      else if (sortKey === "streak") { av = a.streak; bv = b.streak; }
      else { av = a.lastVisitMs; bv = b.lastVisitMs; }
      if (av < bv) return -1 * dir;
      if (av > bv) return 1 * dir;
      return 0;
    });
    return arr;
  }, [filtered, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir(key === "name" ? "asc" : "desc"); }
  };

  const SortHeader = ({ k, label }) => (
    <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">
      <button type="button" onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 hover:text-slate-700">
        {label}
        {sortKey === k ? (sortDir === "asc" ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />) : null}
      </button>
    </th>
  );

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-slate-800">
          <Users className="h-5 w-5 text-blue-600" /> 회원별 방문 현황
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="학생 이름 또는 이메일 검색" className="pl-9 h-9" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <Button key={f.key} type="button" size="sm" variant={filter === f.key ? "default" : "outline"} onClick={() => setFilter(f.key)} className="h-8">
                {f.label}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">회원 데이터를 불러오는 중...</p>
        ) : sorted.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">표시할 회원이 없습니다.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[1180px] text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <SortHeader k="name" label="학생 이름" />
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">이메일</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">국가</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">가입일</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">유입경로</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">캠페인</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">기기</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">가입 전 게임</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-slate-500">오늘</th>
                  <SortHeader k="days7" label="최근 7일" />
                  <SortHeader k="days30" label="최근 30일" />
                  <SortHeader k="lastVisit" label="마지막 방문" />
                  <SortHeader k="streak" label="연속 방문" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sorted.map((r) => (
                  <tr key={r.id} onClick={() => setDetailMember(r)} className="cursor-pointer hover:bg-slate-50">
                    <td className="px-3 py-2 font-semibold text-slate-800">{r.name}</td>
                    <td className="px-3 py-2 text-slate-500">{r.emailMasked || "-"}</td>
                    <td className="px-3 py-2 text-slate-600">{r.country}</td>
                    <td className="px-3 py-2 text-slate-600">{r.joinedAtLabel}</td>
                    <td className="px-3 py-2 text-slate-600">{r.signupSourceLabel}</td>
                    <td className="px-3 py-2 text-slate-600">{r.signupCampaign}</td>
                    <td className="px-3 py-2 text-slate-600">{r.signupDeviceLabel}</td>
                    <td className="px-3 py-2 text-slate-600">{r.playedBeforeLabel}</td>
                    <td className="px-3 py-2">{r.todayVisited ? "✅" : "—"}</td>
                    <td className="px-3 py-2 text-slate-700">{r.days7}일 / 7일</td>
                    <td className="px-3 py-2 text-slate-700">{r.days30}일 / 30일</td>
                    <td className="px-3 py-2 text-slate-600">{r.lastVisitLabel}</td>
                    <td className="px-3 py-2 font-semibold text-slate-700">{r.streak >= 30 ? "30일+" : `${r.streak}일`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-slate-400">회원별 방문은 로그인 방문(is_authenticated, user_id) 기준. 비로그인 방문은 기존 전체 방문 통계에 그대로 포함되며 이 목록에서만 제외됩니다.</p>
      </CardContent>
      <MemberVisitDetailDialog member={detailMember} open={!!detailMember} onClose={() => setDetailMember(null)} today={today} />
    </Card>
  );
}