import React, { useState, useEffect } from "react";
import { getYouTubeEmbedUrl } from "@/lib/youtubeUtils";

/**
 * 알림 첨부 이미지(사용자 상세·관리자 상세 공용).
 * - 외부 URL을 그대로 img src에 사용(확장자 무관, https/http 허용).
 * - src가 바뀌면 이전 실패 상태를 초기화한다(알림 전환 시 이미지가 숨겨지지 않도록).
 * - 로딩 실패 시 깨진 이미지 아이콘 대신 작은 안내만 표시(상세창 전체는 유지).
 * - 상세창 너비를 넘지 않고 원본 비율 유지(object-contain).
 */
export function NotificationImage({ src, alt }) {
  const [failed, setFailed] = useState(false);

  // image_url이 바뀌면 이전 오류 상태 초기화
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src) return null;

  if (failed) {
    return (
      <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-400">
        이미지를 불러올 수 없습니다.
      </p>
    );
  }

  return (
    <img
      src={src}
      alt={alt || "알림 이미지"}
      loading="lazy"
      onError={() => setFailed(true)}
      className="max-h-80 w-full rounded-lg border border-slate-100 bg-slate-50 object-contain"
      style={{ maxWidth: "100%", height: "auto" }}
    />
  );
}

/**
 * 알림 첨부 유튜브 영상(사용자 상세·관리자 상세 공용).
 * - 기존 getYouTubeEmbedUrl 재사용(새 변환 함수 생성 안 함).
 * - 검증된 embed URL만 iframe src에 사용.
 * - 16:9 비율, 모바일 반응형, 전체 화면 재생.
 */
export function NotificationYouTube({ url, title }) {
  const embedUrl = getYouTubeEmbedUrl(url);
  if (!embedUrl) return null;
  return (
    <div
      className="overflow-hidden rounded-lg border border-slate-100"
      style={{ aspectRatio: "16 / 9" }}
    >
      <iframe
        src={embedUrl}
        title={title || "유튜브 영상"}
        className="h-full w-full"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}