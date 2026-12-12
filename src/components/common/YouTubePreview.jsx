import { getYouTubeEmbedUrl } from "@/lib/youtubeUtils";
import ResponsiveYouTubeEmbed from "@/components/common/ResponsiveYouTubeEmbed";

/**
 * 입력된 YouTube URL로부터 임베드 미리보기를 표시. 잘못된 URL이면 null 반환.
 */
export default function YouTubePreview({ youtubeUrl, title }) {
  const embedUrl = getYouTubeEmbedUrl(youtubeUrl);
  if (!embedUrl) return null;
  return <ResponsiveYouTubeEmbed embedUrl={embedUrl} title={title || "영상 미리보기"} />;
}