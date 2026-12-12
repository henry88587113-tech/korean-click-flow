import { Pin, Pencil, Trash2, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deriveNoticeStatus,
  noticeStatusMeta,
  formatDate,
  formatDateRange,
  getNoticePreview,
} from "@/lib/noticeManagementUtils";

export default function NoticeMobileCards({
  items,
  busy,
  onRow,
  onTogglePublish,
  onEdit,
  onDelete,
}) {
  return (
    <div className="flex flex-col gap-3 md:hidden">
      {items.map((n) => {
        const status = deriveNoticeStatus(n);
        const meta = noticeStatusMeta(status);
        return (
          <div key={n.id} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-center gap-2">
              <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${meta.cls}`}>
                {meta.label}
              </span>
              <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                {n.category}
              </span>
              {n.isPinned && (
                <span className="flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                  <Pin className="h-3 w-3" /> 고정
                </span>
              )}
            </div>
            <h3 className="mt-2 line-clamp-2 font-bold text-slate-800">{n.title}</h3>
            <p className="mt-1 line-clamp-1 text-xs text-slate-500">
              {getNoticePreview(n.content, 80) || "내용 없음"}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-1 text-xs text-slate-500">
              <div>
                공개 예정: <span className="text-slate-700">{formatDate(n.publishAt) || "즉시"}</span>
              </div>
              <div>
                이벤트: <span className="text-slate-700">{formatDateRange(n.eventStartAt, n.eventEndAt) || "—"}</span>
              </div>
              <div>
                작성일: <span className="text-slate-700">{formatDate(n.created_date)}</span>
              </div>
              <div>
                조회수: <span className="text-slate-700">{n.viewCount || 0}</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" className="h-11" onClick={() => onRow(n)}>
                <Eye className="mr-1 h-4 w-4" /> 상세
              </Button>
              <Button variant="outline" className="h-11" onClick={() => onEdit(n)}>
                <Pencil className="mr-1 h-4 w-4" /> 수정
              </Button>
              <Button
                variant="outline"
                className="h-11"
                onClick={() => onTogglePublish(n)}
                disabled={busy}
              >
                {n.isPublished ? "비공개 전환" : "공개 전환"}
              </Button>
              <Button
                variant="outline"
                className="h-11 text-red-600 hover:bg-red-50"
                onClick={() => onDelete(n)}
              >
                <Trash2 className="mr-1 h-4 w-4" /> 삭제
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}