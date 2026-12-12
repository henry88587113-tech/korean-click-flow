import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import Reveal from "@/components/home/Reveal";
import PromoVideoCard from "@/components/home/PromoVideoCard";
import ResponsiveYouTubeEmbed from "@/components/common/ResponsiveYouTubeEmbed";
import { base44 } from "@/api/base44Client";
import { useI18n } from "@/i18n/I18nContext";

export default function HomePromoVideo() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [video, setVideo] = useState(undefined);
  const [error, setError] = useState(false);

  const POINTS = [
    t("p2.home.guidePoint1"),
    t("p2.home.guidePoint2"),
    t("p2.home.guidePoint3"),
    t("p2.home.guidePoint4"),
    t("p2.home.guidePoint5"),
  ];

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await base44.entities.PromotionVideo.filter({ isPublished: true }, "sortOrder", 50);
        if (cancelled) return;
        const visible = (list || []).filter((v) => v.status !== "draft");
        const sorted = visible.slice().sort((a, b) => {
          const so = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
          if (so !== 0) return so;
          return new Date(b.updated_date || 0).getTime() - new Date(a.updated_date || 0).getTime();
        });
        setVideo(sorted[0] || null);
      } catch {
        if (!cancelled) { setError(true); setVideo(null); }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const renderVideoArea = () => {
    if (video === undefined) {
      return <div className="w-full rounded-2xl border border-slate-200 bg-slate-100 animate-pulse" style={{ aspectRatio: "16 / 9" }} aria-label={t("p2.home.guideVideoLoading")} />;
    }
    if (error) {
      return (
        <div className="flex aspect-video items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-6 text-center text-sm text-slate-500">
          {t("p2.home.guideVideoError")}
        </div>
      );
    }
    if (video) {
      return (
        <div>
          <ResponsiveYouTubeEmbed embedUrl={video.embedUrl} title={video.title} />
          <h3 className="mt-4 text-lg font-bold text-slate-800">{video.title}</h3>
          {video.description && <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">{video.description}</p>}
        </div>
      );
    }
    return (
      <PromoVideoCard
        title={t("p2.home.guideVideoTitle")}
        readyLabel={t("p2.home.guideVideoReady")}
        onPlayClick={() => toast({ title: t("p2.home.guideVideoReady"), description: t("p2.home.guideVideoReadyDesc") })}
      />
    );
  };

  return (
    <section id="guide" className="scroll-mt-20 bg-slate-50 py-16 md:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 md:grid-cols-2">
        <Reveal>{renderVideoArea()}</Reveal>
        <Reveal delay={100}>
          <div>
            <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">{t("p2.home.guideTitle")}</h2>
            <ul className="mt-6 space-y-3">
              {POINTS.map((p) => (
                <li key={p} className="flex items-start gap-3 text-base text-slate-700">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <Check className="h-4 w-4" />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <Link to="/games" className="mt-8 inline-block">
              <Button className="bg-blue-600 px-6 py-3 text-base hover:bg-blue-700">{t("p2.home.guideCta")}</Button>
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}