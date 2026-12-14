import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Eye, Headphones, RotateCcw } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { Image } from "@/components/ui/image";
import { TextbookLevelLabel } from "@/components/textbooks/TextbookCard";
import { formatStudySeconds, formatStudyDate } from "@/lib/textbookStudyFormat";

/**
 * 나의 교재 카드(내 교재 탭 전용).
 * - 표지/제목/레벨/상태/마지막 열람일/열람 횟수/누적 학습시간 표시.
 * - 정확한 페이지 진행률이 있는 경우에만 "18/48 · 38%" 형태로 표시하고,
 *   없으면(가짜 진행률 금지) 상태 배지(학습 중/학습 완료)만 표시한다.
 */
export default function MyTextbookCard({ item, mode, onUnbookmark }) {
  const { t } = useI18n();
  const textbook = item?.textbook || {};
  const progress = item?.progress || null;
  const href = `/textbooks/${textbook.slug}/read`;
  const isCompleted = progress?.status === "completed";
  const hasPageProgress =
    progress?.progress_percent !== null &&
    progress?.progress_percent !== undefined &&
    progress?.last_page !== null &&
    progress?.last_page !== undefined;

  const statusBadge = isCompleted ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
      ✅ {t("p2.myLearning.statusCompleted")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
      {t("p2.myLearning.statusInProgress")}
    </span>
  );

  return (
    <div className="flex gap-4 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition hover:shadow-md">
      <Link to={href} className="shrink-0" aria-label={textbook.title}>
        <div className="aspect-[4/5] w-20 overflow-hidden rounded-lg bg-slate-50 md:w-24">
          {textbook.cover_image_url ? (
            <Image
              src={textbook.cover_image_url}
              alt={textbook.title}
              className="h-full w-full object-contain"
              fittingType="fit"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-blue-50 to-slate-100 text-xs text-slate-400">
              {textbook.title}
            </div>
          )}
        </div>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col text-start">
        <div className="flex flex-wrap items-center gap-2">
          {statusBadge}
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            <TextbookLevelLabel level={textbook.level} levelLabel={textbook.level_label} />
          </span>
          {textbook.listen_repeat_available && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              <Headphones className="h-3 w-3" aria-hidden="true" />
              {t("p2.textbooks.listenBadge")}
            </span>
          )}
        </div>

        <Link to={href} className="mt-1.5 block">
          <h3 className="break-keep text-sm font-bold text-slate-800 hover:text-blue-600 md:text-base">
            {textbook.title}
          </h3>
        </Link>

        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
          {progress?.last_opened_at && (
            <span>
              {t("p2.myLearning.lastStudy")}: {formatStudyDate(progress.last_opened_at)}
            </span>
          )}
          <span className="flex items-center gap-1">
            <Eye className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {t("p2.myLearning.openCount")}: {Number(progress?.open_count || 0)}
          </span>
          <span>
            {t("p2.myLearning.totalTime")}: {formatStudySeconds(progress?.total_active_seconds || 0, t)}
          </span>
        </div>

        {hasPageProgress && (
          <p className="mt-1 text-xs font-medium text-slate-600">
            {t("p2.myLearning.progressPercent")}: {progress.last_page}/{progress.page_count} ·{" "}
            {Math.round(Number(progress.progress_percent))}%
          </p>
        )}
        {isCompleted && progress?.completed_at && (
          <p className="mt-1 text-xs text-emerald-700">
            {t("p2.myLearning.completedDate")}: {formatStudyDate(progress.completed_at)}
          </p>
        )}

        {/* 🎧 듣기 학습 요약 — 교재 보기 이력과 별도(ListenRepeat 학습이력) */}
        {item.listen && (
          <div className="mt-2 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
            <p className="flex items-center gap-1 text-xs font-semibold text-indigo-700">
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              🎧 {t("p2.textbooks.listenStudy")}
            </p>
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
              <span>
                {t("p2.myLearning.totalTime")}: {formatStudySeconds(item.listen.listened_seconds || 0, t)}
              </span>
              <span>
                총 재생 {Number(item.listen.sentence_play_count || 0)}회
              </span>
              <span>
                고유 문장 {Number(item.listen.studied_unique_sentence_count || 0)}개
              </span>
              {Number(item.listen.page_count || 0) > 0 && (
                <span>
                  PAGE {Number(item.listen.completed_page_count || 0)}/{Number(item.listen.page_count)}
                </span>
              )}
              {Number(item.listen.total_sentence_count || 0) > 0 && (
                <span>
                  문장 {Number(item.listen.studied_unique_sentence_count || 0)}/
                  {Number(item.listen.total_sentence_count)}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <Link to={href}>
            <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700">
              {mode === "bookmarked"
                ? t("p2.myLearning.study")
                : isCompleted
                  ? t("p2.myLearning.reviewAgain")
                  : t("p2.myLearning.continueStudy")}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </Link>
          {mode === "bookmarked" && (
            <button
              type="button"
              onClick={() => onUnbookmark?.(textbook.id)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t("p2.myLearning.unbookmark")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}