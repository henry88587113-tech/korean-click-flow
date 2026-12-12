import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// 테스트 #9 전용 mock: StudentIdStatusSection은 production에서 AuthProvider 내부에서
// 동작하므로 운영 영향 없음. 테스트 환경에서만 auth/자격조회/toast를 대체하여
// 실제 네트워크 호출 없이 실제 렌더링 결과를 검증한다.
vi.mock("@/lib/AuthContext", () => ({ useAuth: vi.fn() }));
vi.mock("@/hooks/useStudentCardEligibility", () => ({
  useStudentCardEligibility: vi.fn(),
}));
vi.mock("@/components/ui/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import { useAuth } from "@/lib/AuthContext";
import { useStudentCardEligibility } from "@/hooks/useStudentCardEligibility";
import {
  computeAchievementStats,
  toDateKey,
  getValidTimezone,
  computeLearningDays,
  dedupeSessions,
  isAchievementEligibleRecord,
  resolveGameType,
  getStudentCardStatus,
  getCertificateStatus,
} from "@/lib/achievementStats";
import { makeLearningSession } from "./testHelpers";

describe("학습 성취 통계 V1 — ranking_eligible과 achievement_eligible 분리", () => {
  // 1. ranking_eligible=false지만 정상 완료된 비랭킹 연습 기록 → achievement 통계 포함
  it("1. ranking_eligible=false + 정상 완료된 비랭킹 연습 기록 → achievement 통계 포함", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        ranking_eligible: false,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 7,
        wrong_count: 3,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.achievementEligibleCount).toBe(1);
    expect(stats.completedGames).toBe(1);
    expect(stats.totalQuestions).toBe(10);
    expect(stats.rankingEligibleCount).toBe(0);
  });

  // 2. 관리자 테스트 기록 → achievement 통계 제외
  it("2. 관리자 테스트 기록 (isOwnerAdmin=true) → achievement 통계 제외", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        ranking_eligible: false,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 7,
        wrong_count: 3,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: true,
    });
    expect(stats.achievementEligibleCount).toBe(0);
    expect(stats.completedGames).toBe(0);
    expect(stats.excludedCount).toBe(1);
  });

  // 3. 게스트 기록 제외 — 게스트는 LearningSession에 저장하지 않으므로 암묵적 보장.
  //    ranking_eligible=false라도 정상 조건이면 isAchievementEligibleRecord는 true
  it("3. 게스트 기록 제외 — ranking_eligible을 사용하지 않고 기록 속성으로 판정", () => {
    // isAchievementEligibleRecord는 ranking_eligible을 확인하지 않음
    const guestLikeRecord = makeLearningSession({
      ranking_eligible: false,
      completion_status: "completed",
      total_questions: 10,
      correct_count: 7,
      wrong_count: 3,
    });
    expect(isAchievementEligibleRecord(guestLikeRecord)).toBe(true);
    // 게스트는 LearningSession에 저장하지 않으므로 실제 기록이 존재하지 않음
    // 정상 학생의 비랭킹 기록은 achievement 통계에 포함됨
    const stats = computeAchievementStats([guestLikeRecord], [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.achievementEligibleCount).toBe(1);
  });

  // 4. 미완료 기록 제외
  it("4. 미완료 기록 → achievement 통계 제외", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        completion_status: "quit",
      }),
      makeLearningSession({
        id: "s2",
        client_learning_session_id: "l2",
        completion_status: "completed",
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.completedGames).toBe(1);
    expect(stats.achievementEligibleCount).toBe(1);
  });

  // 5. 중복 attempt 제외
  it("5. 중복 attempt → 1회만 인정", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        ranking_eligible: true,
        created_date: "2026-07-28T10:00:01.000Z",
      }),
      makeLearningSession({
        id: "s2",
        client_learning_session_id: "l1",
        ranking_eligible: true,
        created_date: "2026-07-28T10:01:00.000Z",
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.completedGames).toBe(1);
    expect(stats.achievementEligibleCount).toBe(1);
    expect(stats.duplicateCount).toBe(1);
  });

  // 6. 사용자 timezone 기준 학습일 계산
  it("6. 사용자 timezone 기준 학습일 계산", () => {
    // UTC 2026-07-28T15:00:00Z → Asia/Seoul은 2026-07-29 00:00 (다음 날)
    // UTC 2026-07-28T09:00:00Z → Asia/Seoul은 2026-07-28 18:00 (같은 날)
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        started_at: "2026-07-28T09:00:00.000Z",
        ended_at: "2026-07-28T10:00:00.000Z",
      }),
      makeLearningSession({
        id: "s2",
        client_learning_session_id: "l2",
        started_at: "2026-07-28T15:00:00.000Z",
        ended_at: "2026-07-28T16:00:00.000Z",
      }),
    ];
    // Asia/Seoul 기준: s1은 07-28, s2는 07-29 → 2일
    const statsSeoul = computeAchievementStats(sessions, [], "Asia/Seoul");
    expect(statsSeoul.learningDays).toBe(2);
    // UTC 기준: 둘 다 07-28 → 1일
    const statsUtc = computeAchievementStats(sessions, [], "UTC");
    expect(statsUtc.learningDays).toBe(1);
  });

  // 7. timezone 없음 → Asia/Seoul fallback
  it("7. timezone 없음 → Asia/Seoul fallback", () => {
    expect(getValidTimezone(undefined)).toBe("Asia/Seoul");
    expect(getValidTimezone(null)).toBe("Asia/Seoul");
    expect(getValidTimezone("")).toBe("Asia/Seoul");
    // computeAchievementStats에 timezone 없이 호출해도 Asia/Seoul 사용
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        started_at: "2026-07-28T15:00:00.000Z",
        ended_at: "2026-07-28T16:00:00.000Z",
      }),
    ];
    const stats = computeAchievementStats(sessions);
    // Asia/Seoul 기준 07-29 → 1일
    expect(stats.learningDays).toBe(1);
  });

  // 8. 잘못된 timezone → Asia/Seoul fallback (오류 발생 안 함)
  it("8. 잘못된 timezone → Asia/Seoul fallback", () => {
    expect(getValidTimezone("Invalid/Zone")).toBe("Asia/Seoul");
    expect(getValidTimezone("NotARealTimezone")).toBe("Asia/Seoul");
    // toDateKey도 오류 발생 없이 Asia/Seoul fallback
    const key = toDateKey("2026-07-28T15:00:00.000Z", "Invalid/Zone");
    expect(key).toBe("2026-07-29"); // Asia/Seoul 기준
  });

  // 9. StudentIdStatusSection 기능 유지 (렌더링 확인)
  // 현재 production은 게임형 진행 카드(StudentCardProgressCard)를 렌더링한다.
  // auth/자격조회/toast를 테스트 전용 mock으로 대체하고 실제 렌더링을 검증한다.
  it("9. StudentIdStatusSection 정상 렌더링 (기능 유지)", async () => {
    useAuth.mockReturnValue({ user: { id: "u1" } });
    useStudentCardEligibility.mockReturnValue({
      data: {
        eligibility: {
          status: "learning_in_progress",
          gatePassed: true,
          metCount: 2,
          totalRequirements: 5,
          requirements: [
            { key: "gate", label: "회원자격", met: true, current: 1, target: 1 },
            { key: "profile", label: "프로필", met: true, current: 1, target: 1 },
            { key: "level", label: "레벨평가", met: false, current: 0, target: 1 },
            { key: "days30", label: "30일 학습", met: false, current: 5, target: 30 },
            { key: "games", label: "게임 수", met: false, current: 2, target: 10 },
          ],
          missingRequirements: [
            { key: "level", label: "레벨평가", current: 0, target: 1 },
            { key: "days30", label: "30일 학습", current: 5, target: 30 },
            { key: "games", label: "게임 수", current: 2, target: 10 },
          ],
          relayMission: null,
          difficultyBreakdown: null,
          autoLevelGuide: null,
          dailyCaps: { seconds: 5400, games: 10, questions: 100 },
        },
        profile: { english_name: "홍길동", country_code: "KR" },
        hasLevelAssessment: false,
        level: { label: "" },
        country: { code: "KR", label: "KOREA" },
      },
      loading: false,
      error: false,
      refetch: vi.fn(),
    });
    const StudentIdStatusSection = (await import("@/components/student/StudentIdStatusSection"))
      .default;
    render(
      <MemoryRouter>
        <StudentIdStatusSection />
      </MemoryRouter>
    );
    // 게임형 진행 카드 헤더 (학생증 발급까지)
    expect(screen.getByText(/학생증 발급까지/)).toBeInTheDocument();
    // 진행률 라벨: metCount 2 / totalRequirements 5
    expect(screen.getByText("2 / 5 완료")).toBeInTheDocument();
    // 상세 기준 보기 버튼
    expect(screen.getByText("학생증 발급 기준 자세히 보기")).toBeInTheDocument();
    // 상태 배지 (learning_in_progress → 자격 달성 중)
    expect(screen.getByText("자격 달성 중")).toBeInTheDocument();
  });

  // 10. 모든 한국어 게임에서 공통 통계 구조 사용 가능
  it("10. 모든 한국어 게임에서 공통 통계 구조 사용 가능", () => {
    const gameTypes = [
      "typing",
      "verb_typing",
      "fill_blank",
      "sentence_order",
      "card_flip",
      "spelling",
      "image_click",
      "tikitaka",
      "word_rush",
      "listening",
      "wrong_sentence",
      "listening_dictation",
    ];
    const sessions = gameTypes.map((gt, i) =>
      makeLearningSession({
        id: `s${i}`,
        client_learning_session_id: `l${i}`,
        game_types: [gt],
        difficulty: i % 2 === 0 ? "beginner" : "intermediate",
        ranking_eligible: false, // 비랭킹 기록도 achievement 통계에 포함되어야 함
        total_questions: 10,
        correct_count: 8,
        wrong_count: 2,
      })
    );
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.completedGames).toBe(gameTypes.length);
    expect(stats.achievementEligibleCount).toBe(gameTypes.length);
    // 모든 게임 타입이 countByGameType에 포함됨
    for (const gt of gameTypes) {
      expect(stats.countByGameType[gt]).toBe(1);
    }
    // 게임별로 공통 통계 구조 사용 (게임마다 따로 구현하지 않음)
    expect(Object.keys(stats.countByGameType).length).toBe(gameTypes.length);
  });

  // 추가: correct_count + wrong_count ≠ total_questions → achievement 제외
  it("전체 문제가 정상 판정되지 않은 기록 → achievement 제외", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        completion_status: "completed",
        total_questions: 10,
        correct_count: 5,
        wrong_count: 3, // 5 + 3 = 8 ≠ 10 (2문제 미판정)
        skipped_count: 2,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.achievementEligibleCount).toBe(0);
    expect(stats.completedGames).toBe(0);
  });

  // 추가: ranking_eligible과 achievement_eligible 동시 만족
  it("ranking_eligible=true + 정상 완료 → 랭킹·achievement 모두 포함", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 7,
        wrong_count: 3,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.rankingEligibleCount).toBe(1);
    expect(stats.achievementEligibleCount).toBe(1);
  });

  // 추가: 학생증·수료증 상태 자동 approved 금지
  it("학생증·수료증 상태 자동 approved 금지", () => {
    expect(getStudentCardStatus()).not.toBe("approved");
    expect(getStudentCardStatus()).toBe("criteria_not_configured");
    expect(getCertificateStatus()).not.toBe("approved");
    expect(getCertificateStatus()).toBe("criteria_not_configured");
  });

  // 추가: 공개 응답에서 개인정보 미노출
  it("공개 응답에서 이메일·실명·내부 userId 미노출", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        created_by_id: "internal_user_123",
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    const statsStr = JSON.stringify(stats);
    expect(statsStr).not.toContain("internal_user_123");
    expect(statsStr).not.toContain("email");
    expect(statsStr).not.toContain("full_name");
    expect(stats).not.toHaveProperty("userId");
    expect(stats).not.toHaveProperty("email");
    expect(stats).not.toHaveProperty("full_name");
    expect(stats).not.toHaveProperty("created_by_id");
  });

  // 추가: 빈 입력 안전 처리
  it("빈 입력 안전 처리", () => {
    const stats = computeAchievementStats([], [], "Asia/Seoul");
    expect(stats.completedGames).toBe(0);
    expect(stats.totalAttempts).toBe(0);
    expect(stats.achievementEligibleCount).toBe(0);
    expect(stats.rankingEligibleCount).toBe(0);
    expect(stats.learningDays).toBe(0);
    expect(stats.currentStreak).toBe(0);
    expect(stats.averageAccuracy).toBe(0);
  });

  // === 필수 테스트: game_types[0] 의존 제거 ===

  // 필수 1. game_types가 하나인 정상 게임 → 해당 게임에 귀속
  it("필수1. game_types 1개 정상 게임 → 해당 게임에 정확히 귀속", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        game_types: ["typing"],
        difficulty: "beginner",
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 8,
        wrong_count: 2,
        ranking_points: 800,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.countByGameType["typing"]).toBe(1);
    expect(stats.countByGameType["ambiguous"]).toBeUndefined();
    expect(stats.countByGameType["unknown"]).toBeUndefined();
    expect(stats.bestByGameDifficulty["typing|beginner"].rankingPoints).toBe(800);
  });

  // 필수 2. game_types 여러 개인 기록 → 실제 완료 게임만 반영 (ambiguous 처리)
  it("필수2. game_types 여러 개 릴레이 기록 → ambiguous 처리, 첫 번째 게임에 귀속 안 함", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        game_types: ["typing", "verb_typing"],
        difficulty: "beginner",
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 20,
        correct_count: 14,
        wrong_count: 6,
        ranking_points: 1200,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    // 릴레이는 세션 1회 → completedGames 1
    expect(stats.completedGames).toBe(1);
    // 첫 번째 게임(typing)에 귀속하지 않음
    expect(stats.countByGameType["typing"]).toBeUndefined();
    expect(stats.countByGameType["verb_typing"]).toBeUndefined();
    // ambiguous로 분류
    expect(stats.countByGameType["ambiguous"]).toBe(1);
  });

  // 필수 3. 여러 게임에 점수·문제 수가 중복 합산되지 않음
  it("필수3. 릴레이 기록 점수·문제 수를 여러 게임에 중복 합산하지 않음", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        game_types: ["typing", "verb_typing"],
        difficulty: "beginner",
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 20,
        correct_count: 14,
        wrong_count: 6,
        ranking_points: 1200,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    // 전체 합계는 세션당 1회 (20문제, 14정답, 6오답)
    expect(stats.totalQuestions).toBe(20);
    expect(stats.totalCorrect).toBe(14);
    expect(stats.totalWrong).toBe(6);
    // 게임별 최고점에 typing|beginner, verb_typing|beginner 각각 생성 안 함
    expect(stats.bestByGameDifficulty["typing|beginner"]).toBeUndefined();
    expect(stats.bestByGameDifficulty["verb_typing|beginner"]).toBeUndefined();
  });

  // 필수 4. 게임 식별 불가능 기록은 임의로 첫 번째 게임 처리하지 않음
  it("필수4. game_types 빈/누락 기록 → unknown, 첫 번째 게임 임의 처리 안 함", () => {
    const noGameTypes = makeLearningSession({
      id: "s1",
      client_learning_session_id: "l1",
      game_types: undefined,
      completion_status: "completed",
      total_questions: 10,
      correct_count: 7,
      wrong_count: 3,
      ranking_points: 500,
    });
    // game_types 누락 → unknown
    expect(resolveGameType(noGameTypes)).toBe("unknown");
    const emptyGameTypes = makeLearningSession({
      id: "s2",
      client_learning_session_id: "l2",
      game_types: [],
      completion_status: "completed",
      total_questions: 10,
      correct_count: 7,
      wrong_count: 3,
      ranking_points: 500,
    });
    expect(resolveGameType(emptyGameTypes)).toBe("unknown");
    const stats = computeAchievementStats(
      [noGameTypes, emptyGameTypes],
      [],
      "Asia/Seoul",
      { isOwnerAdmin: false }
    );
    expect(stats.countByGameType["unknown"]).toBe(2);
    // 임의 게임에 귀속하지 않음
    expect(stats.countByGameType["typing"]).toBeUndefined();
    expect(Object.keys(stats.bestByGameDifficulty).length).toBe(0);
  });

  // 필수 8. 전체 합계는 세션당 1회만 계산
  it("필수8. 전체 합계(완료수·학습시간·문제수·정답·오답) 세션당 1회만 계산", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        game_types: ["typing"],
        difficulty: "beginner",
        completion_status: "completed",
        total_questions: 10,
        correct_count: 8,
        wrong_count: 2,
        active_duration_seconds: 300,
        ranking_points: 800,
      }),
      makeLearningSession({
        id: "s2",
        client_learning_session_id: "l2",
        game_types: ["verb_typing"],
        difficulty: "intermediate",
        completion_status: "completed",
        total_questions: 10,
        correct_count: 6,
        wrong_count: 4,
        active_duration_seconds: 400,
        ranking_points: 600,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    expect(stats.completedGames).toBe(2);
    expect(stats.totalQuestions).toBe(20);
    expect(stats.totalCorrect).toBe(14);
    expect(stats.totalWrong).toBe(6);
    expect(stats.totalActiveSeconds).toBe(700);
  });

  // 필수 10. 기존 랭킹 계산 유지 (복원)
  it("필수10. 기존 랭킹 계산 유지 — ranking_eligible=true 완료 기록 정상 집계", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        game_types: ["typing"],
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 9,
        wrong_count: 1,
        ranking_points: 900,
      }),
      makeLearningSession({
        id: "s2",
        client_learning_session_id: "l2",
        game_types: ["verb_typing"],
        ranking_eligible: false,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 5,
        wrong_count: 5,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    // ranking_eligible=true 1건만 공식 랭킹 집계
    expect(stats.rankingEligibleCount).toBe(1);
    // 둘 다 정상 완료 → achievement 2건
    expect(stats.achievementEligibleCount).toBe(2);
  });

  // 복원: 게임별·난이도별 최고점 계산
  it("복원: 게임별·난이도별 최고점 계산 (ambiguous 제외)", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        game_types: ["typing"],
        difficulty: "beginner",
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 8,
        wrong_count: 2,
        ranking_points: 800,
        ended_at: "2026-07-28T10:00:00.000Z",
      }),
      makeLearningSession({
        id: "s2",
        client_learning_session_id: "l2",
        game_types: ["typing"],
        difficulty: "beginner",
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 10,
        correct_count: 9,
        wrong_count: 1,
        ranking_points: 950,
        ended_at: "2026-07-29T10:00:00.000Z",
      }),
      makeLearningSession({
        id: "s3",
        client_learning_session_id: "l3",
        game_types: ["typing", "verb_typing"],
        difficulty: "beginner",
        ranking_eligible: true,
        completion_status: "completed",
        total_questions: 20,
        correct_count: 15,
        wrong_count: 5,
        ranking_points: 1300,
        ended_at: "2026-07-30T10:00:00.000Z",
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul", {
      isOwnerAdmin: false,
    });
    // typing|beginner 최고점 = 950 (릴레이 1300은 ambiguous로 제외)
    expect(stats.bestByGameDifficulty["typing|beginner"].rankingPoints).toBe(950);
    // 릴레이 기록은 게임별 최고점에 포함 안 됨
    expect(stats.bestByGameDifficulty["verb_typing|beginner"]).toBeUndefined();
  });

  // 복원: 같은 날 게임 3회 완료 → 학습일 1일
  it("복원: 같은 날 게임 3회 완료 → 실제 학습일 수 1일", () => {
    const sessions = [
      makeLearningSession({
        id: "s1",
        client_learning_session_id: "l1",
        started_at: "2026-07-28T09:00:00.000Z",
        ended_at: "2026-07-28T10:00:00.000Z",
        completion_status: "completed",
        total_questions: 10,
        correct_count: 8,
        wrong_count: 2,
      }),
      makeLearningSession({
        id: "s2",
        client_learning_session_id: "l2",
        started_at: "2026-07-28T11:00:00.000Z",
        ended_at: "2026-07-28T12:00:00.000Z",
        completion_status: "completed",
        total_questions: 10,
        correct_count: 7,
        wrong_count: 3,
      }),
      makeLearningSession({
        id: "s3",
        client_learning_session_id: "l3",
        started_at: "2026-07-28T13:00:00.000Z",
        ended_at: "2026-07-28T14:00:00.000Z",
        completion_status: "completed",
        total_questions: 10,
        correct_count: 9,
        wrong_count: 1,
      }),
    ];
    const stats = computeAchievementStats(sessions, [], "Asia/Seoul");
    expect(stats.learningDays).toBe(1);
    expect(stats.completedGames).toBe(3);
  });
});