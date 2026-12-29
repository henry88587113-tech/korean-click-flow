import React from "react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import VisitorCatchHero from "@/components/home/VisitorCatchHero";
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

// 🎯 2026-12-29 방문자 잡기 홈 — 첫 화면은 「1버튼 + 4큰카드 + 더보기」 3층만.
//    기존 홈 섹션(즉시 퀴즈·히어로·교재·후기·BattleLingo·앱 설치 배너 등)은 하나도 삭제하지 않고
//    3층 📂 더보기(전체 메뉴) 접힘 안에 그대로 보존한다.
export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        <VisitorCatchHero>
          {/* 기존 홈 섹션 전부 — 3층 📂 더보기(전체 메뉴)를 펼치면 그대로 보인다 (삭제 0) */}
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
        </VisitorCatchHero>
      </main>
      <SiteFooter />
    </div>
  );
}
