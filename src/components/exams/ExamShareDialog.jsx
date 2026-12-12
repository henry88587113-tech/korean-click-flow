import React, { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Image } from "@/components/ui/image";
import { toast } from "@/components/ui/use-toast";
import { Copy, ExternalLink, Link2, MessageCircle, Share2 } from "lucide-react";
import { buildExamSharePayload, buildExamIntroUrl, copyToClipboard, isNativeShareAvailable, loadKakaoSdk, shareNative, shareViaKakao } from "@/lib/examShare";
import { getExamShareConfig, trackExamShare } from "@/services/examCommunityService";

// 시험 공유 — 공유 링크는 항상 말문클릭 시험 소개 페이지(/korean-exams/:id/intro).
// 카카오 키가 설정된 경우에만 공식 카카오 공유를 노출하고, 그 외에는 URL 복사·기기 기본 공유를 제공한다.
export default function ExamShareDialog({ open, onOpenChange, exam, coverUrl = "" }) {
  const [kakaoEnabled, setKakaoEnabled] = useState(false);
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!open) return;
    let alive = true;
    getExamShareConfig()
      .then((cfg) => {
        if (alive) setKakaoEnabled(Boolean(cfg?.kakao_enabled));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [open]);

  if (!exam) return null;
  const payload = buildExamSharePayload(exam, coverUrl);
  const track = (channel) =>
    trackExamShare({ examId: exam.id, eventType: "share_click", channel }).catch(() => {});

  const handleKakao = async () => {
    setBusy("kakao");
    try {
      const cfg = await getExamShareConfig();
      const kakao = await loadKakaoSdk(cfg?.kakao_javascript_key || "");
      if (!kakao) throw new Error("kakao_unavailable");
      await shareViaKakao(payload);
      track("kakao");
    } catch {
      await copyToClipboard(payload.link).catch(() => {});
      toast({ title: "카카오 공유를 열 수 없어 링크를 복사했습니다." });
      track("copy");
    } finally {
      setBusy("");
    }
  };

  const handleCopy = async () => {
    setBusy("copy");
    try {
      await copyToClipboard(payload.link);
      track("copy");
      toast({ title: "공유 링크를 복사했습니다.", description: payload.link });
    } catch {
      toast({ title: "링크를 복사하지 못했습니다.", variant: "destructive" });
    } finally {
      setBusy("");
    }
  };

  const handleNative = async () => {
    setBusy("native");
    try {
      await shareNative(payload);
      track("native");
    } catch {
      /* 사용자가 공유를 취소한 경우 */
    } finally {
      setBusy("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-800">시험 공유하기</DialogTitle>
          <DialogDescription className="text-xs text-slate-500">
            공유 링크는 말문클릭 시험 소개 페이지입니다. 문제지 원본 주소는 공유되지 않습니다.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-hidden rounded-xl border border-slate-200">
          {coverUrl ? (
            <div className="flex justify-center bg-slate-100 p-2">
              <Image src={coverUrl} alt={`${exam.title} 표지`} fittingType="fit" className="h-40 w-auto object-contain" />
            </div>
          ) : null}
          <div className="p-3">
            <p className="text-sm font-bold text-slate-800">
              {payload.title}
            </p>
            <p className="mt-1 text-xs text-slate-500">{payload.description}</p>
            <p className="mt-2 break-all text-[11px] text-blue-600">{buildExamIntroUrl(exam.id)}</p>
          </div>
        </div>

        <div className="mt-1 space-y-2">
          {kakaoEnabled ? (
            <Button onClick={handleKakao} disabled={Boolean(busy)} className="w-full rounded-xl bg-[#FEE500] text-slate-900 hover:bg-[#FDDC3F]">
              <MessageCircle className="mr-1.5 h-4 w-4" />
              카카오톡으로 공유
            </Button>
          ) : null}

          <Button
            variant={kakaoEnabled ? "outline" : "default"}
            onClick={handleCopy}
            disabled={Boolean(busy)}
            className="w-full rounded-xl border-slate-200"
          >
            <Copy className="mr-1.5 h-4 w-4" />
            링크 복사
          </Button>

          {isNativeShareAvailable() ? (
            <Button variant="outline" onClick={handleNative} disabled={Boolean(busy)} className="w-full rounded-xl border-slate-200">
              <Share2 className="mr-1.5 h-4 w-4" />
              기기로 공유하기
            </Button>
          ) : null}

          <a
            href={buildExamIntroUrl(exam.id)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 hover:text-blue-600"
          >
            <Link2 className="h-3.5 w-3.5" />
            시험 소개 페이지 미리보기
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}