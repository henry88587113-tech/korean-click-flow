import React, { useState } from "react";
import { Link } from "react-router-dom";
import { Heart, LogIn, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/lib/AuthContext";
import { toggleTextbookLike } from "@/services/textbookService";
import TextbookComments from "@/components/textbooks/TextbookComments";

/**
 * 교재 열람 페이지의 좋아요 + 댓글 섹션.
 * - 좋아요: 로그인 사용자만, 교재당 1회, 다시 누르면 취소(Backend 권위 toggle).
 * - 게스트 클릭 시 로그인 안내 + 로그인 페이지 이동 버튼(기존 /login 사용).
 * - 댓글 영역은 TextbookComments가 담당.
 */
export default function TextbookEngagement({ textbookId, slug, initial, onCountsChange }) {
  const { t } = useI18n();
  const { isAuthenticated, authChecked } = useAuth();
  const authed = authChecked && isAuthenticated;

  const [likeState, setLikeState] = useState({
    count: Number(initial?.like_count || 0),
    liked: !!initial?.liked,
  });
  const [likeBusy, setLikeBusy] = useState(false);
  const [likeNotice, setLikeNotice] = useState(false);
  const [likeError, setLikeError] = useState("");

  const handleLike = async () => {
    if (!authed) {
      setLikeNotice(true);
      return;
    }
    setLikeBusy(true);
    setLikeError("");
    try {
      const resp = await toggleTextbookLike(textbookId);
      if (resp && resp.ok) {
        const next = { count: Number(resp.like_count || 0), liked: !!resp.liked };
        setLikeState(next);
        onCountsChange?.({ like_count: next.count });
      } else if (resp?.error === "unauthorized") {
        setLikeNotice(true);
      } else {
        setLikeError(t("p2.textbooks.likeFail"));
      }
    } catch {
      setLikeError(t("p2.textbooks.likeFail"));
    } finally {
      setLikeBusy(false);
    }
  };

  return (
    <section className="mt-10 space-y-8">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={likeBusy || !textbookId}
            onClick={handleLike}
            aria-pressed={likeState.liked}
            aria-label={likeState.liked ? t("p2.textbooks.likeCancel") : t("p2.textbooks.likeTitle")}
            className={
              likeState.liked
                ? "rounded-full bg-rose-500 text-white hover:bg-rose-600"
                : "rounded-full border border-slate-200 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-500"
            }
          >
            <Heart className={`h-4 w-4 ${likeState.liked ? "fill-current" : ""}`} aria-hidden="true" />
            {t("p2.textbooks.likeTitle")}
            <span className="tabular-nums">{likeState.count}</span>
          </Button>
        </div>

        {likeNotice && !authed && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <span>{t("p2.textbooks.likeLoginRequired")}</span>
            <Link to={`/login?returnTo=${encodeURIComponent(`/textbooks/${slug}/read`)}`}>
              <Button size="sm" className="rounded-full bg-blue-600 hover:bg-blue-700">
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                {t("nav.login")}
              </Button>
            </Link>
          </div>
        )}
        {likeError && <p className="mt-2 text-sm text-red-600">{likeError}</p>}
      </div>

      <div>
        <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-800">
          <MessageCircle className="h-4 w-4 text-blue-600" aria-hidden="true" />
          {t("p2.textbooks.commentTitle")}
        </h2>
        <TextbookComments
          textbookId={textbookId}
          slug={slug}
          onCountChange={(count) => onCountsChange?.({ comment_count: count })}
        />
      </div>
    </section>
  );
}