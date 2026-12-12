import { Eye, Pencil, Trash2, Copy, Power, Film } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deriveStatus,
  statusMeta,
  getThumbnail,
  placementLabel,
  formatDate,
} from "@/lib/promotionVideoUtils";

export default function PromotionVideoCard({ video, onAction, busy }) {
  const status = deriveStatus(video);
  const meta = statusMeta(status);
  const thumb = getThumbnail(video);
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="relative aspect-video w-full bg-slate-100">
        <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300">
          <Film className="h-8 w-8" />
          <span className="mt-1 text-xs">미리보기 없음</span>
        </div>
        {thumb && (
          <img
            src={thumb}
            alt={video.title}
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        )}
        <span
          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-semibold ${meta.cls}`}
        >
          {meta.label}
        </span>
        <span className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-medium text-slate-600">
          {placementLabel(video.placement)}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-1 font-bold text-slate-800">{video.title}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-slate-500">
          {video.description || "설명 없음"}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-1 text-xs text-slate-500">
          <div>
            등록일: <span className="text-slate-700">{formatDate(video.created_date)}</span>
          </div>
          <div>
            노출 시작: <span className="text-slate-700">{formatDate(video.startAt)}</span>
          </div>
          <div>
            수정일: <span className="text-slate-700">{formatDate(video.updated_date)}</span>
          </div>
          <div>
            노출 종료: <span className="text-slate-700">{formatDate(video.endAt)}</span>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <span>
            조회수: <span className="font-medium text-slate-700">집계 불가</span>
          </span>
          <span>
            클릭수: <span className="font-medium text-slate-700">집계 불가</span>
          </span>
          <span>
            클릭률: <span className="font-medium text-slate-700">집계 불가</span>
          </span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="h-11"
            onClick={() => onAction("preview", video)}
          >
            <Eye className="mr-1 h-4 w-4" /> 미리보기
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => onAction("edit", video)}
          >
            <Pencil className="mr-1 h-4 w-4" /> 수정
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => onAction("toggle", video)}
            disabled={busy}
          >
            <Power className="mr-1 h-4 w-4" /> {video.isPublished ? "숨김" : "노출"}
          </Button>
          <Button
            variant="outline"
            className="h-11"
            onClick={() => onAction("duplicate", video)}
            disabled={busy}
          >
            <Copy className="mr-1 h-4 w-4" /> 복제
          </Button>
          <Button
            variant="outline"
            className="h-11 text-red-600 hover:bg-red-50"
            onClick={() => onAction("delete", video)}
          >
            <Trash2 className="mr-1 h-4 w-4" /> 삭제
          </Button>
        </div>
      </div>
    </div>
  );
}