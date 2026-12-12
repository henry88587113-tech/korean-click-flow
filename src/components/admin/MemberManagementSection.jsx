import React, { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Users, Inbox, Search, Loader2, RefreshCw, ChevronRight, ChevronLeft } from "lucide-react";
import MemberDetailSheet from "@/components/admin/MemberDetailSheet";
import { getDisplayName, getMemberTypeLabel, formatDate } from "@/lib/memberUtils";
import { maskEmail } from "@/lib/adminOverviewUtils";
import { countryDisplayName } from "@/lib/profileCountry";
import MemberSummaryCards from "@/components/admin/member-viz/MemberSummaryCards";
import MemberStatusChart from "@/components/admin/member-viz/MemberStatusChart";
import MemberCountryChart from "@/components/admin/member-viz/MemberCountryChart";
import {
  computeMemberSummaryStats,
  computeMemberStatusBreakdown,
  computeMemberCountryBreakdown,
} from "@/lib/memberVisualizationStats";

const PAGE_SIZE = 20;
const SORT_OPTIONS = [{ value: "signup", label: "최근 가입순" }];

/**
 * 관리자 회원 관리 — 기본 목록 간소화.
 * 표시 열: 학생 이름 / 이메일 / 국가 / 가입일 / 회원 구분 / 상세보기
 * 필터: 이름·이메일 검색 / 국가 / 회원 구분 / 프로필 작성 여부 / 최근 가입순 정렬
 * 레벨·최근 접속·최근 학습·총 세션·릴레이·평균 정확도는 학습 활동 분석·방문자 분석에서 유지된다.
 * 행 클릭 시 기존 MemberDetailSheet(상세보기)는 그대로 유지된다.
 */
export default function MemberManagementSection({ data, overviewData }) {
  const { members, loading, error, refetch } = data;

  const [search, setSearch] = useState("");
  const [countryFilter, setCountryFilter] = useState("");
  const [profileFilter, setProfileFilter] = useState("all");
  const [premiumFilter, setPremiumFilter] = useState("all");
  const [sort, setSort] = useState("signup");
  const [page, setPage] = useState(1);
  const [selectedMemberId, setSelectedMemberId] = useState(null);

  const selectedMember = useMemo(
    () => members?.find((m) => m.user.id === selectedMemberId) || null,
    [members, selectedMemberId]
  );

  const uniqueCountries = useMemo(() => {
    if (!members) return [];
    const set = new Set();
    members.forEach((m) => {
      if (m.profile?.country_code) set.add(m.profile.country_code);
    });
    return Array.from(set).sort();
  }, [members]);

  const filteredMembers = useMemo(() => {
    if (!members) return [];
    const q = search.trim().toLowerCase();
    const list = members.filter((m) => {
      const name = (m.user?.full_name || "").toLowerCase();
      const nickname = (m.profile?.nickname || "").toLowerCase();
      const englishName = (m.profile?.english_name || "").toLowerCase();
      const email = (m.user?.email || "").toLowerCase();
      const country = m.profile?.country_code || "";

      const matchesSearch =
        !q || name.includes(q) || nickname.includes(q) || englishName.includes(q) || email.includes(q);
      const matchesCountry = !countryFilter || country === countryFilter;
      const hasProfile = !!m.profile;
      const matchesProfile =
        profileFilter === "all" || (profileFilter === "yes" && hasProfile) || (profileFilter === "no" && !hasProfile);
      const premium = m.status?.premium_status || "free";
      const matchesPremium = premiumFilter === "all" || premium === premiumFilter;

      return matchesSearch && matchesCountry && matchesProfile && matchesPremium;
    });

    list.sort((a, b) => {
      if (sort === "signup") return new Date(b.user?.created_date || 0) - new Date(a.user?.created_date || 0);
      return 0;
    });
    return list;
  }, [members, search, countryFilter, profileFilter, premiumFilter, sort]);

  // 회원 현황 시각화 — 현재 필터링된 회원(filteredMembers) 기준, 관리자는 제외.
  const learnerMembers = useMemo(
    () => (filteredMembers || []).filter((m) => m?.user?.role !== "admin"),
    [filteredMembers]
  );
  const summaryStats = useMemo(
    () => computeMemberSummaryStats(learnerMembers),
    [learnerMembers]
  );
  const statusBreakdown = useMemo(
    () => computeMemberStatusBreakdown(learnerMembers),
    [learnerMembers]
  );
  const countryBreakdown = useMemo(
    () => computeMemberCountryBreakdown(learnerMembers),
    [learnerMembers]
  );

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedMembers = filteredMembers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const resetPage = () => setPage(1);

  if (loading) {
    return (
      <Card className="border-slate-200">
        <CardContent className="flex items-center gap-3 p-8 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm">회원 정보를 불러오는 중입니다.</span>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-slate-200">
        <CardContent className="flex flex-col items-start gap-4 p-8">
          <p className="text-sm text-slate-600">회원 정보를 불러오지 못했습니다.</p>
          <Button onClick={refetch} variant="outline" className="rounded-xl border-slate-200">
            <RefreshCw className="mr-2 h-4 w-4" />
            다시 시도
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (members.length === 0) {
    return (
      <Card className="border-slate-200">
        <CardContent className="p-8">
          <div className="flex flex-col items-center justify-center text-center">
            <Inbox className="h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-500">등록된 회원이 없습니다.</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-slate-200">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-3 text-slate-800">
          <span className="flex items-center gap-2">
            <Users className="h-5 w-5 text-blue-600" />
            회원 관리
          </span>
          <span className="text-sm font-medium text-slate-500">총 {filteredMembers.length}명</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {/* 회원 현황 시각화 요약 — 기존 검색·필터·목록은 변경하지 않는다 */}
        <div className="mb-5 space-y-4">
          <MemberSummaryCards stats={summaryStats} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <MemberStatusChart breakdown={statusBreakdown} total={summaryStats.total} />
            <MemberCountryChart breakdown={countryBreakdown} total={summaryStats.total} />
          </div>
        </div>

        {/* 검색 */}
        <div className="mb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => { setSearch(e.target.value); resetPage(); }}
              placeholder="이름, 닉네임, 이메일 검색"
              className="pl-9"
            />
          </div>
        </div>

        {/* 필터 */}
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          <FilterSelect value={countryFilter ? countryFilter : "all"} onValueChange={(v) => { setCountryFilter(v === "all" ? "" : v); resetPage(); }} placeholder="국가" allLabel="전체 국가">
            {uniqueCountries.map((c) => (
              <SelectItem key={c} value={c}>{countryDisplayName(c)}</SelectItem>
            ))}
          </FilterSelect>
          <FilterSelect value={profileFilter} onValueChange={(v) => { setProfileFilter(v); resetPage(); }} placeholder="프로필" allLabel="프로필 전체">
            <SelectItem value="yes">작성</SelectItem>
            <SelectItem value="no">미작성</SelectItem>
          </FilterSelect>
          <FilterSelect value={premiumFilter} onValueChange={(v) => { setPremiumFilter(v); resetPage(); }} placeholder="회원 구분" allLabel="회원 전체">
            <SelectItem value="free">무료회원</SelectItem>
            <SelectItem value="premium">유료회원</SelectItem>
            <SelectItem value="expired">만료회원</SelectItem>
          </FilterSelect>
          <FilterSelect value={sort} onValueChange={(v) => { setSort(v); resetPage(); }} placeholder="정렬" allLabel="정렬">
            {SORT_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </FilterSelect>
        </div>

        {/* PC 테이블 */}
        <div className="hidden overflow-x-auto xl:block">
          <table className="w-full min-w-[760px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200">
                <Th>학생 이름</Th>
                <Th>이메일</Th>
                <Th>국가</Th>
                <Th>가입일</Th>
                <Th>회원 구분</Th>
                <Th></Th>
              </tr>
            </thead>
            <tbody>
              {pagedMembers.map((m) => (
                <tr key={m.user.id} className="cursor-pointer border-b border-slate-100 hover:bg-slate-50" onClick={() => setSelectedMemberId(m.user.id)}>
                  <td className="px-3 py-3 text-sm font-medium text-slate-700">{getDisplayName(m)}</td>
                  <td className="px-3 py-3 text-sm text-slate-500">{maskEmail(m.user.email)}</td>
                  <td className="px-3 py-3 text-sm text-slate-500">{countryDisplayName(m.profile?.country_code) || "미설정"}</td>
                  <td className="px-3 py-3 text-sm text-slate-500">{formatDate(m.user.created_date)}</td>
                  <td className="px-3 py-3"><MemberTypeBadge member={m} /></td>
                  <td className="px-3 py-3"><ChevronRight className="h-4 w-4 text-slate-400" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 태블릿·모바일 카드 */}
        <div className="space-y-3 xl:hidden">
          {pagedMembers.map((m) => (
            <button type="button" key={m.user.id} onClick={() => setSelectedMemberId(m.user.id)} className="w-full rounded-xl border border-slate-100 bg-white p-4 text-left">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-800">{getDisplayName(m)}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{maskEmail(m.user.email)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <MemberTypeBadge member={m} />
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                <CardRow label="국가" value={m.profile?.country_code || "미설정"} />
                <CardRow label="가입일" value={formatDate(m.user.created_date)} />
              </dl>
            </button>
          ))}
        </div>

        {/* 페이지네이션 */}
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500">{safePage} / {totalPages} 페이지</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} className="h-9">
                <ChevronLeft className="h-4 w-4" /> 이전
              </Button>
              <Button variant="outline" size="sm" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)} className="h-9">
                다음 <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </CardContent>

      <MemberDetailSheet
        member={selectedMember}
        open={!!selectedMember}
        onOpenChange={(v) => !v && setSelectedMemberId(null)}
        onSaved={refetch}
      />
    </Card>
  );
}

function FilterSelect({ value, onValueChange, placeholder, allLabel, children }) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{allLabel}</SelectItem>
        {children}
      </SelectContent>
    </Select>
  );
}

function Th({ children = undefined }) {
  return <th className="whitespace-nowrap px-3 py-3 text-left text-xs font-semibold text-slate-500">{children}</th>;
}

function CardRow({ label, value }) {
  return (
    <div className="flex justify-between gap-2">
      <span>{label}</span>
      <span className="text-right font-medium text-slate-600">{value}</span>
    </div>
  );
}

function MemberTypeBadge({ member }) {
  const label = getMemberTypeLabel(member);
  const styles = {
    "유료회원": "bg-emerald-100 text-emerald-700",
    "무료회원": "bg-slate-100 text-slate-600",
    "만료회원": "bg-amber-100 text-amber-700",
  };
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${styles[label] || "bg-slate-100 text-slate-600"}`}>
      {label}
    </span>
  );
}