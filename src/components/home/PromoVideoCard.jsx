import { Play } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

export default function PromoVideoCard({
  videoUrl = "",
  title = "",
  readyLabel = "",
  onPlayClick,
}) {
  const { t } = useI18n();
  const displayTitle = title || t("p2.home.guideVideoTitle");
  const displayReady = readyLabel || t("p2.home.guideVideoReady");

  if (videoUrl) {
    return (
      <div className="aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-xl">
        <video
          className="h-full w-full"
          controls
          preload="none"
          playsInline
        >
          <source src={videoUrl} />
          {displayTitle}
        </video>
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`${displayTitle} — ${displayReady}`}
      className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-blue-100 via-white to-emerald-100 shadow-xl"
    >
      {/* 장식용 패턴 */}
      <div className="absolute inset-0 opacity-30" aria-hidden="true">
        <div className="absolute start-6 top-6 h-2 w-20 rounded-full bg-blue-200" />
        <div className="absolute start-6 top-12 h-2 w-32 rounded-full bg-emerald-200" />
        <div className="absolute bottom-8 end-8 h-2 w-24 rounded-full bg-blue-200" />
      </div>

      <div className="relative z-10 text-center">
        <button
          type="button"
          onClick={onPlayClick}
          aria-label={t("p2.home.guideVideoReady")}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg ring-8 ring-blue-100 transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300"
        >
          <Play className="h-7 w-7 translate-x-0.5" fill="currentColor" />
        </button>
        <p className="mt-4 rounded-full bg-white/80 px-4 py-1.5 text-sm font-semibold text-slate-700 backdrop-blur">
          {displayTitle}
        </p>
        <p className="mt-2 text-xs font-medium text-slate-500">{displayReady}</p>
      </div>
    </div>
  );
}