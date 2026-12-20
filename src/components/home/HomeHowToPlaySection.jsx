import React, { useEffect, useRef, useState } from "react";
import { Play, X, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * HomeHowToPlaySection — 메인 화면 '🎬 How to Play (Video Guide)' 섹션.
 *  · 왼쪽: 제목·설명 + [▶ 사용 가이드 영상 보기] 버튼 + [🌐 PLAY ON 3D 월드 바로가기] 큰 버튼
 *  · 오른쪽: 영상 썸네일(클릭하면 모달로 재생)
 *  · 영상: public/videos/malmun-game-guide-en.mp4 (실제 게임 플레이로 만든 영어 가이드, 자체 호스팅)
 *  · 월드 버튼: PLAY ON 3D 허브(https://henry88587113-tech.github.io/playon-3d/#/) 새 탭.
 *  문구는 p10.howto.* i18n 키를 쓴다(10개 언어).
 */
const WORLD_URL = "https://henry88587113-tech.github.io/playon-3d/#/";

export default function HomeHowToPlaySection() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const videoRef = useRef(null);
  const closeRef = useRef(null);

  const videoSrc = `${import.meta.env.BASE_URL}videos/malmun-game-guide-en.mp4`;
  const poster = `${import.meta.env.BASE_URL}videos/malmun-game-guide-en-poster.jpg`;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus?.();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  const close = () => {
    try {
      videoRef.current?.pause();
    } catch (e) {
      /* noop */
    }
    setOpen(false);
  };

  return (
    <section className="relative overflow-hidden bg-white py-10 md:py-14" data-testid="home-howto-section">
      <div className="mx-auto max-w-6xl px-4">
        <div className="grid overflow-hidden rounded-3xl border border-indigo-200/70 bg-gradient-to-br from-indigo-50 via-white to-sky-50 shadow-lg shadow-indigo-900/5 lg:grid-cols-[0.95fr_1.05fr]">
          {/* 왼쪽: 카피 + 버튼 */}
          <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-[11.5px] font-extrabold text-white shadow-sm">
              <Sparkles className="h-3.5 w-3.5" /> {t("p10.howto.badge")}
            </span>
            <h2 className="mt-3 break-keep text-2xl font-extrabold text-slate-900 md:text-3xl">
              {t("p10.howto.title")}
            </h2>
            <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600 md:text-[15px]">
              {t("p10.howto.desc")}
            </p>
            <p className="mt-2 text-[11.5px] font-bold text-slate-400">{t("p10.howto.note")}</p>

            <div className="mt-5">
              <button
                type="button"
                onClick={() => setOpen(true)}
                data-testid="home-howto-play-btn"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-[15px] font-extrabold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:brightness-105 sm:w-auto"
              >
                {t("p10.howto.playBtn")}
              </button>
            </div>

            <div className="mt-5 border-t border-indigo-100 pt-4">
              <a
                href={WORLD_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="home-playon3d-world-btn"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3.5 text-[15.5px] font-extrabold text-white shadow-lg shadow-orange-500/25 transition hover:-translate-y-0.5 hover:brightness-105 sm:w-auto"
              >
                {t("p10.howto.worldCta")}
              </a>
              <p className="mt-2 text-[12px] font-semibold text-slate-500">{t("p10.howto.worldSub")}</p>
            </div>
          </div>

          {/* 오른쪽: 영상 썸네일 */}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={t("p10.howto.playBtn")}
            data-testid="home-howto-thumb"
            className="group relative block min-h-[220px] w-full overflow-hidden bg-slate-950 text-left sm:min-h-[280px] lg:min-h-[340px]"
          >
            <img
              src={poster}
              alt={t("p10.howto.modalTitle")}
              className="absolute inset-0 h-full w-full object-cover opacity-90 transition group-hover:scale-[1.02] group-hover:opacity-100"
              loading="lazy"
              draggable="false"
            />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-indigo-700 shadow-2xl transition group-hover:scale-110">
                <Play className="ml-1 h-8 w-8" fill="currentColor" />
              </span>
            </span>
          </button>
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          data-testid="home-howto-video-modal"
          onClick={close}
        >
          <div className="relative w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between gap-2 text-white">
              <p className="text-sm font-extrabold sm:text-base">{t("p10.howto.modalTitle")}</p>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                data-testid="home-howto-video-close"
                aria-label={t("p10.howto.close")}
                className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-extrabold hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                <X className="h-4 w-4" /> {t("p10.howto.close")}
              </button>
            </div>
            <video
              ref={videoRef}
              data-testid="home-howto-video"
              src={videoSrc}
              poster={poster}
              controls
              autoPlay
              playsInline
              preload="metadata"
              className="aspect-video w-full rounded-2xl bg-black shadow-2xl"
            />
          </div>
        </div>
      )}
    </section>
  );
}
