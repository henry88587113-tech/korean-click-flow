import { Link } from "react-router-dom";
import { Pin, Video, CalendarDays } from "lucide-react";
import { getNoticePreview, formatDate, formatDateRange } from "@/lib/noticeUtils";
import { getYouTubeThumbnailUrl } from "@/lib/youtubeUtils";
import { useI18n } from "@/i18n/I18nContext";

export default function NoticeCard({ notice }) {
  const { t } = useI18n();
  const uploadedThumb = notice.imageUrls && notice.imageUrls[0];
  // 업로드 이미지가 없을 때만 YouTube 영상 썸네일 사용 (없으면 "" → 기존 placeholder 유지)
  const youtubeSource = notice.youtubeUrl || notice.embedUrl;
  const youtubeThumb = !uploadedThumb && youtubeSource ? getYouTubeThumbnailUrl(youtubeSource) : "";
  const thumb = uploadedThumb || youtubeThumb || "";
  const hasVideo = !!notice.embedUrl;
  const eventRange = formatDateRange(notice.eventStartAt, notice.eventEndAt);
  return (
    <Link
      to={`/notices/${notice.id}`}
      className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
        {thumb ? (
          <img src={thumb} alt={notice.title} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-blue-100 to-emerald-100">
            <span className="text-sm font-semibold text-blue-400">말문클릭</span>
          </div>
        )}
        {notice.isPinned && (
          <span className="absolute start-2 top-2 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-white">
            <Pin className="h-3 w-3" /> {t("p2.notice.pinned")}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">{notice.category}</span>
          {hasVideo && <span className="inline-flex items-center text-slate-400" aria-label="Video"><Video className="h-3 w-3" /></span>}
        </div>
        <h3 className="mt-2 break-keep text-base font-bold text-slate-800">{notice.title}</h3>
        <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">{getNoticePreview(notice.content, 80)}</p>
        {eventRange && <p className="mt-2 flex items-center gap-1 text-xs text-slate-500"><CalendarDays className="h-3 w-3" /> {eventRange}</p>}
        <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
          <span>{formatDate(notice.publishAt || notice.created_date)}</span>
          <span className="font-semibold text-blue-600">{t("p2.notice.viewDetail")}</span>
        </div>
      </div>
    </Link>
  );
}