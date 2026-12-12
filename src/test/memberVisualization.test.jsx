import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";

import {
  computeMemberSummaryStats,
  computeMemberStatusBreakdown,
  computeMemberCountryBreakdown,
  ratioPct,
  excludeAdmins,
  getPremiumBucket,
} from "@/lib/memberVisualizationStats";
import MemberSummaryCards from "@/components/admin/member-viz/MemberSummaryCards";
import MemberStatusChart from "@/components/admin/member-viz/MemberStatusChart";
import MemberCountryChart from "@/components/admin/member-viz/MemberCountryChart";

function makeMember(overrides = {}) {
  return {
    user: {
      id: overrides.id || "u1",
      email: overrides.email || "a@x.com",
      full_name: overrides.full_name || "",
      role: overrides.role || "user",
      created_date: overrides.created_date || "2026-01-02T00:00:00Z",
    },
    profile:
      overrides.profile === null
        ? null
        : {
            english_name: overrides.english_name ?? "Hong",
            nickname: overrides.nickname ?? "",
            country_code: overrides.country_code || "KR",
            native_language: overrides.native_language || "ko",
            ui_language: overrides.ui_language || "ko",
            profile_image_url: overrides.profile_image_url || "https://img.x.png",
            ...overrides.profileExtra,
          },
    status:
      overrides.status === null
        ? null
        : {
            premium_status: overrides.premium_status || "free",
            current_level: "beginner",
            ...overrides.statusExtra,
          },
    statusCount: 1,
    sessions: [],
    recentSession: null,
    totalDuration: 0,
    avgScore: null,
    completedCount: 0,
  };
}

const incomplete = { profile_image_url: "", native_language: "", country_code: "" };

describe("memberVisualizationStats — 요약 집계", () => {
  it("전체 일반 회원 수 정확 (관리자 제외)", () => {
    const s = computeMemberSummaryStats([
      makeMember({ id: "u1" }),
      makeMember({ id: "u2" }),
      makeMember({ id: "admin", role: "admin" }),
    ]);
    expect(s.total).toBe(2);
  });

  it("유료/무료/프로필완료 수 정확", () => {
    const members = [
      makeMember({ id: "p1", premium_status: "premium" }),
      makeMember({ id: "p2", premium_status: "premium", profileExtra: incomplete }),
      makeMember({ id: "f1", premium_status: "free" }),
      makeMember({ id: "e1", premium_status: "expired", profileExtra: incomplete }),
    ];
    const s = computeMemberSummaryStats(members);
    expect(s.total).toBe(4);
    expect(s.premium).toBe(2);
    expect(s.free).toBe(1);
    expect(s.expired).toBe(1);
    expect(s.profileComplete).toBe(2);
  });

  it("회원 0명일 때 오류 없음", () => {
    const s = computeMemberSummaryStats([]);
    expect(s.total).toBe(0);
    expect(s.premium).toBe(0);
    expect(s.profileComplete).toBe(0);
  });

  it("premium_status 누락 → 무료회원", () => {
    expect(getPremiumBucket(makeMember({ status: null }))).toBe("free");
    expect(getPremiumBucket(makeMember({ premium_status: undefined }))).toBe("free");
  });

  it("excludeAdmins — 관리자 제거", () => {
    const r = excludeAdmins([
      makeMember({ id: "a", role: "admin" }),
      makeMember({ id: "b" }),
    ]);
    expect(r.length).toBe(1);
    expect(r[0].user.id).toBe("b");
  });
});

describe("memberVisualizationStats — 회원 구분 차트", () => {
  it("유료/무료/만료 구분 정확 + 합계 = 전체", () => {
    const members = [
      makeMember({ id: "p1", premium_status: "premium" }),
      makeMember({ id: "p2", premium_status: "premium" }),
      makeMember({ id: "f1", premium_status: "free" }),
      makeMember({ id: "e1", premium_status: "expired" }),
    ];
    const b = computeMemberStatusBreakdown(members);
    expect(b).toHaveLength(3);
    const byKey = Object.fromEntries(b.map((x) => [x.key, x]));
    expect(byKey.premium.count).toBe(2);
    expect(byKey.free.count).toBe(1);
    expect(byKey.expired.count).toBe(1);
    expect(b.reduce((s, x) => s + x.count, 0)).toBe(4);
  });

  it("0명 항목도 포함되며 비율 0%", () => {
    const b = computeMemberStatusBreakdown([makeMember({ premium_status: "free" })]);
    const byKey = Object.fromEntries(b.map((x) => [x.key, x]));
    expect(byKey.premium.count).toBe(0);
    expect(byKey.expired.count).toBe(0);
    expect(ratioPct(byKey.premium.ratio)).toBe("0%");
  });

  it("전체 0명이면 모든 항목 count 0, ratio 0", () => {
    const b = computeMemberStatusBreakdown([]);
    expect(b).toHaveLength(3);
    b.forEach((x) => {
      expect(x.count).toBe(0);
      expect(x.ratio).toBe(0);
    });
  });
});

describe("memberVisualizationStats — 국가별 집계", () => {
  it("국가별 회원 수 정확 + 내림차순", () => {
    const members = [
      makeMember({ id: "k1", country_code: "KR" }),
      makeMember({ id: "k2", country_code: "KR" }),
      makeMember({ id: "j1", country_code: "JP" }),
      makeMember({ id: "u1", country_code: "US" }),
    ];
    const b = computeMemberCountryBreakdown(members);
    expect(b[0].name).toBe("KR");
    expect(b[0].count).toBe(2);
    expect(b[1].count).toBe(1);
    expect(b[1].count).toBe(b[2].count);
  });

  it("국가 없으면 미설정", () => {
    const b = computeMemberCountryBreakdown([
      makeMember({ id: "x1", profileExtra: { country_code: "" } }),
      makeMember({ id: "x2", profileExtra: { country_code: "" } }),
    ]);
    expect(b[0].name).toBe("미설정");
    expect(b[0].count).toBe(2);
  });

  it("상위 5개 + 나머지 기타 합산", () => {
    const members = [];
    ["KR", "JP", "US", "CN", "VN", "TH", "ID", "FR"].forEach((code, i) => {
      const n = i + 1;
      for (let k = 0; k < n; k++) {
        members.push(makeMember({ id: `${code}-${k}`, country_code: code }));
      }
    });
    const b = computeMemberCountryBreakdown(members, 5);
    expect(b).toHaveLength(6);
    expect(b[5].name).toBe("기타");
    // FR(8),ID(7),TH(6),VN(5),CN(4) = 상위5. 기타 = US(3)+JP(2)+KR(1) = 6
    expect(b[5].count).toBe(6);
  });

  it("5개 이하면 기타 없이 그대로", () => {
    const b = computeMemberCountryBreakdown([
      makeMember({ id: "k1", country_code: "KR" }),
      makeMember({ id: "j1", country_code: "JP" }),
    ]);
    expect(b).toHaveLength(2);
    expect(b.some((x) => x.name === "기타")).toBe(false);
  });

  it("ratioPct 반올림", () => {
    expect(ratioPct(0.2)).toBe("20%");
    expect(ratioPct(0.733)).toBe("73%");
    expect(ratioPct(0)).toBe("0%");
    expect(ratioPct(null)).toBe("0%");
  });
});

describe("MemberSummaryCards — 렌더링", () => {
  it("4개 카드 표시 + 숫자 일치", () => {
    render(
      <MemberSummaryCards
        stats={{ total: 15, premium: 3, free: 11, expired: 1, profileComplete: 8 }}
      />
    );
    expect(screen.getByText("전체 회원")).toBeInTheDocument();
    expect(screen.getByText("유료회원")).toBeInTheDocument();
    expect(screen.getByText("무료회원")).toBeInTheDocument();
    expect(screen.getByText("프로필 작성 완료")).toBeInTheDocument();
    expect(screen.getByText("15명")).toBeInTheDocument();
    expect(screen.getByText("3명")).toBeInTheDocument();
    expect(screen.getByText("11명")).toBeInTheDocument();
    expect(screen.getByText("8명")).toBeInTheDocument();
    expect(screen.getByText("전체의 20%")).toBeInTheDocument();
    expect(screen.getByText("전체의 73%")).toBeInTheDocument();
    expect(screen.getByText("전체의 53%")).toBeInTheDocument();
  });

  it("0명일 때 오류 없음", () => {
    render(<MemberSummaryCards stats={{ total: 0, premium: 0, free: 0, profileComplete: 0 }} />);
    expect(screen.getAllByText("0명").length).toBeGreaterThan(0);
  });
});

describe("MemberStatusChart — 렌더링", () => {
  it("전체 0명이면 안내 문구", () => {
    render(<MemberStatusChart breakdown={[]} total={0} />);
    expect(screen.getByText("표시할 회원 데이터가 없습니다.")).toBeInTheDocument();
  });

  it("데이터 있으면 범례 3종 + 총합 숫자 표시", () => {
    const breakdown = [
      { key: "premium", label: "유료회원", count: 3, color: "#10b981", ratio: 0.2 },
      { key: "free", label: "무료회원", count: 11, color: "#94a3b8", ratio: 0.73 },
      { key: "expired", label: "만료회원", count: 1, color: "#f59e0b", ratio: 0.07 },
    ];
    render(<MemberStatusChart breakdown={breakdown} total={15} />);
    expect(screen.getAllByText("유료회원").length).toBeGreaterThan(0);
    expect(screen.getAllByText("무료회원").length).toBeGreaterThan(0);
    expect(screen.getAllByText("만료회원").length).toBeGreaterThan(0);
    expect(screen.getByText("15")).toBeInTheDocument();
  });

  it("단일 구분 100%여도 오류 없음", () => {
    const breakdown = [
      { key: "premium", label: "유료회원", count: 5, color: "#10b981", ratio: 1 },
      { key: "free", label: "무료회원", count: 0, color: "#94a3b8", ratio: 0 },
      { key: "expired", label: "만료회원", count: 0, color: "#f59e0b", ratio: 0 },
    ];
    render(<MemberStatusChart breakdown={breakdown} total={5} />);
    expect(screen.getByText("5")).toBeInTheDocument();
  });
});

describe("MemberCountryChart — 렌더링", () => {
  it("전체 0명이면 안내 문구", () => {
    render(<MemberCountryChart breakdown={[]} total={0} />);
    expect(screen.getByText("표시할 회원 데이터가 없습니다.")).toBeInTheDocument();
  });

  it("국가 막대 + 회원수 + 비율 표시", () => {
    const breakdown = [
      { name: "KR", count: 10, ratio: 0.5 },
      { name: "JP", count: 5, ratio: 0.25 },
      { name: "기타", count: 5, ratio: 0.25 },
    ];
    render(<MemberCountryChart breakdown={breakdown} total={20} />);
    expect(screen.getByText("KR")).toBeInTheDocument();
    expect(screen.getByText("JP")).toBeInTheDocument();
    expect(screen.getByText("기타")).toBeInTheDocument();
    expect(screen.getByText(/10명/)).toBeInTheDocument();
    expect(screen.getByText(/50%/)).toBeInTheDocument();
  });
});