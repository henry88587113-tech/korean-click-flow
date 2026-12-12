import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Pin, Pencil, ImageOff } from "lucide-react";
import ResponsiveYouTubeEmbed from "@/components/common/ResponsiveYouTubeEmbed";
import {
  deriveNoticeStatus,
  noticeStatusMeta,
  formatDate,
  formatDateRange,
} from "@/lib/noticeManagementUtils";
import { getYouTubeEmbedUrl } from "@/lib/youtubeUtils";

function Field({ label, value }) {
  return (
    <div className="text-sm">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="mt-0.5 whitespace-pre-wrap break-words text-slate-800">
        {value || "—"}
      </div>
    </div>
  );
}

export default function NoticeDetailDialog({ open, onOpenChange, notice, onEdit }) {
  if (!notice) return null;
  const status = deriveNoticeStatus(notice);
  const meta = noticeStatusMeta(status);
  const embed = notice.youtubeUrl ? getYouTubeEmbedUrl(notice.youtubeUrl) : "";
  const images = (notice.imageUrls || []).filter(Boolean);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${meta.cls}`}>
              {meta.label}
            </span>
            <Badge variant="secondary">{notice.category}</Badge>
            {notice.isPinned && (
              <span className="flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                <Pin className="h-3 w-3" /> 고정
              </span>
            )}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-800">{notice.title}</h2>
          <div className="whitespace-pre-wrap break-words rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm text-slate-700">
            {notice.content || "내용 없음"}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="작성자" value={notice.updatedBy} />
            <Field label="작성일" value={formatDate(notice.created_date)} />
            <Field label="수정일" value={formatDate(notice.updated_date)} />
            <Field label="공개 예정일" value={formatDate(notice.publishAt) || "즉시"} />
            <Field label="이벤트 기간" value={formatDateRange(notice.eventStartAt, notice.eventEndAt)} />
            <Field label="공지 ID" value={notice.id} />
          </div>
          {images.length > 0 && (
            <div>
              <div className="mb-1 text-xs text-slate-500">이미지 ({images.length})</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {images.map((url, i) => (
                  <div key={i} className="aspect-video overflow-hidden rounded-lg bg-slate-100">
                    <img
                      src={url}
                      alt={`이미지 ${i + 1}`}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
          {embed && (
            <div>
              <div className="mb-1 text-xs text-slate-500">YouTube 영상</div>
              <ResponsiveYouTubeEmbed embedUrl={embed} title={notice.title} />
            </div>
          )}
          <div className="rounded-xl border border-slate-100 bg-white p-4">
            <div className="mb-2 text-xs font-semibold text-slate-500">통계</div>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <div className="text-xs text-slate-500">조회수</div>
                <div className="font-bold text-slate-800">{notice.viewCount || 0}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">클릭수</div>
                <div className="font-bold text-slate-800">데이터 없음</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">알림 발송 여부</div>
                <div className="font-bold text-slate-800">—</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">읽음률</div>
                <div className="font-bold text-slate-800">데이터 없음</div>
              </div>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            닫기
          </Button>
          <Button
            className="bg-blue-600 hover:bg-blue-700"
            onClick={() => {
              onOpenChange(false);
              onEdit?.(notice);
            }}
          >
            <Pencil className="mr-1 h-4 w-4" /> 수정
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}