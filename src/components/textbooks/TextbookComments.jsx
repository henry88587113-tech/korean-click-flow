import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n/I18nContext";
import { useAuth } from "@/lib/AuthContext";
import {
  fetchTextbookComments,
  createTextbookComment,
  updateTextbookComment,
  deleteTextbookComment,
} from "@/services/textbookService";
import TextbookCommentItem from "@/components/textbooks/TextbookCommentItem";

const PAGE_SIZE = 10;
const MAX_LENGTH = 500;

/**
 * 교재 댓글 목록 + 입력.
 * - 읽기: 게스트 포함 누구나(Backend 제공, 10건 단위 커서 페이지네이션).
 * - 작성: 로그인 사용자만. 수정: 작성자 본인만. 삭제: 작성자 본인 또는 admin.
 * - 이 조회는 조회수를 절대 증가시키지 않는다.
 */
export default function TextbookComments({ textbookId, slug, onCountChange }) {
  const { t } = useI18n();
  const { user, isAuthenticated, authChecked } = useAuth();
  const authed = authChecked && isAuthenticated;

  const [comments, setComments] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [content, setContent] = useState("");
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState("");
  const [editValue, setEditValue] = useState("");
  const [itemError, setItemError] = useState("");

  const loadPage = useCallback(
    async (cursorArg, replace) => {
      if (!textbookId) return;
      setLoading(true);
      setLoadError(false);
      try {
        const resp = await fetchTextbookComments(textbookId, cursorArg || "");
        if (resp && resp.ok) {
          const items = resp.items || [];
          setComments((prev) => (replace ? items : [...prev, ...items]));
          setHasMore(!!resp.has_more);
          setCursor(resp.next_cursor || null);
          if (typeof resp.comment_count === "number") onCountChange?.(resp.comment_count);
        } else {
          setLoadError(true);
        }
      } catch {
        setLoadError(true);
      } finally {
        setLoading(false);
      }
    },
    [textbookId, onCountChange]
  );

  useEffect(() => {
    setComments([]);
    setCursor(null);
    setHasMore(false);
    loadPage("", true);
  }, [loadPage]);

  const validateContent = (value) => {
    const trimmed = String(value || "").trim();
    if (!trimmed) return t("p2.textbooks.commentEmptyError");
    if (trimmed.length > MAX_LENGTH) return t("p2.textbooks.commentTooLong");
    return "";
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const error = validateContent(content);
    if (error) {
      setFormError(error);
      return;
    }
    setSubmitting(true);
    setFormError("");
    try {
      const resp = await createTextbookComment(textbookId, content.trim());
      if (resp && resp.ok && resp.item) {
        setComments((prev) => [resp.item, ...prev]);
        setContent("");
        if (typeof resp.comment_count === "number") onCountChange?.(resp.comment_count);
      } else if (resp?.error === "unauthorized") {
        setFormError(t("p2.textbooks.commentLoginRequired"));
      } else if (resp?.error === "empty_content") {
        setFormError(t("p2.textbooks.commentEmptyError"));
      } else if (resp?.error === "content_too_long") {
        setFormError(t("p2.textbooks.commentTooLong"));
      } else {
        setFormError(t("p2.textbooks.commentSaveFail"));
      }
    } catch {
      setFormError(t("p2.textbooks.commentSaveFail"));
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (comment) => {
    setEditingId(comment.id);
    setEditValue(comment.content);
    setItemError("");
  };
  const cancelEdit = () => {
    setEditingId("");
    setEditValue("");
  };
  const submitEdit = async (comment) => {
    const error = validateContent(editValue);
    if (error) {
      setItemError(error);
      return;
    }
    try {
      const resp = await updateTextbookComment(comment.id, editValue.trim());
      if (resp && resp.ok && resp.item) {
        setComments((prev) => prev.map((c) => (c.id === comment.id ? resp.item : c)));
        setEditingId("");
        setEditValue("");
        setItemError("");
      } else {
        setItemError(t("p2.textbooks.commentSaveFail"));
      }
    } catch {
      setItemError(t("p2.textbooks.commentSaveFail"));
    }
  };
  const handleDelete = async (comment) => {
    if (!window.confirm(t("p2.textbooks.commentDeleteConfirm"))) return;
    try {
      const resp = await deleteTextbookComment(comment.id);
      if (resp && resp.ok) {
        setComments((prev) => prev.filter((c) => c.id !== comment.id));
        if (typeof resp.comment_count === "number") onCountChange?.(resp.comment_count);
        setItemError("");
      } else {
        setItemError(t("p2.textbooks.commentSaveFail"));
      }
    } catch {
      setItemError(t("p2.textbooks.commentSaveFail"));
    }
  };

  return (
    <div className="mt-4 space-y-4">
      {authed ? (
        <form onSubmit={handleSubmit} className="space-y-2">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={t("p2.textbooks.commentWritePlaceholder")}
            maxLength={500}
            rows={3}
            className="w-full"
          />
          {formError && <p className="text-xs font-medium text-red-600">{formError}</p>}
          <div>
            <Button type="submit" disabled={submitting || !textbookId} className="rounded-xl bg-blue-600 hover:bg-blue-700">
              {t("p2.textbooks.commentSubmit")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
          <span>{t("p2.textbooks.commentLoginRequired")}</span>
          <Link to={`/login?returnTo=${encodeURIComponent(`/textbooks/${slug}/read`)}`}>
            <Button size="sm" className="rounded-full bg-blue-600 hover:bg-blue-700">
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {t("nav.login")}
            </Button>
          </Link>
        </div>
      )}

      {loadError ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <p className="text-sm text-slate-500">{t("p2.textbooks.commentLoadFail")}</p>
          <Button variant="outline" onClick={() => loadPage("", true)} className="mt-3 rounded-xl">
            {t("common.retry")}
          </Button>
        </div>
      ) : loading && comments.length === 0 ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100" />
          ))}
        </div>
      ) : comments.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          {t("p2.textbooks.commentEmpty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {comments.map((comment) => (
            <TextbookCommentItem
              key={comment.id}
              comment={comment}
              isMine={authed && String(user?.id || "") === comment.author_user_id}
              isAdmin={user?.role === "admin"}
              editing={editingId === comment.id}
              editValue={editValue}
              onEditChange={setEditValue}
              onEditStart={startEdit}
              onEditSubmit={submitEdit}
              onEditCancel={cancelEdit}
              onDelete={handleDelete}
            />
          ))}
        </ul>
      )}

      {itemError && <p className="text-xs font-medium text-red-600">{itemError}</p>}

      {hasMore && !loadError && (
        <div className="text-center">
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => loadPage(cursor || "", false)}
            className="rounded-xl"
          >
            {t("p2.textbooks.commentLoadMore")}
          </Button>
        </div>
      )}
    </div>
  );
}