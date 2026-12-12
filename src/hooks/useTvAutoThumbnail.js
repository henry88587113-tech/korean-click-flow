import { useEffect, useState } from "react";
import {
  getYouTubeThumbnailUrl,
  getYouTubeThumbnailFallbackUrl,
  probeYouTubeMaxresThumbnail,
} from "@/lib/youtube";

/**
 * 말문클릭 TV 자동 썸네일 훅.
 * - custom_thumbnail_url 최우선
 * - 없으면 항상 존재하는 hqdefault를 기본 표시 (회색 placeholder 방지)
 * - maxresdefault가 실제 고해상도 이미지일 때만 조용히 업그레이드
 * - 로드 실패 시 hqdefault로 fallback
 */
export default function useTvAutoThumbnail(customThumbnailUrl, videoId) {
  const [src, setSrc] = useState(
    () => customThumbnailUrl || getYouTubeThumbnailUrl(videoId)
  );

  useEffect(() => {
    setSrc(customThumbnailUrl || getYouTubeThumbnailUrl(videoId));
  }, [customThumbnailUrl, videoId]);

  useEffect(() => {
    if (customThumbnailUrl || !videoId) return undefined;
    let cancelled = false;
    probeYouTubeMaxresThumbnail(videoId).then((maxres) => {
      if (!cancelled && maxres) setSrc(maxres);
    });
    return () => {
      cancelled = true;
    };
  }, [customThumbnailUrl, videoId]);

  const handleError = () => {
    const fallback = getYouTubeThumbnailFallbackUrl(videoId);
    if (fallback && src !== fallback) setSrc(fallback);
  };

  return { src, handleError };
}