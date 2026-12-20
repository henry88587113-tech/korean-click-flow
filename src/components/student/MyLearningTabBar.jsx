import React, { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/I18nContext";

// label은 i18n 키. 외부에서 label을 직접 사용하는 경우를 위해 한국어 label도 유지.
export const MY_LEARNING_TABS = [
  { key: "overview", label: "학습 요약", tKey: "mypage.summary" },
  // 📊 4개 사이트(배틀링고·영고·말문클릭·PLAY ON 3D) 공용 통합 학습 관리
  { key: "unified", label: "📊 통합 학습 관리" },
  { key: "games", label: "게임별 통계", tKey: "mypage.stats" },
  { key: "listen", label: "🎧 듣고 따라 말하기" },
  { key: "history", label: "학습 이력", tKey: "mypage.recent" },
  { key: "textbooks", label: "내 교재", tKey: "p2.myLearning.tab" },
  { key: "ranking", label: "랭킹", tKey: "mypage.ranking" },
  { key: "growth", label: "성장 분석", tKey: "p4.mypage.growth" },
  { key: "exams", label: "시험 기록" },
  { key: "achievements", label: "업적", tKey: "p4.mypage.achievements" },
];

/**
 * 나의 학습 탭 바. 라벨은 번역 키로 표시.
 * - 데스크톱: 가로 나열(중앙 정렬)
 * - 모바일: 가로 스크롤, 활성 탭 자동 중앙 스크롤
 * - 터치 영역 최소 40px, tablist/tab + aria-selected
 */
export default function MyLearningTabBar({ active, onChange }) {
  const { t } = useI18n();
  const navRef = useRef(null);
  const btnRefs = useRef({});

  useEffect(() => {
    const btn = btnRefs.current[active];
    const nav = navRef.current;
    if (!btn || !nav) return;
    const navRect = nav.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (btnRect.left < navRect.left + 8 || btnRect.right > navRect.right - 8) {
      btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, [active]);

  return (
    <div className="mt-6 -mx-4 px-4 md:mx-0 md:px-0">
      <div className="relative">
        <nav
          ref={navRef}
          role="tablist"
          aria-label={t("mypage.myLearning")}
          className="flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:justify-center md:overflow-visible md:pb-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {MY_LEARNING_TABS.map((tab) => {
            const isActive = active === tab.key;
            return (
              <button
                key={tab.key}
                ref={(el) => {
                  btnRefs.current[tab.key] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChange(tab.key)}
                className={`flex h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600"
                }`}
              >
                {tab.tKey ? t(tab.tKey) : tab.label}
              </button>
            );
          })}
        </nav>
        {/* 모바일 가로 스크롤 힌트(우측 페이드) - 데스크톱에서는 숨김 */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-8 bg-gradient-to-l from-slate-50 to-transparent md:hidden"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}