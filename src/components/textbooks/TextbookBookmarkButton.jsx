import React, { useState } from "react";
import { Bookmark } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";
import { toggleTextbookBookmark } from "@/services/textbookLearningService";

/**
 * 교재 담아두기(북마크) 버튼.
 * - 카드(아이콘만)와 Reader(라벨 포함)에서 재사용한다.
 * - 기존 카드 클릭/Reader routing을 방해하지 않는다(preventDefault + stopPropagation).
 * - 비로그인 클릭: 로그인 안내 표시.
 * - initialBookmarked를 넘기면 초기 상태를 표시하고, 넘기지 않으면 클릭 시점에 toggle한다.
 */
export default function TextbookBookmarkButton({
  textbookId,
  initialBookmarked = null,
  showLabel = false,
  variant = "icon",
  onToggled,
  className = "",
}) {
  const { t } = useI18n();
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [busy, setBusy] = useState(false);

  const handleClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy || !textbookId) return;
    setBusy(true);
    try {
      const resp = await toggleTextbookBookmark(textbookId);
      if (resp && resp.ok) {
        setBookmarked(!!resp.bookmarked);
        onToggled?.(!!resp.bookmarked);
        toast.success(
          resp.bookmarked ? t("p2.myLearning.bookmarkAdded") : t("p2.myLearning.bookmarkRemoved")
        );
      } else if (resp && resp.error === "unauthorized") {
        toast.error(t("p2.myLearning.bookmarkLoginRequired"));
      } else {
        toast.error(t("p2.myLearning.bookmarkFail"));
      }
    } catch {
      toast.error(t("p2.myLearning.bookmarkFail"));
    } finally {
      setBusy(false);
    }
  };

  const active = bookmarked === true;
  const ariaLabel = active ? t("p2.myLearning.unbookmark") : t("p2.myLearning.bookmark");

  if (variant === "labeled") {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-pressed={active}
        aria-label={ariaLabel}
        className={
          "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
          (active
            ? "border-blue-300 bg-blue-50 text-blue-700"
            : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-600") +
          (busy ? " opacity-60" : "")
        }
      >
        <Bookmark className={"h-4 w-4" + (active ? " fill-current" : "")} aria-hidden="true" />
        <span>{active ? t("p2.myLearning.unbookmark") : t("p2.myLearning.bookmark")}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      aria-pressed={active}
      aria-label={ariaLabel}
      className={
        "inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/90 shadow-sm backdrop-blur transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
        (active ? "text-blue-600" : "text-slate-500 hover:text-blue-600") +
        (busy ? " opacity-60" : "") +
        (className ? ` ${className}` : "")
      }
    >
      <Bookmark className={"h-5 w-5" + (active ? " fill-current" : "")} aria-hidden="true" />
    </button>
  );
}