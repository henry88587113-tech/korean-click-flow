import { Pin, Pencil, Trash2, Eye } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  deriveNoticeStatus,
  noticeStatusMeta,
  formatDate,
  formatDateRange,
  getNoticePreview,
} from "@/lib/noticeManagementUtils";

export default function NoticeDesktopTable({
  items,
  busy,
  onRow,
  onTogglePin,
  onTogglePublish,
  onEdit,
  onDelete,
}) {
  return (
    <div className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white md:block">
      <table className="w-full min-w-[960px] text-sm">
        <thead className="bg-slate-50 text-left text-xs text-slate-500">
          <tr>
            <th className="px-3 py-3">고정</th>
            <th className="px-3 py-3">카테고리</th>
            <th className="px-3 py-3">제목·내용</th>
            <th className="px-3 py-3">상태</th>
            <th className="px-3 py-3">공개 예정일</th>
            <th className="px-3 py-3">이벤트 기간</th>
            <th className="px-3 py-3">조회수</th>
            <th className="px-3 py-3">작성일</th>
            <th className="px-3 py-3">수정일</th>
            <th className="px-3 py-3 text-right">관리</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((n) => {
            const status = deriveNoticeStatus(n);
            const meta = noticeStatusMeta(status);
            return (
              <tr
                key={n.id}
                className="cursor-pointer align-middle hover:bg-slate-50"
                onClick={() => onRow(n)}
              >
                <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <Switch
                      checked={!!n.isPinned}
                      disabled={busy}
                      onCheckedChange={() => onTogglePin(n)}
                      aria-label={`${n.title} 고정 여부`}
                    />
                    {n.isPinned && <Pin className="h-3 w-3 text-amber-500" />}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <Badge variant="secondary">{n.category}</Badge>
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-2">
                    <span className="line-clamp-1 font-medium text-slate-800">
                      {n.isPinned ? "📌 " : ""}
                      {n.title}
                    </span>
                  </div>
                  <div className="line-clamp-1 text-xs text-slate-500">
                    {getNoticePreview(n.content, 60) || "내용 없음"}
                  </div>
                </td>
                <td className="px-3 py-3">
                  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${meta.cls}`}>
                    {meta.label}
                  </span>
                </td>
                <td className="px-3 py-3 text-xs text-slate-500 whitespace-nowrap">
                  {formatDate(n.publishAt) || "즉시"}
                </td>
                <td className="px-3 py-3 text-xs text-slate-500 whitespace-nowrap">
                  {formatDateRange(n.eventStartAt, n.eventEndAt) || "—"}
                </td>
                <td className="px-3 py-3 text-xs text-slate-500">{n.viewCount || 0}</td>
                <td className="px-3 py-3 text-xs text-slate-500 whitespace-nowrap">
                  {formatDate(n.created_date)}
                </td>
                <td className="px-3 py-3 text-xs text-slate-500 whitespace-nowrap">
                  {formatDate(n.updated_date)}
                </td>
                <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center justify-end gap-1">
                    <Button variant="ghost" size="icon" onClick={() => onRow(n)} aria-label="상세 보기">
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => onEdit(n)} aria-label="수정">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => onTogglePublish(n)}
                      disabled={busy}
                      aria-label="공개 전환"
                      title={n.isPublished ? "비공개로 전환" : "공개로 전환"}
                    >
                      <span className={`text-xs font-semibold ${n.isPublished ? "text-green-600" : "text-slate-400"}`}>
                        {n.isPublished ? "공개" : "비공개"}
                      </span>
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => onDelete(n)} aria-label="삭제">
                      <Trash2 className="h-4 w-4 text-red-500" />
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}