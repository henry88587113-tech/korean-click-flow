/**
 * 16:9 반응형 YouTube 임베드. 자동 재생 없음, lazy 로딩, 안전 속성 적용.
 */
export default function ResponsiveYouTubeEmbed({ embedUrl, title, className = "" }) {
  if (!embedUrl) return null;
  return (
    <div
      className={`relative w-full overflow-hidden rounded-2xl bg-black ${className}`}
      style={{ aspectRatio: "16 / 9" }}
    >
      <iframe
        src={embedUrl}
        title={title || "YouTube 영상"}
        loading="lazy"
        className="absolute inset-0 h-full w-full border-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}