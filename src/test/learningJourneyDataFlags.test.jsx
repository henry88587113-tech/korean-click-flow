/**
 * 🛡️ 2026-12-31 회귀 테스트 — 학습 여정 카드 dataFlags 방어
 *   관제탑 runtime_errors YH9GqxgAjNd2Wp4UHod6
 *   `[React] Cannot read properties of undefined (reading 'hasLevels')`
 *   (MyKoreanJourneyCard.jsx · MemberJourneySection.jsx)
 *
 * 브라우저 로컬 getLearningJourney() 는 { ok: true, sessions, summary } 축약 응답만 주므로
 * dataFlags·levels·textbooks·listen·activity·recommendation 이 없는 응답에서도
 * 두 컴포넌트가 크래시하지 않고 "데이터 부족" 빈 상태를 그려야 한다.
 */
import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const journey = { data: null, loading: false, error: false };

vi.mock("@/hooks/useLearningJourney", () => ({
  useLearningJourney: () => ({
    data: journey.data,
    loading: journey.loading,
    error: journey.error,
    refetch: vi.fn(),
  }),
}));

import MyKoreanJourneyCard from "@/components/student/MyKoreanJourneyCard";
import MemberJourneySection from "@/components/admin/MemberJourneySection";

const wrap = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe("학습 여정 dataFlags 방어 (hasLevels 크래시)", () => {
  beforeEach(() => {
    journey.data = null;
    journey.loading = false;
    journey.error = false;
  });

  it("로컬 getLearningJourney 축약 응답({ok,sessions,summary})에서도 마이페이지 카드가 렌더된다", () => {
    journey.data = { ok: true, sessions: [], summary: {} };
    wrap(<MyKoreanJourneyCard sessions={[]} />);
    expect(screen.getByText("나의 한국어 학습 여정")).toBeInTheDocument();
    expect(screen.getAllByText("데이터 부족").length).toBeGreaterThan(0);
    expect(screen.getByText(/레벨테스트 기록이 아직 없어요/)).toBeInTheDocument();
  });

  it("dataFlags 가 null 이어도(다른 필드는 있음) 렌더된다", () => {
    journey.data = {
      ok: true,
      exams: [],
      levels: { records: [], first: null, latest: null, change: null },
      textbooks: { items: [], count: 0, totalActiveSeconds: 0 },
      listen: { books: 0, listenedSeconds: 0, uniqueSentences: 0 },
      activity: { lastStudiedAt: null, activeIn7Days: false, activeIn30Days: false },
      recommendation: { levelLabel: null, textbooks: [] },
      dataFlags: null,
      preAssessment: null,
    };
    wrap(<MyKoreanJourneyCard sessions={[]} />);
    expect(screen.getByText("나의 한국어 학습 여정")).toBeInTheDocument();
  });

  it("관리자 회원 상세(MemberJourneySection)도 축약 응답에서 렌더된다", () => {
    journey.data = { ok: true, sessions: [], summary: {} };
    wrap(<MemberJourneySection userId="u1" />);
    expect(screen.getByText(/통합 학습 분석/)).toBeInTheDocument();
    expect(screen.getAllByText(/데이터 부족/).length).toBeGreaterThan(0);
  });

  it("dataFlags 가 null 이어도 MemberJourneySection 이 렌더된다", () => {
    journey.data = {
      ok: true,
      exams: [],
      examChanges: [],
      levels: { records: [], first: null, latest: null, change: null },
      textbooks: { items: [], count: 0, totalActiveSeconds: 0 },
      listen: { books: 0, listenedSeconds: 0, uniqueSentences: 0 },
      activity: { lastStudiedAt: null, activeIn7Days: false, activeIn30Days: false, counts7Days: {} },
      dataFlags: null,
      levelTest: null,
      preAssessment: null,
    };
    wrap(<MemberJourneySection userId="u1" />);
    expect(screen.getByText(/통합 학습 분석/)).toBeInTheDocument();
  });
});
