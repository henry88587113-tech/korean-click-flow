import React from "react";
import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { Image } from "@/components/ui/image";
import { TextbookLevelLabel } from "@/components/textbooks/TextbookCard";

/**
 * 같은 시리즈의 다른 교재(관련 교재) 카드.
 * 카탈로그 sanitize DTO만 표시하며, 실제 열 때는 getTextbookReaderAccess gate를 그대로 거친다.
 */
export default function RelatedTextbooks({ items }) {
  const { t } = useI18n();
  if (!items || items.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="text-base font-bold text-slate-800">{t("p2.textbooks.relatedSeries")}</h2>
      <div className="mt-4 flex gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-4 lg:grid-cols-5">
        {items.map((book) => (
          <Link
            key={book.id}
            to={`/textbooks/${book.slug}/read`}
            aria-label={t("p2.textbooks.openTextbookAria", { title: book.title })}
            className="block w-44 shrink-0 rounded-2xl border border-slate-200 bg-white p-3 transition-colors hover:border-blue-300 hover:shadow-sm md:w-auto"
          >
            <div className="aspect-[4/5] w-full overflow-hidden rounded-xl bg-slate-50">
              {book.cover_image_url ? (
                <Image
                  src={book.cover_image_url}
                  alt={book.title}
                  className="h-full w-full object-contain"
                  fittingType="fit"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center">
                  <BookOpen className="h-6 w-6 text-slate-400" aria-hidden="true" />
                </span>
              )}
            </div>
            <p className="mt-2 line-clamp-2 break-keep text-sm font-semibold text-slate-800">{book.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">
              <TextbookLevelLabel level={book.level} levelLabel={book.level_label} />
            </p>
            <p className="mt-1.5 text-xs font-semibold text-blue-600">
              {t("p2.textbooks.openTextbook")} →
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}