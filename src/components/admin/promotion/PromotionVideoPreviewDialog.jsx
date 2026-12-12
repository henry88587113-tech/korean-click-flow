import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import ResponsiveYouTubeEmbed from "@/components/common/ResponsiveYouTubeEmbed";
import { getYouTubeEmbedUrl } from "@/lib/youtubeUtils";
import { getThumbnail, placementLabel } from "@/lib/promotionVideoUtils";
import { ExternalLink, Smartphone, Monitor } from "lucide-react";

export default function PromotionVideoPreviewDialog({ open, onOpenChange, video }) {
  const [device, setDevice] = useState("desktop");
  const embed = video ? getYouTubeEmbedUrl(video.youtubeUrl) : "";
  const widthCls = device === "mobile" ? "mx-auto max-w-[360px]" : "w-full";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>학생 화면 미리보기</DialogTitle>
        </DialogHeader>
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant={device === "mobile" ? "default" : "outline"}
            onClick={() => setDevice("mobile")}
          >
            <Smartphone className="mr-1 h-4 w-4" /> 모바일
          </Button>
          <Button
            size="sm"
            variant={device === "desktop" ? "default" : "outline"}
            onClick={() => setDevice("desktop")}
          >
            <Monitor className="mr-1 h-4 w-4" /> 데스크톱
          </Button>
        </div>
        {video && (
          <div className={widthCls}>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-slate-100">
                {embed ? (
                  <ResponsiveYouTubeEmbed embedUrl={embed} title={video.title} />
                ) : (
                  <img
                    src={getThumbnail(video)}
                    alt={video.title}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <h3 className="mt-3 text-lg font-bold text-slate-800">{video.title}</h3>
              {video.description && (
                <p className="mt-1 text-sm text-slate-600">{video.description}</p>
              )}
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-slate-100 px-2 py-0.5">
                  {placementLabel(video.placement)}
                </span>
              </div>
              {video.linkUrl && (
                <Button asChild className="mt-3" size="sm">
                  <a href={video.linkUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-1 h-4 w-4" /> 연결 페이지
                  </a>
                </Button>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}