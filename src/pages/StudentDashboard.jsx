import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { isSafeGameReturnPath } from "@/lib/gamePlayPaths";
import SiteHeader from "@/components/SiteHeader";
import StudentProfileCard from "@/components/student/StudentProfileCard";
import LevelAssessmentSection from "@/components/student/LevelAssessmentSection";
import LearningSummaryCards from "@/components/student/LearningSummaryCards";
import GameOverviewSection from "@/components/student/GameOverviewSection";
import StudentTimeWindowCard from "@/components/student/StudentTimeWindowCard";
import GameLearningBreakdownSection from "@/components/student/GameLearningBreakdownSection";
import LearningHistorySection from "@/components/student/LearningHistorySection";
import GrowthAnalysisSection from "@/components/student/GrowthAnalysisSection";
import MyGrowthJourney from "@/components/student/MyGrowthJourney";
import MyKoreanJourneyCard from "@/components/student/MyKoreanJourneyCard";
import KoreanGrowthCard from "@/components/student/KoreanGrowthCard";
import TopikEstimateSection from "@/components/student/TopikEstimateSection";
import LearningActivitySection from "@/components/student/activity/LearningActivitySection";
import AchievementStatusSection from "@/components/student/AchievementStatusSection";
import StudentIdStatusSection from "@/components/student/StudentIdStatusSection";
import CertificateListSection from "@/components/student/CertificateListSection";
import MyIssuanceSummary from "@/components/student/MyIssuanceSummary";
import GameAnswerReview from "@/components/student/GameAnswerReview";
import RelayAnswerReview from "@/components/student/RelayAnswerReview";
import MyRankingSection from "@/components/student/MyRankingSection";
import MyReviewsSection from "@/components/student/MyReviewsSection";
import MyLearningTabBar, { MY_LEARNING_TABS } from "@/components/student/MyLearningTabBar";
import TeacherMessagesEntryCard from "@/components/student/TeacherMessagesEntryCard";
import MyTextbooksSection from "@/components/student/textbooks/MyTextbooksSection";
import ListenRepeatMySection from "@/components/student/ListenRepeatMySection";
import ExamRecordsSection from "@/components/student/ExamRecordsSection";
import BugReportDialog from "@/components/student/BugReportDialog";
import { useMyLearningStats } from "@/hooks/useMyLearningStats";
import { useMyRanking } from "@/hooks/useMyRanking";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/lib/AuthContext";
import { computeStudentSummary } from "@/lib/studentLearningSummary";
import MembershipBanner from "@/components/membership/MembershipBanner";
import PremiumLockCard from "@/components/membership/PremiumLockCard";
import PremiumDashboardSection from "@/components/membership/premium/PremiumDashboardSection";
import {
  getMembershipType,
  isProfileComplete,
  isPremiumFeatureLocked,
  MEMBERSHIP_TYPES,
  PREMIUM_FEATURES,
} from "@/lib/membershipAccess";
import { useI18n } from "@/i18n/I18nContext";
import StudentPartnerRecruitmentCard from "@/components/student/StudentPartnerRecruitmentCard";
import AccountDeletionSection from "@/components/student/AccountDeletionSection";
import SiteShareButton from "@/components/SiteShareButton";
import MyWrongNotebookCard from "@/components/student/MyWrongNotebookCard";
import UnifiedHistoryTab from "@/components/student/UnifiedHistoryTab";
import ClassroomLightPathCard from "@/components/student/ClassroomLightPathCard";
import ClassroomMilestoneCard from "@/components/student/ClassroomMilestoneCard";
import UnifiedStudyCard from "@/components/student/UnifiedStudyCard";
import AutoStudySection from "@/components/student/AutoStudySection";
import Phase2EntryCards from "@/components/student/Phase2EntryCards";
import Phase3EntryCards from "@/components/student/Phase3EntryCards";
import MissedStudyAlertCard from "@/components/student/MissedStudyAlertCard";
import TopikMockGuideCard from "@/components/student/TopikMockGuideCard";
import LearningNavigationSection from "@/components/student/LearningNavigationSection";
import Class60Section from "@/components/student/Class60Section";
import OnboardingVideoBanner from "@/components/student/OnboardingVideoBanner";
import MyGrowthSection from "@/components/student/MyGrowthSection";
import MiniRoomEntryCard from "@/components/student/MiniRoomEntryCard";

const VALID_TAB_KEYS = new Set(MY_LEARNING_TABS.map((t) => t.key));

function resolveTab(raw) {
  return VALID_TAB_KEYS.has(raw) ? raw : "overview";
}

export default function StudentDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get("view");
  const clientSessionId = searchParams.get("client_session_id");
  const learningSessionId = searchParams.get("learning_session_id");

  // 단판 오답보기: 기존 동작 유지(탭과 무관).
  if (view === "answers" && clientSessionId) {
    return <GameAnswerReview clientSessionId={clientSessionId} />;
  }

  // 릴레이 오답보기: LearningSession.result_summary 기반 서브 화면(탭과 무관).
  if (view === "relay-answers" && learningSessionId) {
    return <RelayAnswerReview learningSessionId={learningSessionId} />;
  }

  return (
    <StudentDashboardContent
      searchParams={searchParams}
      setSearchParams={setSearchParams}
    />
  );
}

function StudentDashboardContent({ searchParams, setSearchParams }) {
  // 기존 데이터 조회·통계·랭킹 계산 로직은 그대로 유지(한 번 로드 후 탭 전환에 재사용).
  const {
    sessions,
    allSessions,
    listenSessions,
    stats,
    gameOverview,
    loading,
    error,
    partialError,
    refetch,
  } = useMyLearningStats();
  const rankingState = useMyRanking();
  const { profile, accountStatus, fetchProfile } = useUserProfile();
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const membership = getMembershipType({ user, accountStatus, isAuthenticated });
  const showPremiumLocks =
    membership === MEMBERSHIP_TYPES.FREE || membership === MEMBERSHIP_TYPES.FREE_EDUCATION;
  const showPremiumDashboard =
    membership === MEMBERSHIP_TYPES.PREMIUM || membership === MEMBERSHIP_TYPES.ADMIN;
  const profileCompleteFlag = isProfileComplete(profile).complete;
  const navigate = useNavigate();
  const returnTo = searchParams.get("returnTo");

  // 프로필 완성 후 원래 시작하려던 게임으로 복귀(내부 /games 경로만 허용).
  useEffect(() => {
    if (!profileCompleteFlag) return;
    if (!isSafeGameReturnPath(returnTo)) return;
    navigate(returnTo, { replace: true });
  }, [profileCompleteFlag, returnTo, navigate]);
  const summary = useMemo(
    () => computeStudentSummary(sessions, "Asia/Seoul"),
    [sessions]
  );

  // 기존 말문클릭 학습 세션을 통합 기록으로 한 번 가져오기 — 중복 id 는 건너뜀.
  const unifiedSeed = useMemo(
    () =>
      (allSessions || [])
        .filter((s) => !s.completion_status || s.completion_status === "completed")
        .map((s) => {
          const total = Number(s.total_questions) || 0;
          const correct = Number(s.correct_count) || 0;
          const game =
            Array.isArray(s.game_types) && s.game_types.length
              ? s.game_types[0]
              : s.game_type || "game";
          return {
            id: `malmun:${s.id}`,
            site: "malmun",
            game,
            at: s.ended_at || s.created_date,
            // 옛 기록의 이상값(3시간 초과)은 1분으로 보정해 그래프가 망가지지 않게 한다.
            minutes: (() => {
              const sec = Number(s.active_duration_seconds) || 0;
              return sec > 0 && sec <= 10800 ? Math.max(1, Math.round(sec / 60)) : 1;
            })(),
            score: Math.round(Number(s.ranking_points) || 0),
            total,
            accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
          };
        }),
    [allSessions]
  );

  const activeTab = useMemo(
    () => resolveTab(searchParams.get("tab")),
    [searchParams]
  );

  // 버그 신고 Dialog 상태.
  const [bugDialogOpen, setBugDialogOpen] = useState(false);

  // 탭 전환: URL query에 tab 반영. replace=false(기본)로 뒤로/앞으로 이동 지원.
  // search param 변경만으로 pathname이 바뀌지 않아 페이지 최상단으로 스크롤되지 않음.
  const handleTabChange = (key) => {
    setSearchParams({ tab: key });
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />

      <div className="mx-auto max-w-6xl px-4 py-10 md:py-14">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">{t("mypage.myLearning")}</h1>
          <p className="mt-3 text-sm text-slate-600 md:text-base">
            {t("mypage.summary")}
          </p>
          {/* 공유하기 — 친구에게 말문클릭을 알려 주는 버튼 (모바일 공유 시트 · PC 링크 복사) */}
          <div className="mt-4 flex justify-center">
            <SiteShareButton
              size="sm"
              text={t("share.mypageText")}
              className="rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm hover:border-blue-400 hover:text-blue-600"
            />
          </div>
        </div>

        <div>
          {/* 🎬 2027 시작 안내 영상(90초) 배너 — 마이페이지 맨 위 (60분 수업 카드보다 위) */}
          <OnboardingVideoBanner />
          {/* 🎓 2027 레벨별 주 3회 × 60분 자동 수업 + ⭐ 오늘 한 줄 후기 + 🎬 게임 영상 숙제 링크 (마이페이지 맨 위) */}
          <Class60Section />
          {/* 🍚 2027-01-01 v1.1.95 — 내 픽셀 미니룸 진입 카드 1개 (작게 · 아래 학생 화면 그대로 보존) */}
          <MiniRoomEntryCard />
          {/* 🧭 2027 학습 내비게이션 — 밀린 숙제 배너 · Day1→2→3→목 Zoom→3D 시험 · 오늘의 15분 3단계 · 주간 필수 미션 · 오답→웹진 · 권한 분리 */}
          <LearningNavigationSection />
          {/* 📈 2027 Wave 3-B — 나의 향상 그래프(주차별 정확도·풀이량 · Pre→Mid→Post · 5대 앱 합산) + 🔬 익명 연구 활용 동의(기본 false) */}
          <MyGrowthSection />
          {/* 📬 선생님 메시지 — 선생님이 보낸 알림·학습 리포트(양방향 자동 번역) + 안 읽은 빨간 배지 */}
          <TeacherMessagesEntryCard />
          {/* 🎓 2027 자동 학습 (1단계) — 주 3회 스케줄 · 오늘의 15분 코스 · 3·6·9·12개월 성장 리포트 (마이페이지 맨 위) */}
          <AutoStudySection />
          {/* 🔔 초반 3주 이탈 방지 — 미접속 1줄 알림 (약속 요일을 놓쳤을 때만) */}
          <MissedStudyAlertCard />
          {/* 📝🪪🚪 2단계 원스톱 진입 카드 3장 — 레벨 종합 시험 · 내 학생증 · 목요일 방탈출 */}
          <Phase2EntryCards />
          {/* 🎓💬💼 3단계 진입 카드 3장 — 1년 수료증 · 짝꿍 2분 대화 · 말문클릭 취업센터 */}
          <Phase3EntryCards />
          {/* 🏛️ TOPIK 실전 모의 시험장 — 진입 카드 + 3단계 불빛 순서 가이드 */}
          <TopikMockGuideCard />
        </div>

        <div className="mt-6">
          {/* 📚 통합 공부 현황 — 말문클릭 공부 + 말문 월드 시험을 한 장에 모으고, 부족하면 코칭 배너로 알려 준다 */}
          <UnifiedStudyCard
            stats={stats}
            allSessions={allSessions}
            listenSessions={listenSessions}
            statsLoading={loading}
          />
        </div>

        <div className="mt-6">
          {/* 💡 4칸 불빛 순서 공부 길 — 로그인한 학생에게 마이페이지 맨 위에 크게 보여 준다 */}
          <ClassroomLightPathCard />
        </div>

        <div className="mt-6">
          {/* 🌱 3·6·12개월 변화 기록 카드 — 불빛길 바로 아래 */}
          <ClassroomMilestoneCard />
        </div>

        <div className="mt-6">
          <MembershipBanner membership={membership} profileComplete={profileCompleteFlag} />
        </div>

        {partialError && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            <span>듣기 학습 기록을 불러오지 못했습니다. 기존 기록은 그대로 표시됩니다.</span>
            <button
              type="button"
              onClick={refetch}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-700 hover:bg-amber-100"
            >
              다시 시도
            </button>
          </div>
        )}

        <StudentPartnerRecruitmentCard />

        <MyLearningTabBar active={activeTab} onChange={handleTabChange} />

        <div className="mt-6 space-y-6">
          {activeTab === "overview" && (
            <>
              <StudentProfileCard
                autoOpen={searchParams.get("openProfile") === "1"}
                onProfileSaved={fetchProfile}
              />
              <LevelAssessmentSection />
              <LearningSummaryCards stats={stats} loading={loading} />
              <StudentTimeWindowCard sessions={allSessions} />
              <LearningHistorySection
                sessions={sessions}
                listenSessions={listenSessions}
                loading={loading}
                error={error}
                onRetry={refetch}
                variant="recent"
                recentLimit={5}
                usePagedHistory
              />
              {showPremiumLocks && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-base font-bold text-slate-800">{t("membership.benefits")}</h2>
                  <p className="mt-1 break-keep text-sm text-slate-600">
                    {t("membership.premiumFeatureDesc")} · {t("studentCard.title")}·{t("certificate.title")} {t("membership.premiumRequired")}
                  </p>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {PREMIUM_FEATURES.map((f) =>
                      isPremiumFeatureLocked(membership, f.key) ? (
                        <PremiumLockCard key={f.key} feature={f} membership={membership} />
                      ) : null
                    )}
                  </div>
                </div>
              )}
              <AccountDeletionSection />
            </>
          )}

          {activeTab === "unified" && (
            <UnifiedHistoryTab
              email={user?.email || ""}
              seed={unifiedSeed}
              seedKey={`${unifiedSeed.length}:${allSessions[0]?.id || ""}`}
            />
          )}

          {activeTab === "games" && (
            <>
              <GameOverviewSection gameOverview={gameOverview} loading={loading} />
              <GameLearningBreakdownSection sessions={allSessions} />
            </>
          )}

          {activeTab === "history" && (
            <LearningHistorySection
              sessions={sessions}
              listenSessions={listenSessions}
              loading={loading}
              error={error}
              onRetry={refetch}
              variant="full"
              pageSize={10}
              usePagedHistory
            />
          )}

          {activeTab === "listen" && <ListenRepeatMySection />}

          {activeTab === "textbooks" && <MyTextbooksSection />}

          {activeTab === "ranking" && (
            <MyRankingSection
              ranking={rankingState.ranking}
              loading={rankingState.loading}
              error={rankingState.error}
              refetch={rankingState.refetch}
            />
          )}

          {activeTab === "exams" && <ExamRecordsSection />}

          {activeTab === "growth" && (
            <>
              <MyKoreanJourneyCard sessions={allSessions} />
              <MyGrowthJourney />
              <KoreanGrowthCard sessions={allSessions} />
              <LearningActivitySection sessions={allSessions} />
              <GrowthAnalysisSection sessions={allSessions} />
              <TopikEstimateSection />
            </>
          )}

          {activeTab === "achievements" && (
            <>
              {showPremiumDashboard && <PremiumDashboardSection />}
              <MyIssuanceSummary />
              <AchievementStatusSection summary={summary} ranking={rankingState.ranking} />
              <StudentIdStatusSection />
              <CertificateListSection />
            </>
          )}

          {activeTab === "overview" && (
            <MyReviewsSection />
          )}

          {/* 오답노트 진입점(마이페이지) — 게임에서 틀린 문제 다시 풀기 */}
          <div className="mt-2">
            <MyWrongNotebookCard />
          </div>

          {/* 오류·버그 신고 진입점(마이페이지) */}
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setBugDialogOpen(true)}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-600 transition hover:border-red-300 hover:bg-red-50/30"
            >
              <span className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-50 text-red-500">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4"><path d="M8 2l1.5 2h5L16 2"/><path d="M12 4v4"/><circle cx="12" cy="14" r="8"/><path d="M12 10v4"/></svg>
                </span>
                {t("support.bugReport")}
              </span>
              <span className="text-xs text-slate-400">{t("support.writeBug")} →</span>
            </button>
          </div>
        </div>

        <BugReportDialog open={bugDialogOpen} onOpenChange={setBugDialogOpen} currentPath="/my-learning" />
      </div>
    </div>
  );
}