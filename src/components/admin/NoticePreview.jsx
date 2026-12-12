import ResponsiveYouTubeEmbed from "@/components/common/ResponsiveYouTubeEmbed";
import { formatDateRange } from "@/lib/noticeUtils";

/**
 * 공지 작성/수정 폼의 실시간 미리보기. 입력값으로 동작한다.
 */
export default function NoticePreview({ notice }) {
  const eventRange = formatDateRange(notice.eventStartAt, notice.eventEndAt);
  const imgs = (notice.imageUrls || []).filter(Boolean);
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">{notice.category || "공지"}</span>
        {notice.isPinned && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">고정</span>}
      </div>
      <h3 className="mt-3 break-keep text-lg font-bold text-slate-800">{notice.title || "제목 미입력"}</h3>
      {eventRange && <p className="mt-1 text-sm text-slate-500">행사 기간: {eventRange}</p>}
      <div className="mt-4 whitespace-pre-wrap break-keep text-sm leading-relaxed text-slate-700">{notice.content || ""}</div>
      {imgs.length > 0 && (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {imgs.map((src, i) => (
            <img key={i} src={src} alt={`이미지 ${i + 1}`} className="h-auto w-full rounded-lg border border-slate-200" loading="lazy" />
          ))}
        </div>
      )}
      {notice.embedUrl && (
        <div className="mt-4">
          <ResponsiveYouTubeEmbed embedUrl={notice.embedUrl} title={notice.title || "영상"} />
        </div>
      )}
    </div>
  );
}