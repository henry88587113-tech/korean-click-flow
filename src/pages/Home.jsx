import React from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import InstantQuizHero from "@/components/home/InstantQuizHero";
import LandingHero from "@/components/home/LandingHero";
import HomeRewardsBanner from "@/components/home/HomeRewardsBanner";
import HomeRecruit2027Banner from "@/components/home/HomeRecruit2027Banner";
import Home3dTownSection from "@/components/home/Home3dTownSection";
import HomeSentenceGuideBanner from "@/components/home/HomeSentenceGuideBanner";
import HomeHowToPlaySection from "@/components/home/HomeHowToPlaySection";
import HomeAiEscapeSection from "@/components/home/HomeAiEscapeSection";
import HomeLearningFlow from "@/components/home/HomeLearningFlow";
import HomeTextbookPreview from "@/components/home/HomeTextbookPreview";
import InstantPlaySection from "@/components/home/InstantPlaySection";
import HomeClassPreview from "@/components/home/HomeClassPreview";
import HomeConsultCta from "@/components/home/HomeConsultCta";
import HomeRecords from "@/components/home/HomeRecords";
import HomeBenefits from "@/components/home/HomeBenefits";
import LandingReviews from "@/components/home/LandingReviews";
import BattleLingoSection from "@/components/home/BattleLingoSection";
import HomeFinalCta from "@/components/home/HomeFinalCta";

// 메인 홈페이지: 게임 중심 → 한국어 학습 플랫폼 전체 구조로 재배치.
// 기존 기능(게임·교재·후기·BattleLingo)은 그대로 사용하고 섹션 배치만 정리한다.
export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        {/* 첫 화면 최상단(above the fold): 로그인 없이 1문제 바로 풀기 — 이탈률 91.3% → 첫 터치 만들기 */}
        <InstantQuizHero />
        <LandingHero />
        <HomeRewardsBanner />
        <HomeRecruit2027Banner />
        <Home3dTownSection />
        <HomeSentenceGuideBanner />
        <HomeHowToPlaySection />
        <HomeAiEscapeSection />
        <HomeLearningFlow />
        <HomeTextbookPreview />
        <InstantPlaySection />
        <HomeClassPreview />
        <HomeConsultCta />
        <HomeRecords />
        <HomeBenefits />
        <LandingReviews />
        <BattleLingoSection />
        <HomeFinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}