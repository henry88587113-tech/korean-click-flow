import React, { useState } from "react";
import { useI18n } from "@/i18n/I18nContext";
import { P29_TRANSLATIONS } from "@/i18n/p29-onboarding-video-translations";

/** 2027 시작 안내 영상(90초, v2) — GitHub Pages 공개 호스팅 (비로그인 HTTP 200 · video/mp4 · Range 지원 · ₩0) */
export const KC2027_GUIDE_VIDEO_URL =
  "https://henry88587113-tech.github.io/kc2027-guide/kc2027_onboarding_v2_9x16.mp4";

/** 코리언클릭 톡 (학생 1:1 채팅 PWA) */
export const KC2027_TALK_URL = "https://henry88587113-tech.github.io/koreanclick-talk/";

const ITEM_KEYS = ["item1", "item2", "item3", "item4"];

/**
 * 🎬 2027 시작 안내 영상(90초) 배너 — 마이페이지(#/my-learning) 맨 위, 60분 수업 카드보다 위.
 *
 *  · 한국어 사용자 → 한국어 먼저, 그 밖의 언어 → English 먼저 (bilingual EN/KO)
 *  · 4줄 요약: ① KoreanClick Talk · ② Level Test (30 Qs)
 *             · ③ 3×/week 60-min Class + Day 1/2/3 Game Clip (My Page Step 5)
 *             · ④ KO·EN Speak — 5 min EVERY DAY!
 *  · 큰 [▶ 90초 안내 영상 보기] 버튼 — 새 창(1탭)으로 영상 열기 (로그인 불필요 · ₩0)
 *  · 아래 토글로 다른 언어(한국어 ↔ English) 요약을 펼쳐 볼 수 있다.
 */
export default function OnboardingVideoBanner() {
  const { lang } = useI18n();
  const [showOther, setShowOther] = useState(false);

  const isKo = lang === "ko";
  const primary = isKo ? P29_TRANSLATIONS.ko.onboardingVideo : P29_TRANSLATIONS.en.onboardingVideo;
  const other = isKo ? P29_TRANSLATIONS.en.onboardingVideo : P29_TRANSLATIONS.ko.onboardingVideo;
  const otherCode = isKo ? "en" : "ko";

  return (
    <section
      data-testid="onboarding-video-banner"
      data-lang-primary={isKo ? "ko" : "en"}
      aria-label={primary.title}
      className="mt-6 overflow-hidden rounded-3xl border-2 border-indigo-300 bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 p-4 text-white shadow-xl md:p-5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-black text-white">
          {primary.badge}
        </span>
        <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-[11px] font-black text-amber-950">
          {primary.freeBadge}
        </span>
      </div>

      <h2
        data-testid="onboarding-video-title"
        className="mt-2 break-keep text-xl font-black tracking-tight md:text-2xl"
      >
        {primary.title}
      </h2>
      <p className="mt-1 break-keep text-sm font-semibold text-indigo-50">{primary.sub}</p>

      <ol data-testid="onboarding-video-items" className="mt-3 grid gap-1.5">
        {ITEM_KEYS.map((k, i) => (
          <li
            key={k}
            data-testid={`onboarding-video-item-${i + 1}`}
            className="rounded-2xl bg-white/15 px-3 py-2 ring-1 ring-white/20"
          >
            <div className="text-[14.5px] font-black leading-snug text-white">{primary[`${k}Title`]}</div>
            <div className="mt-0.5 break-keep text-[12px] font-semibold leading-snug text-indigo-50">
              {primary[`${k}Desc`]}
            </div>
          </li>
        ))}
      </ol>

      <a
        data-testid="onboarding-video-btn"
        href={KC2027_GUIDE_VIDEO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-white px-4 text-center text-[17px] font-black text-indigo-700 shadow-lg transition hover:bg-amber-50 active:scale-[0.99]"
      >
        {primary.watchBtn}
      </a>
      <p className="mt-1 text-center text-[11px] font-semibold text-indigo-100">{primary.watchHint}</p>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <a
          data-testid="onboarding-video-talk-link"
          href={KC2027_TALK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[40px] items-center text-[13px] font-black text-white underline decoration-white/50 underline-offset-2"
        >
          {primary.talkLink}
        </a>
        <button
          type="button"
          data-testid="onboarding-video-other-toggle"
          aria-expanded={showOther ? "true" : "false"}
          onClick={() => setShowOther((v) => !v)}
          className="inline-flex min-h-[40px] items-center rounded-full bg-white/20 px-3 text-[12px] font-black text-white hover:bg-white/30"
        >
          {showOther ? primary.otherLangClose : primary.otherLangToggle}
        </button>
      </div>

      {showOther ? (
        <div
          data-testid="onboarding-video-other"
          data-lang={otherCode}
          className="mt-2 rounded-2xl bg-black/20 p-3 ring-1 ring-white/20"
        >
          <p className="text-[13px] font-black text-white">{other.title}</p>
          <p className="mt-0.5 break-keep text-[11.5px] font-semibold text-indigo-100">{other.sub}</p>
          <ol className="mt-1.5 grid gap-1">
            {ITEM_KEYS.map((k, i) => (
              <li key={`other-${k}`} className="break-keep text-[11.5px] font-semibold leading-snug text-indigo-50">
                <span className="font-black text-white">{other[`${k}Title`]}</span> — {other[`${k}Desc`]}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
