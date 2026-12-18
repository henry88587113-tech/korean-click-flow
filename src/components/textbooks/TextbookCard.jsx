import React from "react";
import { Link } from "react-router-dom";
import { BookOpen, Eye, ArrowRight, Headphones } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { Image } from "@/components/ui/image";
import TextbookAccessBadge from "./TextbookAccessBadge";
import TextbookBookmarkButton from "@/components/textbooks/TextbookBookmarkButton";
import { textbookSubtitleForLang } from "@/lib/textbookSubtitleKo";

// 교재 제목은 관리자가 등록한 원문 그대로 표시하며 자동 번역하지 않는다.
// UI 문구(배지·버튼·라벨)만 t()로 번역한다.
const SUBJECT_KEYS = {
  korean: "p2.textbooks.subjectKorean",
  english: "p2.textbooks.subjectEnglish",
  myanmar_korean: "p2.textbooks.subjectMyanmarKorean",
  other: "p2.textbooks.subjectOther",
};
const LEVEL_KEYS = {
  intro: "p2.textbooks.levelIntro",
  beginner: "p2.textbooks.levelBeginner",
  elementary: "p2.textbooks.levelElementary",
  intermediate: "p2.textbooks.levelIntermediate",
  advanced: "p2.textbooks.levelAdvanced",
};

export function TextbookSubjectLabel({ subject }) {
  const { t } = useI18n();
  return t(SUBJECT_KEYS[subject] || SUBJECT_KEYS.other);
}

export function TextbookLevelLabel({ level, levelLabel }) {
  const { t } = useI18n();
  const base = LEVEL_KEYS[level] ? t(LEVEL_KEYS[level]) : "";
  return levelLabel ? `${base} ${levelLabel}`.trim() : base;
}

export default function TextbookCard({ textbook, initialBookmarked = null }) {
  const { t, lang } = useI18n();
  const href = `/textbooks/${textbook.slug}/read`;
  const dateSource = textbook.published_at || textbook.created_date || "";
  const dateText = dateSource ? dateSource.slice(0, 10).split("-").join(".") : "";
  const viewCount = Number(textbook.view_count || 0);
  const subtitle = textbookSubtitleForLang(textbook, lang);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition hover:shadow-md">
      <div className="relative">
        <Link to={href} className="block" aria-label={t("p2.textbooks.openTextbookAria", { title: textbook.title })}>
          {/* 표지 원본 비율(4:5) 박스 — 잘림/찌그러짐 없이 전체 표지를 보여 준다. */}
          <div className="aspect-[4/5] w-full overflow-hidden bg-slate-50">
            {textbook.cover_image_url ? (
              <Image
                src={textbook.cover_image_url}
                alt={textbook.title}
                className="h-full w-full object-contain"
                fittingType="fit"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-b from-blue-50 to-slate-100 text-slate-400">
                <BookOpen className="h-10 w-10" aria-hidden="true" />
                <span className="line-clamp-2 px-4 text-center text-xs font-medium text-slate-400">
                  {textbook.title}
                </span>
              </div>
            )}
          </div>
        </Link>
        {/* 담아두기 — 카드 클릭을 방해하지 않는 오버레이 버튼 */}
        <div className="absolute end-2 top-2 z-10">
          <TextbookBookmarkButton textbookId={textbook.id} initialBookmarked={initialBookmarked} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4 text-start">
        <h3 className="break-keep text-base font-bold text-slate-800">{textbook.title}</h3>
        {subtitle && (
          <p className="break-keep text-xs leading-relaxed text-slate-500">{subtitle}</p>
        )}

        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            <TextbookSubjectLabel subject={textbook.subject} />
          </span>
          <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            <TextbookLevelLabel level={textbook.level} levelLabel={textbook.level_label} />
          </span>
          {textbook.listen_repeat_available && (
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
              <Headphones className="me-1 inline h-3 w-3" aria-hidden="true" />
              {t("p2.textbooks.listenBadge")}
            </span>
          )}
        </div>

        <div className="mt-auto space-y-1.5 pt-2 text-xs text-slate-400">
          {dateText && <p>{dateText}</p>}
          <p
            className="flex items-center gap-1"
            aria-label={t("p2.textbooks.viewCountAria", { count: viewCount })}
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{viewCount}</span>
            <span className="sr-only">{t("p2.textbooks.viewCount")}</span>
          </p>
        </div>

        <TextbookAccessBadge accessType={textbook.access_type} />

        {/* 일반교재 카드 진입 버튼은 [교재 열기] 하나만 — 음성 학습은 Reader 내부 모듈에서.
            음성 학습 가능은 위 배지로만 표시한다. */}
        <Link to={href} className="mt-1 block">
          <span className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
            {t("p2.textbooks.openTextbook")}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </span>
        </Link>
      </div>
    </div>
  );
}