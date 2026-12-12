import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, Pin, CalendarDays, Eye } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import ResponsiveYouTubeEmbed from "@/components/common/ResponsiveYouTubeEmbed";
import NoticeImageGallery from "@/components/notices/NoticeImageGallery";
import { base44 } from "@/api/base44Client";
import { formatDate, formatDateRange } from "@/lib/noticeUtils";
import { useI18n } from "@/i18n/I18nContext";

export default function NoticeDetailPage() {
  const { id } = useParams();
  const { t } = useI18n();
  const [notice, setNotice] = useState(null);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await base44.functions.invoke("getPublicNotice", { id });
        if (cancelled) return;
        const n = res.data?.notice;
        if (!n) { setStatus("notfound"); return; }
        setNotice(n);
        setStatus("ok");
        const key = `notice_view_${id}`;
        if (!sessionStorage.getItem(key)) {
          sessionStorage.setItem(key, "1");
          base44.functions.invoke("incrementNoticeView", { noticeId: id }).catch(() => {});
        }
      } catch {
        if (!cancelled) setStatus("notfound");
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-white">
        <SiteHeader />
        <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-slate-500">{t("p2.notice.detailLoading")}</div>
        <SiteFooter />
      </div>
    );
  }
  if (status === "notfound" || !notice) {
    return (
      <div className="min-h-screen bg-white">
        <SiteHeader />
        <div className="mx-auto max-w-3xl px-4 py-16 text-center">
          <p className="text-slate-600">{t("p2.notice.detailNotFound")}</p>
          <Link to="/notices" className="mt-6 inline-block"><Button variant="outline"><ArrowLeft className="me-1 h-4 w-4" /> {t("p2.notice.backToList")}</Button></Link>
        </div>
        <SiteFooter />
      </div>
    );
  }

  const eventRange = formatDateRange(notice.eventStartAt, notice.eventEndAt);
  const images = (notice.imageUrls || []).filter(Boolean);
  // 기존 공지 레코드에 CTA URL 필드가 존재하면 그 값을 그대로 사용.
  // 필드가 없거나 비어 있으면 정책에 따라 CTA 버튼을 표시하지 않는다.
  const ctaUrl = notice.ctaUrl || notice.buttonUrl || notice.linkUrl || notice.url || "";
  const ctaLabel = "🎮 지금 게임 학습 시작하기 | Start Learning Now";
  const isExternalCta = /^https?:\/\//i.test(ctaUrl);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-12 md:px-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{notice.category}</Badge>
          {notice.isPinned && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-700"><Pin className="h-3 w-3" /> {t("p2.notice.pinned")}</span>}
        </div>
        <h1 className="mt-3 break-keep text-2xl font-bold text-slate-800 md:text-3xl">{notice.title}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>{t("p2.notice.createdDate")} {formatDate(notice.created_date)}</span>
          {notice.updated_date && notice.updated_date !== notice.created_date && <span>{t("p2.notice.updatedDate")} {formatDate(notice.updated_date)}</span>}
          <span className="inline-flex items-center gap-1"><Eye className="h-3 w-3" /> {t("p2.notice.viewCount")} {notice.viewCount || 0}</span>
        </div>
        {eventRange && (
          <p className="mt-4 flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-700">
            <CalendarDays className="h-4 w-4" /> {t("p2.notice.eventPeriod", { range: eventRange })}
          </p>
        )}
        <div className="mt-6 whitespace-pre-wrap break-keep text-base leading-relaxed text-slate-700">{notice.content}</div>
        {images.length > 0 && <div className="mt-8"><NoticeImageGallery images={images} alt={notice.title} /></div>}
        {notice.embedUrl && <div className="mt-8"><ResponsiveYouTubeEmbed embedUrl={notice.embedUrl} title={notice.title} /></div>}
        {ctaUrl && (
          <div className="mt-10 flex justify-center">
            {isExternalCta ? (
              <a href={ctaUrl} target="_blank" rel="noopener noreferrer" className="inline-block w-full sm:w-auto">
                <Button className="w-full rounded-xl bg-blue-600 px-8 py-3 text-base font-semibold text-white shadow-md hover:bg-blue-700 sm:w-auto">
                  {ctaLabel}
                </Button>
              </a>
            ) : (
              <Link to={ctaUrl} className="inline-block w-full sm:w-auto">
                <Button className="w-full rounded-xl bg-blue-600 px-8 py-3 text-base font-semibold text-white shadow-md hover:bg-blue-700 sm:w-auto">
                  {ctaLabel}
                </Button>
              </Link>
            )}
          </div>
        )}
        <div className="mt-10 flex justify-center">
          <Link to="/notices" className="inline-block w-full sm:w-auto">
            <Button variant="outline" className="w-full sm:w-auto"><ArrowLeft className="me-1 h-4 w-4" /> {t("p2.notice.backToListFull")}</Button>
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}