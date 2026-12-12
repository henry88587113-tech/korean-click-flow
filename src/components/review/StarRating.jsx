import { useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nContext";

export function StarRatingDisplay({ rating = 0, size = "sm" }) {
  const sizes = { sm: "h-3.5 w-3.5", md: "h-4 w-4", lg: "h-6 w-6" };
  const iconSize = sizes[size] || sizes.sm;
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={cn(
            iconSize,
            n <= rating ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-200"
          )}
        />
      ))}
    </div>
  );
}

export function StarRatingInput({ value = 0, onChange }) {
  const { t } = useI18n();
  const [hover, setHover] = useState(0);
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange?.(n)}
          onMouseEnter={() => setHover(n)}
          onMouseLeave={() => setHover(0)}
          className="touch-manipulation rounded p-1 transition-transform hover:scale-110"
          aria-label={t("review.ratingAria", { n })}
        >
          <Star
            className={cn(
              "h-8 w-8 transition-colors",
              n <= (hover || value) ? "fill-amber-400 text-amber-400" : "fill-slate-200 text-slate-300"
            )}
          />
        </button>
      ))}
    </div>
  );
}