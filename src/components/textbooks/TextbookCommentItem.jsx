import React from "react";
import { useI18n } from "@/i18n/I18nContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Image } from "@/components/ui/image";

function formatDate(iso) {
  const ms = new Date(iso).getTime();
  if (isNaN(ms)) return "";
  return new Date(ms).toISOString().slice(0, 10).split("-").join(".");
}

/** 교재 댓글 1건. 닉네임·작성일·내용만 표시(이메일 등 민감 정보 없음). */
export default function TextbookCommentItem({
  comment,
  isMine,
  isAdmin,
  editing,
  editValue,
  onEditChange,
  onEditStart,
  onEditSubmit,
  onEditCancel,
  onDelete,
}) {
  const { t } = useI18n();
  const name = comment.author_name || t("p2.textbooks.commentAuthorFallback");

  return (
    <li className="flex gap-3 rounded-2xl border border-slate-100 bg-white p-4">
      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-blue-50">
        {comment.author_image_url ? (
          <Image
            src={comment.author_image_url}
            alt=""
            className="h-full w-full"
            fittingType="fill"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-sm font-bold text-blue-600">
            {name.slice(0, 1)}
          </span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-800">{name}</span>
          <span className="text-xs text-slate-400">{formatDate(comment.created_at)}</span>
        </p>

        {editing ? (
          <div className="mt-2">
            <Textarea
              value={editValue}
              onChange={(e) => onEditChange(e.target.value)}
              rows={2}
              maxLength={500}
            />
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={() => onEditSubmit(comment)} className="rounded-lg bg-blue-600 hover:bg-blue-700">
                {t("common.save")}
              </Button>
              <Button size="sm" variant="outline" onClick={onEditCancel} className="rounded-lg">
                {t("common.cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <p className="mt-1 break-words whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
            {comment.content}
          </p>
        )}

        {!editing && (isMine || isAdmin) && (
          <div className="mt-2 flex gap-1.5">
            {isMine && (
              <button
                type="button"
                onClick={() => onEditStart(comment)}
                data-testid="comment-edit-start"
                className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-400 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                {t("p2.textbooks.commentEdit")}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(comment)}
              className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-400 hover:text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
            >
              {t("common.delete")}
            </button>
          </div>
        )}
      </div>
    </li>
  );
}