import React from "react";
import { Search } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { TV_CATEGORIES } from "@/lib/tvCategories";

/**
 * 말문클릭 TV 카테고리 필터 + 검색.
 * - 카테고리 칩: 전체 + 고정 6개 카테고리
 * - 검색 대상: title, description (공개 dataset 기준 client filtering)
 */
export default function VideoFilters({
  activeCategory,
  onChangeCategory,
  searchValue,
  onSearchChange,
}) {
  const { t } = useI18n();

  const chips = [
    { key: "all", label: t("p5.tv.catAll") },
    ...TV_CATEGORIES.map((c) => ({ key: c.key, label: t(c.labelKey) })),
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {chips.map((chip) => {
          const active = activeCategory === chip.key;
          return (
            <button
              key={chip.key}
              type="button"
              onClick={() => onChangeCategory(chip.key)}
              aria-pressed={active}
              className={
                "rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                (active
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-blue-50 hover:text-blue-700")
              }
            >
              {chip.label}
            </button>
          );
        })}
      </div>
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          type="search"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t("p5.tv.searchPlaceholder")}
          aria-label={t("p5.tv.searchPlaceholder")}
          className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-700 placeholder:text-slate-400 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-200"
        />
      </div>
    </div>
  );
}