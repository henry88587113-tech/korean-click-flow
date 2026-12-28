import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminSectionBoundary from "@/components/admin/AdminSectionBoundary";
import AdminOverviewTab from "@/components/admin/tabs/AdminOverviewTab";
import AdminMembersTab from "@/components/admin/tabs/AdminMembersTab";
import AdminRankingTab from "@/components/admin/tabs/AdminRankingTab";
import LearningAnalyticsSection from "@/components/admin/LearningAnalyticsSection";
import LearningActivityAnalyticsSection from "@/components/admin/LearningActivityAnalyticsSection";
import AdminLearningGrowthSection from "@/components/admin/growth/AdminLearningGrowthSection";
import QuestionBankSection from "@/components/admin/QuestionBankSection";
import TextbookManagementSection from "@/components/admin/TextbookManagementSection";
import ExamManagementSection from "@/components/admin/ExamManagementSection";
import ExamCommunitySection from "@/components/admin/ExamCommunitySection";
import ListenRepeatBookManagementSection from "@/components/admin/ListenRepeatBookManagementSection";
import ListenRepeatAnalyticsSection from "@/components/admin/ListenRepeatAnalyticsSection";
import VisitorAnalyticsSection from "@/components/admin/VisitorAnalyticsSection";
import ReviewManagementSection from "@/components/admin/ReviewManagementSection";
import NoticeManagementSection from "@/components/admin/NoticeManagementSection";
import CertificateManagementSection from "@/components/admin/CertificateManagementSection";
import QnaChatbotSection from "@/components/admin/QnaChatbotSection";
import NotificationManagementSection from "@/components/admin/NotificationManagementSection";
import PromotionVideoManagementSection from "@/components/admin/PromotionVideoManagementSection";
import VideoManagementSection from "@/components/admin/VideoManagementSection";
import StudentCardManagementSection from "@/components/admin/StudentCardManagementSection";
import CertificateTemplateManagementSection from "@/components/admin/CertificateTemplateManagementSection";
import MembershipManagementSection from "@/components/admin/MembershipManagementSection";
import StudentPartnerSection from "@/components/admin/StudentPartnerSection";
import AdminSurveySection from "@/components/admin/AdminSurveySection";
import AdminHomeworkSection from "@/components/admin/homework/AdminHomeworkSection";
import AiCallAdminSection from "@/components/admin/AiCallAdminSection";
import GameUiThemeSection from "@/components/admin/GameUiThemeSection";
import UsageGuideButton from "@/components/help/UsageGuide";
import ClassroomTrafficLightSection from "@/components/admin/ClassroomTrafficLightSection";
import AdminStudyProgressSection from "@/components/admin/AdminStudyProgressSection";
import AdminThursdayEscapeSection from "@/components/admin/AdminThursdayEscapeSection";
import AdminStudentIdsSection from "@/components/admin/AdminStudentIdsSection";
import AdminCareerSection from "@/components/admin/AdminCareerSection";
import Recruit2027Section from "@/components/admin/Recruit2027Section";
import KoenSpeakSection from "@/components/admin/KoenSpeakSection";
import StudentMessengerSection from "@/components/admin/StudentMessengerSection";
import UnifiedHistorySection from "@/components/admin/UnifiedHistorySection";

const sectionMap = {
  "unified-history": UnifiedHistorySection,
  messenger: StudentMessengerSection,
  "koen-speak": KoenSpeakSection,
  recruit2027: Recruit2027Section,
  classroom: ClassroomTrafficLightSection,
  "study-progress": AdminStudyProgressSection,
  "thu-escape": AdminThursdayEscapeSection,
  "student-ids": AdminStudentIdsSection,
  career: AdminCareerSection,
  "ai-calls": AiCallAdminSection,
  "game-theme": GameUiThemeSection,
  analytics: LearningAnalyticsSection,
  activity: LearningActivityAnalyticsSection,
  growth: AdminLearningGrowthSection,
  homework: AdminHomeworkSection,
  questions: QuestionBankSection,
  textbooks: TextbookManagementSection,
  exams: ExamManagementSection,
  "exam-community": ExamCommunitySection,
  "listen-repeat-books": ListenRepeatBookManagementSection,
  "listen-repeat-analytics": ListenRepeatAnalyticsSection,
  visitors: VisitorAnalyticsSection,
  reviews: ReviewManagementSection,
  notices: NoticeManagementSection,
  certificates: CertificateManagementSection,
  "student-cards": StudentCardManagementSection,
  qna: QnaChatbotSection,
  notifications: NotificationManagementSection,
  "promo-videos": PromotionVideoManagementSection,
  "videos": VideoManagementSection,
  "cert-templates": CertificateTemplateManagementSection,
  membership: MembershipManagementSection,
  partners: StudentPartnerSection,
  surveys: AdminSurveySection,
};

const titleMap = {
  overview: "전체 현황",
  "unified-history": "📊 전체 학생 통합 이력 (5대 앱 합산)",
  recruit2027: "📋 2027 모집현황 (코리언클릭 국제교육원)",
  classroom: "🎓 교실·불빛길 신호등 현황",
  "study-progress": "🎓 주 3회 자동 학습 이행 현황 (신호등 · 3·6·9·12개월 변화)",
  messenger: "📨 학생 전달함 (선생님 ↔ 학생 양방향 자동 번역 · ₩0)",
  "thu-escape": "🚪 목요일 방탈출 — 초급반 / 중급반 방 시작",
  "student-ids": "🪪 2027 정식 승인 · 학생증 · 1년 수료증",
  career: "💼 말문클릭 취업센터 (문의 · 인재 풀 · 공고)",
  "koen-speak": "🎙️ 한영 입트임 이력 (교정 · 오답률 향상 추이)",
  "ai-calls": "📞 AI 전화 배정·실시간 현황",
  "game-theme": "🎨 게임 UI 테마 (A/B/C)",
  members: "회원 관리",
  analytics: "학습 분석",
  activity: "학습 활동 분석",
  growth: "📈 학습 성장 분석",
  homework: "📝 숙제 분석·미완료 관리",
  questions: "문제은행",
  textbooks: "교재 관리",
  exams: "시험 관리",
  "exam-community": "시험 후기·공유",
  "listen-repeat-books": "🎧 듣고 따라 말하기 교재 관리",
  "listen-repeat-analytics": "🎧 듣고 따라 말하기 분석",
  visitors: "방문자 분석",
  ranking: "랭킹 관리",
  reviews: "후기·별점",
  notices: "공지사항 관리",
  certificates: "학생증·시험·수료증",
  "student-cards": "학생증 관리",
  qna: "Q&A·AI 챗봇",
  notifications: "알림 발송",
  "promo-videos": "홍보영상 관리",
  "videos": "말문클릭 TV 영상 관리",
  "cert-templates": "수료증 템플릿 관리",
  membership: "멤버십·가격 관리",
  partners: "Student Partner",
  surveys: "설문조사 관리",
};

const VALID_ADMIN_SECTIONS = new Set([
  "overview",
  "unified-history",
  "messenger",
  "koen-speak",
  "recruit2027",
  "classroom",
  "study-progress",
  "thu-escape",
  "student-ids",
  "career",
  "ai-calls",
  "game-theme",
  "members",
  "analytics",
  "activity",
  "growth",
  "homework",
  "questions",
  "textbooks",
  "exams",
  "exam-community",
  "listen-repeat-books",
  "listen-repeat-analytics",
  "visitors",
  "ranking",
  "reviews",
  "certificates",
  "student-cards",
  "qna",
  "notifications",
  "promo-videos",
  "videos",
  "notices",
  "cert-templates",
  "membership",
  "partners",
  "surveys",
]);

export default function AdminDashboard({ initialActive }) {
  const location = useLocation();
  const [active, setActive] = useState(() => {
    if (initialActive) return initialActive;
    // 라우터 기준 section 값을 먼저 확인해, 최초 렌더에서 다른 메뉴를 조회하지 않도록 한다.
    try {
      const s = new URLSearchParams(location.search).get("section");
      if (s && VALID_ADMIN_SECTIONS.has(s)) return s;
    } catch {}
    return "overview";
  });
  useEffect(() => {
    if (initialActive) return;
    try {
      const s = new URLSearchParams(location.search).get("section");
      if (s && VALID_ADMIN_SECTIONS.has(s)) setActive(s);
    } catch {}
  }, [location.search, initialActive]);
  // 메뉴별 데이터 조회는 각 탭 컴포넌트로 분리한다.
  // 여기서 훅을 실행하면 선택하지 않은 메뉴의 조회까지 매번 실행되므로 금지.
  const renderSection = () => {
    switch (active) {
      case "overview":
        return <AdminOverviewTab onNavigate={setActive} />;
      case "members":
        return <AdminMembersTab />;
      case "student-cards":
        return <StudentCardManagementSection />;
      case "ranking":
        return <AdminRankingTab onMemberClick={(uid) => { setActive("members"); }} />;
      case "reviews":
        return <ReviewManagementSection onMemberClick={(uid) => { setActive("members"); }} />;
      case "certificates":
        return <CertificateManagementSection onNavigate={setActive} />;
      default: {
        const Section = sectionMap[active];
        return Section ? <Section /> : null;
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4">
          <Link
            to="/"
            aria-label="말문클릭 홈으로 이동"
            className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 hover:opacity-80"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-white">
              <span className="text-sm font-bold">관</span>
            </span>
            <span className="text-lg font-bold text-slate-800">
              말문<span className="text-blue-600">클릭</span> 관리자
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm font-semibold text-slate-500 sm:block">
              관리자 대시보드
            </span>
            <UsageGuideButton
              guideId={active === "game-theme" ? "admin-theme" : "admin"}
              testId="admin-usage-guide"
            />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-8 md:py-10">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">관리자 대시보드</h1>
            <p className="mt-2 text-sm text-slate-600 md:text-base">
              말문클릭 회원, 학습, 문제 및 운영 현황을 관리합니다.
            </p>
          </div>
          <UsageGuideButton
            guideId={active === "game-theme" ? "admin-theme" : "admin"}
            testId="admin-usage-guide-inline"
          />
        </div>

        <div className="flex flex-col gap-6 md:flex-row">
          <AdminSidebar active={active} onChange={setActive} />
          <div className="min-w-0 flex-1">
            {active !== "promo-videos" && active !== "notices" && active !== "cert-templates" && active !== "videos" && (
              <div className="mb-4">
                <h2 className="text-lg font-bold text-slate-800">{titleMap[active]}</h2>
              </div>
            )}
            <AdminSectionBoundary key={active}>
              {renderSection()}
            </AdminSectionBoundary>
          </div>
        </div>
      </div>
    </div>
  );
}