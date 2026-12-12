import React from "react";
import { useI18n } from "@/i18n/I18nContext";
import VideoCard from "@/components/tv/VideoCard";

/**
 * 영상 상세 하단 "관련 영상" (최대 3개, 현재 영상 제외, published만).
 * 관련 목록은 Backend(getPublicVideo)에서 같은 category 우선으로 계산해 전달한다.
 */
export default function RelatedVideos({ videos }) {
  const { t } = useI18n();
  if (!videos || videos.length === 0) return null;

  return (
    <section className="mt-12">
      <h2 className="break-keep text-lg font-extrabold text-slate-800 md:text-xl">
        {t("p5.tv.relatedTitle")}
      </h2>
      <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {videos.slice(0, 3).map((video) => (
          <VideoCard key={video.id} video={video} />
        ))}
      </div>
    </section>
  );
}