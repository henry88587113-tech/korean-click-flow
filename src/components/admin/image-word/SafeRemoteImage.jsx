import React, { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";

/**
 * Remote image preview that never mutates DOM nodes imperatively.
 * Keeping React as the sole DOM owner prevents insertBefore/removeChild
 * reconciliation errors when browser translation/extensions are active.
 */
export default function SafeRemoteImage({
  src,
  alt = "",
  className = "h-full w-full object-cover",
  fallbackClassName = "h-5 w-5 text-slate-300",
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center" aria-label="이미지 미리보기 실패">
        <ImageOff className={fallbackClassName} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}
