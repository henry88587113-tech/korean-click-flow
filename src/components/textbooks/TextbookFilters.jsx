import React from "react";
import { Search } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function FilterChips({ label, options, active, onChange }) {
  return (
    <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-6">
      <span className="text-xs font-bold text-slate-500 md:w-16">{label}</span>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((option) => {
          const isActive = option.value === active;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              aria-pressed={isActive}
              className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
                isActive
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function TextbookFilters({
  level,
  bookType,
  sort,
  search,
  onLevel,
  onBookType,
  onSort,
  onSearch,
}) {
  const { t } = useI18n();
  const all = { value: "all", label: t("common.all") };

  const levelOptions = [
    all,
    { value: "intro", label: t("p2.textbooks.levelIntro") },
    { value: "beginner", label: t("p2.textbooks.levelBeginner") },
    { value: "elementary", label: t("p2.textbooks.levelElementary") },
    { value: "intermediate", label: t("p2.textbooks.levelIntermediate") },
    { value: "advanced", label: t("p2.textbooks.levelAdvanced") },
  ];
  const bookTypeOptions = [
    all,
    { value: "main", label: t("p2.textbooks.typeMain") },
    { value: "appendix", label: t("p2.textbooks.typeAppendix") },
    { value: "gamebook", label: t("p2.textbooks.typeGamebook") },
    { value: "speaking", label: t("p2.textbooks.typeSpeaking") },
    { value: "topik", label: t("p2.textbooks.typeTopik") },
  ];
  const sortOptions = [
    { value: "latest", label: t("p2.textbooks.sortLatest") },
    { value: "popular", label: t("p2.textbooks.sortPopular") },
    { value: "views", label: t("p2.textbooks.sortViews") },
    { value: "name", label: t("p2.textbooks.sortName") },
  ];

  return (
    <div className="space-y-3">
      <FilterChips label={t("p2.textbooks.filterLevel")} options={levelOptions} active={level} onChange={onLevel} />
      <FilterChips label={t("p2.textbooks.filterType")} options={bookTypeOptions} active={bookType} onChange={onBookType} />
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative md:flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <Input
            type="search"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={t("p2.textbooks.searchPlaceholder")}
            aria-label={t("common.search")}
            className="ps-9"
          />
        </div>
        <Select value={sort} onValueChange={onSort}>
          <SelectTrigger className="w-full md:w-40" aria-label={t("p2.textbooks.filterSort")}>
            <SelectValue placeholder={t("p2.textbooks.filterSort")} />
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}