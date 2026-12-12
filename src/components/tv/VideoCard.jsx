import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Play } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { getCategoryLabelKey } from "@/lib/tvCategories";
import useTvAutoThumbnail from "@/hooks/useTvAutoThumbnail";

/**
 * 말문클릭 TV 영상 카드.
 * - 16:9 썸네일 (커스텀 우선 → hqdefault 기본, maxres 확인되면 업그레이드)
 * - 카테고리 badge / 제목 / 짧은 설명 / 등록일 / ▶ 재생 icon
 * - 클릭 시 /tv/:slug 이동
 */
export default function VideoCard({ video }) {
  const { t } = useI18n();
  const { src: thumbSrc, handleError: handleThumbError } = useTvAutoThumbnail(
    video?.custom_thumbnail_url,
    video?.youtube_video_id
  );

  if (!video) return null;
  const date = video.published_at || video.created_date || "";
  const categoryLabel = t(getCategoryLabelKey(video.category));

  return (
    <Link
      to={`/tv/${video.slug}`}
      className="group block overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
        <img
          src={thumbSrc}
          onError={handleThumbError}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
        <div
          className="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/10"
          aria-hidden="true"
        />
        <span
          className="absolute inset-0 m-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/60 text-white shadow-lg transition-transform duration-200 group-hover:scale-105"
          aria-hidden="true"
        >
          <Play className="h-5 w-5 translate-x-0.5" fill="currentColor" />
        </span>
        <span className="absolute left-2.5 top-2.5 rounded-full bg-blue-600/95 px-2.5 py-1 text-[11px] font-bold text-white">
          {categoryLabel}
        </span>
      </div>
      <div className="p-4">
        <h3 className="line-clamp-2 break-keep text-sm font-bold text-slate-800 md:text-base">
          {video.title}
        </h3>
        {video.description && (
          <p className="mt-1.5 line-clamp-2 break-keep text-xs leading-relaxed text-slate-500 md:text-sm">
            {video.description}
          </p>
        )}
        {date && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-400">
            <Play className="h-3 w-3" aria-hidden="true" />
            <span>{date.slice(0, 10)}</span>
          </p>
        )}
      </div>
    </Link>
  );
}