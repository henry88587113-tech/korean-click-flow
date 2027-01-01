import React, { Suspense, lazy } from 'react';
import { Toaster as ShadcnToaster } from "@/components/ui/toaster"
import { Toaster as SonnerToaster } from "@/components/ui/sonner"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { HashRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
const Home = lazy(() => import('@/pages/Home'));
const Login = lazy(() => import('@/pages/Login'));
const Register = lazy(() => import('@/pages/Register'));
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'));
const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
const TypingGameIntro = lazy(() => import('@/pages/TypingGameIntro'));
const TypingGameBeginner = lazy(() => import('@/pages/TypingGameBeginner'));
const TypingGameIntermediate = lazy(() => import('@/pages/TypingGameIntermediate'));
const TypingGameAdvanced = lazy(() => import('@/pages/TypingGameAdvanced'));
const SentenceOrderGameBeginner = lazy(() => import('@/pages/SentenceOrderGameBeginner'));
const SentenceOrderGamePage = lazy(() => import('@/pages/SentenceOrderGamePage'));
const SentenceOrderGameIntro = lazy(() => import('@/pages/SentenceOrderGameIntro'));
const FillBlankGameIntro = lazy(() => import('@/pages/FillBlankGameIntro'));
const FillBlankGamePage = lazy(() => import('@/pages/FillBlankGamePage'));
const GameLearning = lazy(() => import('@/pages/GameLearning'));
const PracticeBuilder = lazy(() => import('@/pages/PracticeBuilder'));
const StudentDashboard = lazy(() => import('@/pages/StudentDashboard'));
const AutoCoursePage = lazy(() => import('@/pages/AutoCoursePage'));
// 📝🪪🚪 2027 2단계 — 레벨 종합 시험 · 내 학생증 · 목요일 방탈출
const LevelExamPage = lazy(() => import('@/pages/LevelExamPage'));
const MyStudentIdPage = lazy(() => import('@/pages/MyStudentIdPage'));
const ThursdayEscapePage = lazy(() => import('@/pages/ThursdayEscapePage'));
const ThursdayEscapeRelayPage = lazy(() => import('@/pages/ThursdayEscapeRelayPage'));
const VerifyStudentIdPage = lazy(() => import('@/pages/VerifyStudentIdPage'));
// 🎓💬💼 2027 3단계 — 1년 수료증 · 짝꿍 2분 대화 · 말문클릭 취업센터
const MyCertificatePage = lazy(() => import('@/pages/MyCertificatePage'));
const VerifyCertificatePage = lazy(() => import('@/pages/VerifyCertificatePage'));
const BuddyChatPage = lazy(() => import('@/pages/BuddyChatPage'));
const CareerCenterPage = lazy(() => import('@/pages/CareerCenterPage'));
const AdminDashboard = lazy(() => import('@/pages/AdminDashboard'));
const Recruit2027Page = lazy(() => import('@/pages/Recruit2027Page'));
// 🇲🇲 2026-12-30 코리언클릭 미얀마 2027 · 말하기·자격증·취업 도전반 — 미얀마어 기본 전용 신청 페이지 (#/recruit-mm)
const RecruitMyanmarPage = lazy(() => import('@/pages/RecruitMyanmarPage'));
const Kc2027LevelTestPage = lazy(() => import('@/pages/Kc2027LevelTestPage'));
const LevelAssessmentIntro = lazy(() => import('@/pages/LevelAssessmentIntro'));
const LevelAssessmentRunner = lazy(() => import('@/pages/LevelAssessmentRunner'));
import ProtectedRoute from '@/components/ProtectedRoute';
import LastPlayTracker from '@/components/common/LastPlayTracker';
import AdminRoute from '@/components/AdminRoute';
import { Navigate } from 'react-router-dom';
const NoticeListPage = lazy(() => import('@/pages/NoticeListPage'));
const NoticeDetailPage = lazy(() => import('@/pages/NoticeDetailPage'));
const AdminPromotionVideoListPage = lazy(() => import('@/pages/AdminPromotionVideoListPage'));
const AdminPromotionVideoFormPage = lazy(() => import('@/pages/AdminPromotionVideoFormPage'));
const AdminNoticeListPage = lazy(() => import('@/pages/AdminNoticeListPage'));
const AdminNoticeFormPage = lazy(() => import('@/pages/AdminNoticeFormPage'));
const TikitakaGameIntro = lazy(() => import('@/pages/TikitakaGameIntro'));
const TikitakaGamePage = lazy(() => import('@/pages/TikitakaGamePage'));
const ListeningGameIntro = lazy(() => import('@/pages/ListeningGameIntro'));
const ListeningGamePage = lazy(() => import('@/pages/ListeningGamePage'));
const DictationGameIntro = lazy(() => import('@/pages/DictationGameIntro'));
const DictationGamePage = lazy(() => import('@/pages/DictationGamePage'));
const RankingsPage = lazy(() => import('@/pages/RankingsPage'));
// 🏆 학습 보상 — 연속 출석 불꽃 · 비환전 학습 별 꾸미기 상점 · 주간 리그 · 30일 완주 목표(로그인 없이도 이 기기 기록으로 동작)
const RewardsPage = lazy(() => import('@/pages/RewardsPage'));
// 🍚 싸이월드 레트로 픽셀 미니룸 (v1.1.95) — #/miniroom(내 방) · #/miniroom/:roomId(친구 방) · 100% 무료 체험 모드
const MiniRoomPage = lazy(() => import('@/pages/MiniRoomPage'));
// 🏙️ 미니 서울 (Mini Seoul) (v1.3.0) — #/town(내 미니룸 현관문 밖 ZEP 스타일 픽셀 마을 · 8곳 포털 · 강아지샵·소품가게 · 100% 무료 · ₩0)
const TownPage = lazy(() => import('@/pages/TownPage'));
// 👾 몬스터 단어 막기 (Word Defense) — 2026-12-28 정식 탑재 (시제 45 + 뜻 66 · 3단계 안내 · 10개 언어)
const WordDefensePage = lazy(() => import('@/pages/WordDefensePage'));
// 🧩 링고 매치 · 🌧️ 링고 클릭: 워드 레인 — 2026-12-28 정식 탑재 (주은 님 기획 v2 · MP3 138개 · BGM ₩0)
const LingoGamePage = lazy(() => import('@/pages/LingoGamePage'));
const HangulRoulettePage = lazy(() => import('@/pages/HangulRoulettePage'));
// 🎰 일상 짝꿍 동사 룰렛 100쌍 · 🗣️ 4단계 자동 입트임 드릴 · 🔄 한국어 동사 활용 룰렛 — 2026-12-31 정식 탑재
const RouletteGamePage = lazy(() => import('@/pages/RouletteGamePage'));
// 🐝 한·영 스펠링 비 (Spelling Bee) — 2026-12-29 정식 탑재 (한국어 60 + English 60 · 공용 엔진 · 정적 MP3 240 · 통합 이력)
const SpellingBeePage = lazy(() => import('@/pages/SpellingBeePage'));
const WrongNotebookPage = lazy(() => import('@/pages/WrongNotebookPage'));
const NotificationsPage = lazy(() => import('@/pages/NotificationsPage'));
// 📬 선생님 메시지 — 선생님 ↔ 학생 양방향 자동 번역 메신저(로그인 학생 전용)
const TeacherMessagesPage = lazy(() => import('@/pages/TeacherMessagesPage'));
const GameStartPage = lazy(() => import('@/pages/GameStartPage'));
import WordRushDormantScreen from '@/components/games/WordRushDormantScreen';
const VerbTypingSamplePreview = lazy(() => import('@/pages/VerbTypingSamplePreview'));
const VerbTypingGamePage = lazy(() => import('@/pages/VerbTypingGamePage'));
const ImageWordTypingIntro = lazy(() => import('@/pages/ImageWordTypingIntro'));
const ImageWordTypingGamePage = lazy(() => import('@/pages/ImageWordTypingGamePage'));
const ImageWordTypingV6PilotPage = lazy(() => import('@/pages/ImageWordTypingV6PilotPage'));
const WrongSentenceGamePage = lazy(() => import('@/pages/WrongSentenceGamePage'));
const WordMatchGameIntro = lazy(() => import('@/pages/WordMatchGameIntro'));
const WordMatchGamePage = lazy(() => import('@/pages/WordMatchGamePage'));
const WordPuzzleGameIntro = lazy(() => import('@/pages/WordPuzzleGameIntro'));
const WordPuzzleGamePage = lazy(() => import('@/pages/WordPuzzleGamePage'));
const SupportCenterPage = lazy(() => import('@/pages/SupportCenterPage'));
const ReviewsPage = lazy(() => import('@/pages/ReviewsPage'));
const VerifyPage = lazy(() => import('@/pages/VerifyPage'));
const RefundPolicyPage = lazy(() => import('@/pages/RefundPolicyPage'));
const TermsPage = lazy(() => import('@/pages/TermsPage'));
const PrivacyPolicyPage = lazy(() => import('@/pages/PrivacyPolicyPage'));
import VisitorPresenceTracker from '@/components/VisitorPresenceTracker';
import SignupAttributionTracker from '@/components/SignupAttributionTracker';
import SignupConsentRecorder from '@/components/auth/SignupConsentRecorder';
import GuestPostGameCta from '@/components/games/GuestPostGameCta';
import FaqChatbotLauncher from '@/components/chatbot/FaqChatbotLauncher';
import { BgmController } from '@/components/common/BackgroundMusic';
import GameProfileGate from '@/components/games/GameProfileGate';
const PremiumCheckoutPage = lazy(() => import('@/pages/PremiumCheckoutPage'));
const PremiumSuccessPage = lazy(() => import('@/pages/PremiumSuccessPage'));
const PartnerApplyPage = lazy(() => import('@/pages/PartnerApplyPage'));
const PartnerDashboardPage = lazy(() => import('@/pages/PartnerDashboardPage'));
const MalmoonApplyPage = lazy(() => import('@/pages/MalmoonApplyPage'));
// 가맹점(프랜차이즈) — 본사 · 가맹점 · 가맹 신청
const FranchiseApplyPage = lazy(() => import('@/pages/franchise/FranchiseApplyPage'));
const HqPage = lazy(() => import('@/pages/franchise/HqPage'));
const AcademyLoginPage = lazy(() => import('@/pages/franchise/AcademyLoginPage'));
const AcademyDashboardPage = lazy(() => import('@/pages/franchise/AcademyDashboardPage'));
import SalesRefTracker from '@/components/partner/SalesRefTracker';
import PartnerReferralTracker from '@/components/partner/PartnerReferralTracker';
import InitialConsonantAIPilotPage from '@/features/initialConsonantAI/InitialConsonantAIPilotPage';
const SentenceChainAIGamePage = lazy(() => import('@/pages/SentenceChainAIGamePage'));
const SentenceTransformGameIntro = lazy(() => import('@/pages/SentenceTransformGameIntro'));
const SentenceTransformGamePage = lazy(() => import('@/pages/SentenceTransformGamePage'));
const SurveyPage = lazy(() => import('@/pages/SurveyPage'));
const Survey = lazy(() => import('@/pages/Survey'));
const AiTutorPage = lazy(() => import('@/pages/AiTutorPage'));
const EscapePage = lazy(() => import('@/pages/EscapePage'));
// ⚔️ 실시간 대결방 · 16:9 멀티 핸드폰 중계화면 (#37941)
const BattleLobby = lazy(() => import('@/pages/battle/BattleLobby'));
const BattleStage = lazy(() => import('@/pages/battle/BattleStage'));
const BattleJoin = lazy(() => import('@/pages/battle/BattleJoin'));
import SurveyErrorBoundary from '@/components/survey/SurveyErrorBoundary';
const TextbookLibraryPage = lazy(() => import('@/pages/TextbookLibraryPage'));
const TextbookReaderPage = lazy(() => import('@/pages/TextbookReaderPage'));
const ListenAndRepeatPage = lazy(() => import('@/pages/ListenAndRepeatPage'));
const KoreanExamsPage = lazy(() => import('@/pages/KoreanExamsPage'));
const KoreanExamDetailPage = lazy(() => import('@/pages/KoreanExamDetailPage'));
const ExamIntroPage = lazy(() => import('@/pages/ExamIntroPage'));
const ExamTrialPage = lazy(() => import('@/pages/ExamTrialPage'));
import ExamTrialSignupTracker from '@/components/exams/ExamTrialSignupTracker';
import ScheduledCallWatcher from '@/components/system/ScheduledCallWatcher';
const KoreanLevelTestPage = lazy(() => import('@/pages/KoreanLevelTestPage'));
const KoreanExamResultPage = lazy(() => import('@/pages/KoreanExamResultPage'));
const ListenRepeatBooksPage = lazy(() => import('@/pages/ListenRepeatBooksPage'));
const ListenRepeatBookDetailPage = lazy(() => import('@/pages/ListenRepeatBookDetailPage'));
const AboutPage = lazy(() => import('@/pages/AboutPage'));
const ClassroomPage = lazy(() => import('@/pages/ClassroomPage'));
const SentenceGuidePage = lazy(() => import('@/pages/SentenceGuidePage'));
const ClassGuidePage = lazy(() => import('@/pages/ClassGuidePage'));
const MalmoonClickTVPage = lazy(() => import('@/pages/MalmoonClickTVPage'));
const VideoDetailPage = lazy(() => import('@/pages/VideoDetailPage'));
const AdminVideosPage = lazy(() => import('@/pages/admin/AdminVideosPage'));
// 📝 TOPIK I·II 실전 게임 (게임 학습 → TOPIK 실전)
const TopikGameIntro = lazy(() => import('@/pages/TopikGameIntro'));
const TopikMockPage = lazy(() => import('@/pages/TopikMockPage'));
const TopikGamePage = lazy(() => import('@/pages/TopikGamePage'));
// Add page imports here

// 🔗 v1.2.0 — 옛 모집 링크(#/recruit)로 들어와도 404 없이 즉시 2027 신청 화면(#/recruit-2027)으로 이동
//   · 물음표 쿼리(?lang=en · ?from=...)와 #해시는 그대로 이어 붙인다
const RecruitLegacyRedirect = () => {
  const loc = useLocation();
  return <Navigate to={{ pathname: '/recruit-2027', search: loc.search, hash: loc.hash }} replace />;
};

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError } = useAuth();

  // IMPORTANT: auth_required must not trigger a global hard redirect.
  // Public routes (Home, game intros, notices, etc.) must remain usable as a
  // guest even when an expired/stale Base44 token arrives from an external
  // browser handoff. ProtectedRoute/AdminRoute already own the login gate for
  // routes that actually require authentication.

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError && authError.type === 'user_not_registered') {
    return <UserNotRegisteredError />;
  }
  // Render the main app
  return (
    <>
    <ScheduledCallWatcher />
    <LastPlayTracker />
    <VisitorPresenceTracker />
    <SignupAttributionTracker />
    <SignupConsentRecorder />
    <GuestPostGameCta />
    <PartnerReferralTracker />
    <SalesRefTracker />
    <ExamTrialSignupTracker />
    <FaqChatbotLauncher />
    <GameProfileGate>
    <Suspense fallback={<div className="fixed inset-0 flex items-center justify-center"><div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-800" /></div>}>
    <Routes>
      {/* Add your page Route elements here */}
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/games/typing" element={<TypingGameIntro />} />
      <Route path="/games/typing/beginner" element={<TypingGameBeginner />} />
      <Route path="/games/typing/intermediate" element={<TypingGameIntermediate />} />
      <Route path="/games/typing/advanced" element={<TypingGameAdvanced />} />
      <Route path="/games/sentence-order" element={<SentenceOrderGameIntro />} />
      <Route path="/games/sentence-order/beginner" element={<SentenceOrderGameBeginner />} />
      <Route path="/games/sentence-order/intermediate" element={<SentenceOrderGamePage difficulty="intermediate" />} />
      <Route path="/games/sentence-order/advanced" element={<SentenceOrderGamePage difficulty="advanced" />} />
      <Route path="/games/fill-blank" element={<FillBlankGameIntro />} />
      <Route path="/games/fill-blank/beginner" element={<FillBlankGamePage difficulty="beginner" />} />
      <Route path="/games/fill-blank/intermediate" element={<FillBlankGamePage difficulty="intermediate" />} />
      <Route path="/games/fill-blank/advanced" element={<FillBlankGamePage difficulty="advanced" />} />
      <Route path="/games/tikitaka" element={<TikitakaGameIntro />} />
      <Route path="/games/tikitaka/beginner" element={<TikitakaGamePage difficulty="beginner" />} />
      <Route path="/games/tikitaka/intermediate" element={<TikitakaGamePage difficulty="intermediate" />} />
      <Route path="/games/tikitaka/advanced" element={<TikitakaGamePage difficulty="advanced" />} />
      <Route path="/games/listening" element={<ListeningGameIntro />} />
      <Route path="/games/listening/beginner" element={<ListeningGamePage difficulty="beginner" />} />
      <Route path="/games/listening/intermediate" element={<ListeningGamePage difficulty="intermediate" />} />
      <Route path="/games/listening/advanced" element={<ListeningGamePage difficulty="advanced" />} />
      <Route path="/games/listening-dictation" element={<DictationGameIntro />} />
      <Route path="/games/listening-dictation/beginner" element={<DictationGamePage difficulty="beginner" />} />
      <Route path="/games/listening-dictation/intermediate" element={<DictationGamePage difficulty="intermediate" />} />
      <Route path="/games/listening-dictation/advanced" element={<DictationGamePage difficulty="advanced" />} />
      <Route path="/games/image-word-typing" element={<ImageWordTypingIntro />} />
      <Route path="/games/image-word-typing/beginner" element={<ImageWordTypingGamePage difficulty="beginner" />} />
      <Route path="/games/image-word-typing/intermediate" element={<ImageWordTypingGamePage difficulty="intermediate" />} />
      <Route path="/games/image-word-typing/advanced" element={<ImageWordTypingGamePage difficulty="advanced" />} />
      <Route path="/games/image-word-typing/intermediate_advanced" element={<ImageWordTypingGamePage difficulty="intermediate_advanced" />} />
      <Route path="/games/image-word-typing/v6-pilot/:difficulty" element={<ImageWordTypingV6PilotPage />} />
      <Route path="/games/wrong-sentence/:difficulty" element={<WrongSentenceGamePage />} />
      <Route path="/games/word-match" element={<WordMatchGameIntro />} />
      <Route path="/games/word-match/beginner" element={<WordMatchGamePage difficulty="beginner" />} />
      <Route path="/games/word-match/intermediate_advanced" element={<WordMatchGamePage difficulty="intermediate_advanced" />} />
      <Route path="/games/word-puzzle" element={<WordPuzzleGameIntro />} />
      <Route path="/games/word-puzzle/beginner" element={<WordPuzzleGamePage difficulty="beginner" />} />
      <Route path="/games/word-puzzle/intermediate" element={<WordPuzzleGamePage difficulty="intermediate" />} />
      <Route path="/games/word-puzzle/advanced" element={<WordPuzzleGamePage difficulty="advanced" />} />
      <Route path="/games/word-puzzle/intermediate_advanced" element={<WordPuzzleGamePage difficulty="intermediate_advanced" />} />
      {/* 👾 몬스터 단어 막기 (Word Defense) — 게임 목록 카드·#/defense 별칭 모두 이 화면으로 */}
      <Route path="/games/word-defense" element={<WordDefensePage />} />
      <Route path="/defense" element={<Navigate to="/games/word-defense" replace />} />
      {/* 🧩 링고 매치 · 🌧️ 링고 클릭: 워드 레인 — 2026-12-28 정식 탑재 (MP3 138개 · BGM 자동 덕킹 · 학습 보상/통합 이력 자동 합산) */}
      <Route path="/games/lingo-match" element={<LingoGamePage game="lingo-match" />} />
      <Route path="/games/word-rain" element={<LingoGamePage game="word-rain" />} />
      <Route path="/games/hangul-roulette" element={<HangulRoulettePage />} />
      {/* 🎰 일상 짝꿍 동사 룰렛 100쌍 · 🗣️ 4단계 자동 입트임 드릴 · 🔄 한국어 동사 활용 룰렛 — 2026-12-31 정식 탑재 */}
      <Route path="/games/collocation-roulette" element={<RouletteGamePage game="collocation-roulette" />} />
      <Route path="/games/pattern-drill" element={<RouletteGamePage game="pattern-drill" />} />
      <Route path="/games/verb-roulette" element={<RouletteGamePage game="verb-roulette" />} />
      {/* 🎬 K-드라마 말투 변신 — 2026-12-31 정식 탑재 (10상황 × 4말투 = 40문장 · 말투 퀴즈 · 🎤 따라 말하기) */}
      <Route path="/games/kdrama-tone" element={<RouletteGamePage game="kdrama-tone" />} />
      {/* 🎰 전국 팔도 사투리 룰렛 — 2026-12-31 정식 탑재 (6지역 × 6상황 = 36표현 · 감속 틱 룰렛 · 🎤 따라 말하고 발음 체크 · 지역 퀴즈 · 밥 한 끼 6컷) */}
      <Route path="/games/satoori-roulette" element={<RouletteGamePage game="satoori-roulette" />} />
      {/* 🐝 한·영 스펠링 비 (Spelling Bee) — 2026-12-29 정식 탑재 */}
      <Route path="/games/spelling-bee" element={<SpellingBeePage />} />
      {/* sentence_transform compatibility routes.
          Current catalog uses /games/sentence-transform directly, but old/stale Base44
          preview bundles may still navigate to /games/start/sentence_transform or
          underscore/legacy variants. Keep every alias scoped to sentence_transform only. */}
      <Route path="/games/start/sentence_transform" element={<Navigate to="/games/sentence-transform" replace />} />
      <Route path="/games/start/sentence-transform" element={<Navigate to="/games/sentence-transform" replace />} />
      <Route path="/games/start/sentence_transform/beginner" element={<Navigate to="/games/sentence-transform/beginner" replace />} />
      <Route path="/games/start/sentence_transform/intermediate_advanced" element={<Navigate to="/games/sentence-transform/intermediate_advanced" replace />} />
      <Route path="/games/sentence_transform" element={<Navigate to="/games/sentence-transform" replace />} />
      <Route path="/games/sentence_transform/beginner" element={<Navigate to="/games/sentence-transform/beginner" replace />} />
      <Route path="/games/sentence_transform/intermediate_advanced" element={<Navigate to="/games/sentence-transform/intermediate_advanced" replace />} />
      <Route path="/games/sentence-transform/intermediate-advanced" element={<Navigate to="/games/sentence-transform/intermediate_advanced" replace />} />
      <Route path="/games/start/:gameCode" element={<GameStartPage />} />
      <Route path="/games/word-rush" element={<WordRushDormantScreen />} />
      {/* 📝 TOPIK I·II 실전 게임 — 소개 → 급수별 실전(topik1 | topik2) */}
      <Route path="/topik-game" element={<TopikGameIntro />} />
      <Route path="/topik-game/topik1" element={<TopikGamePage level="topik1" />} />
      <Route path="/topik-game/topik2" element={<TopikGamePage level="topik2" />} />
      <Route path="/topik-game/:level" element={<TopikGamePage level="topik1" />} />
      <Route path="/games/topik" element={<Navigate to="/topik-game" replace />} />
      <Route path="/games/topik-game" element={<Navigate to="/topik-game" replace />} />
      {/* 🏛️ TOPIK 실전 모의 시험장 — 로그인 없이도 응시 가능(로그인 시 topik_mock_results·learning_logs 저장) */}
      <Route path="/topik-mock" element={<TopikMockPage />} />
      <Route path="/rankings" element={<RankingsPage />} />
      <Route path="/rewards" element={<RewardsPage />} />
      <Route path="/wrong-notebook" element={<WrongNotebookPage />} />
      <Route path="/games" element={<GameLearning />} />
      <Route path="/ai-tutor" element={<AiTutorPage />} />
      <Route path="/escape" element={<EscapePage />} />
      {/* 🚪 목요일 방탈출 — 학생 입장(?room=CODE&lang=ko) · 16:9 중계(줌 화면 공유) */}
      <Route path="/thursday-escape" element={<ThursdayEscapePage />} />
      <Route path="/thursday-escape/relay" element={<ThursdayEscapeRelayPage />} />
      {/* 🪪 학생증 진위 확인 (고유 번호 KC-ID-2027-XXXX) */}
      <Route path="/verify/student-id/:code" element={<VerifyStudentIdPage />} />
      {/* 🎓 1년 수료증 진위 확인 (고유 번호 KC-CERT-2027-XXXX) */}
      <Route path="/verify/certificate/:code" element={<VerifyCertificatePage />} />
      {/* 💼 말문클릭 취업센터 (공개 — 인재 풀·공고 보드·로그인한 학생 인재 카드 설정) */}
      <Route path="/career-center" element={<CareerCenterPage />} />
      {/* ⚔️ 실시간 대결방 — 방 만들기·관리 / 중계화면·학생 화면은 네비게이션 없이 전체 화면(줌 화면 공유·폰 입장) */}
      <Route path="/battle" element={<BattleLobby />} />
      <Route path="/battle/s/:code" element={<BattleStage />} />
      <Route path="/battle/j/:code" element={<BattleJoin />} />
      <Route path="/practice" element={<PracticeBuilder />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/login" replace />} />}>
        <Route path="/my-learning" element={<StudentDashboard />} />
        <Route path="/auto-course" element={<AutoCoursePage />} />
        <Route path="/level-exam" element={<LevelExamPage />} />
        <Route path="/my-student-id" element={<MyStudentIdPage />} />
        <Route path="/my-certificate" element={<MyCertificatePage />} />
        <Route path="/buddy-chat" element={<BuddyChatPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/teacher-messages" element={<TeacherMessagesPage />} />
        <Route path="/korean-exams/:examId/result/:attemptId" element={<KoreanExamResultPage />} />
        <Route path="/level-test" element={<LevelAssessmentIntro />} />
        <Route path="/level-test/run" element={<LevelAssessmentRunner />} />
        <Route path="/games/verb-typing/beginner" element={<VerbTypingGamePage difficulty="beginner" />} />
        <Route path="/games/verb-typing/intermediate" element={<VerbTypingGamePage difficulty="intermediate" />} />
        <Route path="/games/verb-typing/advanced" element={<VerbTypingGamePage difficulty="advanced" />} />
        <Route path="/games/verb-typing" element={<VerbTypingGamePage difficulty="beginner" />} />
        <Route path="/partner/apply" element={<PartnerApplyPage />} />
        <Route path="/partner/dashboard" element={<PartnerDashboardPage />} />
        <Route path="/apply" element={<MalmoonApplyPage />} />
      </Route>
      {/* 가맹점(프랜차이즈) — 공개: 신청 · 가맹점 로그인 / 본사: #/hq */}
      <Route path="/franchise/apply" element={<FranchiseApplyPage />} />
      <Route path="/academy/apply" element={<Navigate to="/franchise/apply" replace />} />
      <Route path="/academy" element={<AcademyLoginPage />} />
      <Route path="/academy/join/:code" element={<AcademyLoginPage />} />
      <Route path="/academy/dashboard" element={<AcademyDashboardPage />} />
      <Route path="/branch/dashboard" element={<Navigate to="/academy/dashboard" replace />} />
      <Route path="/hq" element={<HqPage />} />
      <Route path="/admin/hq" element={<Navigate to="/hq" replace />} />
      <Route path="/notices" element={<NoticeListPage />} />
      <Route path="/notices/:id" element={<NoticeDetailPage />} />
      <Route path="/admin/promotion-videos" element={<AdminRoute><AdminPromotionVideoListPage /></AdminRoute>} />
      <Route path="/admin/promotion-videos/new" element={<AdminRoute><AdminPromotionVideoFormPage /></AdminRoute>} />
      <Route path="/admin/promotion-videos/:id/edit" element={<AdminRoute><AdminPromotionVideoFormPage /></AdminRoute>} />
      <Route path="/admin/notices" element={<AdminRoute><AdminNoticeListPage /></AdminRoute>} />
      <Route path="/admin/notices/new" element={<AdminRoute><AdminNoticeFormPage /></AdminRoute>} />
      <Route path="/admin/notices/:id/edit" element={<AdminRoute><AdminNoticeFormPage /></AdminRoute>} />
      <Route path="/preview/verb-typing-sample" element={<AdminRoute><VerbTypingSamplePreview /></AdminRoute>} />
      <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
      <Route path="/support" element={<SupportCenterPage />} />
      <Route path="/reviews" element={<ReviewsPage />} />
      {/* 🍚 싸이월드 레트로 픽셀 미니룸 — 내 방(#/miniroom) · 친구 방(#/miniroom/:roomId) · 로그인 없이 무료 체험 */}
      <Route path="/miniroom" element={<MiniRoomPage />} />
      <Route path="/miniroom/:roomId" element={<MiniRoomPage />} />
      {/* 🏙️ 미니 서울 (Mini Seoul) — 내 미니룸 현관문 밖 ZEP 스타일 픽셀 마을(은행·카페·편의점·병원·학교·강아지샵·소품가게) · 100% 무료 */}
      <Route path="/town" element={<TownPage />} />
      <Route path="/refund-policy" element={<RefundPolicyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/privacy" element={<PrivacyPolicyPage />} />
      <Route path="/premium" element={<PremiumCheckoutPage />} />
      <Route path="/premium/success" element={<PremiumSuccessPage />} />
      <Route path="/verify/student-card/:code" element={<VerifyPage kind="student-card" />} />
      <Route path="/games/sentence-transform" element={<SentenceTransformGameIntro />} />
      <Route path="/games/sentence-transform/beginner" element={<SentenceTransformGamePage difficulty="beginner" />} />
      <Route path="/games/sentence-transform/intermediate_advanced" element={<SentenceTransformGamePage difficulty="intermediate_advanced" />} />
      <Route path="/games/pilot/initial-consonant-ai" element={<InitialConsonantAIPilotPage />} />
      <Route path="/games/pilot/sentence-chain-ai" element={<SentenceChainAIGamePage />} />
      <Route path="/survey" element={<SurveyErrorBoundary><Survey /></SurveyErrorBoundary>} />
      <Route path="/textbooks" element={<TextbookLibraryPage />} />
      <Route path="/textbooks/:slug/read" element={<TextbookReaderPage />} />
      <Route path="/listen-and-repeat" element={<ListenAndRepeatPage />} />
      <Route path="/korean-exams" element={<KoreanExamsPage />} />
      <Route path="/korean-exams/:examId" element={<KoreanExamDetailPage />} />
      <Route path="/korean-exams/:examId/intro" element={<ExamIntroPage />} />
      <Route path="/korean-exams/:examId/trial" element={<ExamTrialPage />} />
      <Route path="/korean-level-test" element={<KoreanLevelTestPage />} />
      {/* 📝 2027 입학 레벨테스트(Pre) · 4주(Mid4) · 8주(Mid8) · 12주(Post12) — KC2027-STD-V1 (동일 난이도 · 향상 그래프 · 연구 동의 연동) */}
      <Route path="/kc2027-level-test" element={<Kc2027LevelTestPage />} />
      <Route path="/listen-repeat-books" element={<ListenRepeatBooksPage />} />
      <Route path="/listen-repeat-books/:id" element={<ListenRepeatBookDetailPage />} />
      <Route path="/survey/:slug" element={<SurveyErrorBoundary><SurveyPage /></SurveyErrorBoundary>} />
      <Route path="/tv" element={<MalmoonClickTVPage />} />
      <Route path="/tv/:slug" element={<VideoDetailPage />} />
      <Route path="/admin/videos" element={<AdminRoute><AdminVideosPage /></AdminRoute>} />
      <Route path="/admin/listen-repeat-books" element={<AdminRoute><AdminDashboard initialActive="listen-repeat-books" /></AdminRoute>} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/classroom" element={<ClassroomPage />} />
      <Route path="/sentence-guide" element={<SentenceGuidePage />} />
      <Route path="/recruit" element={<RecruitLegacyRedirect />} />
      <Route path="/recruit-2027" element={<Recruit2027Page />} />
      {/* 🇲🇲 미얀마 2027 전용 모집·신청 — 미얀마어 기본(한·영 토글) · 기존 recruit_applications_2027 에 track/src/lang 태그 저장 */}
      <Route path="/recruit-mm" element={<RecruitMyanmarPage />} />
      <Route path="/classes" element={<ClassGuidePage />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
    </Suspense>
    </GameProfileGate>
    </>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <BgmController />
          <AuthenticatedApp />
        </Router>
        <ShadcnToaster />
        <SonnerToaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App