/**
 * 회원 관리 시각화용 순수 집계 유틸리티.
 * - 관리자(role === "admin")는 회원 통계에서 제외한다. 일반 학습자만 집계.
 * - premium_status 값을 그대로 재사용(premium → 유료, free → 무료, expired → 만료).
 * - 프로필 작성 완료 판정은 기존 isProfileComplete(membershipAccess)를 재사용.
 * - 새로운 DB 필드·엔티티·회원 상태를 만들지 않는다.
 * 이 모듈은 데이터를 생성·수정·삭제하지 않으며 읽기 전용 집계만 수행한다.
 */
import { isProfileComplete } from "@/lib/membershipAccess";

/** 관리자 계정 제외 — 일반 학습자만 집계 대상 */
export function excludeAdmins(members) {
  return (members || []).filter((m) => m?.user?.role !== "admin");
}

/** premium_status 기준 회원 구분 버킷(기존 getMemberTypeLabel과 동일 기준) */
export function getPremiumBucket(member) {
  const s = member?.status?.premium_status;
  if (s === "premium") return "premium";
  if (s === "expired") return "expired";
  return "free"; // undefined / 누락 → 무료회원
}

/** 요약 카드용 집계: 전체·유료·무료·(만료는 차트에서 표시)·프로필 완료 */
export function computeMemberSummaryStats(members) {
  const learners = excludeAdmins(members);
  const total = learners.length;
  let premium = 0;
  let free = 0;
  let expired = 0;
  let profileComplete = 0;
  for (const m of learners) {
    const bucket = getPremiumBucket(m);
    if (bucket === "premium") premium++;
    else if (bucket === "expired") expired++;
    else free++;
    if (isProfileComplete(m?.profile).complete) profileComplete++;
  }
  return { total, premium, free, expired, profileComplete };
}

/** 회원 구분 도넛 차트용 데이터(유료·무료·만료, 0명 항목도 포함) */
export function computeMemberStatusBreakdown(members) {
  const learners = excludeAdmins(members);
  const total = learners.length;
  const counts = { premium: 0, free: 0, expired: 0 };
  for (const m of learners) counts[getPremiumBucket(m)]++;
  const items = [
    { key: "premium", label: "유료회원", count: counts.premium, color: "#10b981" },
    { key: "free", label: "무료회원", count: counts.free, color: "#94a3b8" },
    { key: "expired", label: "만료회원", count: counts.expired, color: "#f59e0b" },
  ];
  return items.map((it) => ({
    ...it,
    ratio: total > 0 ? it.count / total : 0,
  }));
}

/** 국가별 회원 수 집계 — 내림차순, 상위 5개 + 나머지 "기타" 합산 */
export function computeMemberCountryBreakdown(members, topN = 5) {
  const learners = excludeAdmins(members);
  const total = learners.length;
  const map = new Map();
  for (const m of learners) {
    const raw = m?.profile?.country_code;
    const code = raw ? String(raw).trim() : "";
    const key = code || "미설정";
    map.set(key, (map.get(key) || 0) + 1);
  }
  const sorted = Array.from(map.entries())
    .map(([name, count]) => ({
      name,
      count,
      ratio: total > 0 ? count / total : 0,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  if (sorted.length <= topN) return sorted;
  const top = sorted.slice(0, topN);
  const rest = sorted.slice(topN);
  const otherCount = rest.reduce((s, r) => s + r.count, 0);
  if (otherCount > 0) {
    top.push({
      name: "기타",
      count: otherCount,
      ratio: total > 0 ? otherCount / total : 0,
    });
  }
  return top;
}

/** 비율 → 퍼센트 문자열(소수점 없이 반올림) */
export function ratioPct(ratio) {
  if (!ratio || ratio <= 0 || !isFinite(ratio)) return "0%";
  return `${Math.round(ratio * 100)}%`;
}