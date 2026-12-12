import React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  difficultyDetailOptions,
  difficultyLevelMeta,
  examDifficultyLabel,
  examDifficultyShort,
} from "@/components/exams/examDifficulty";

// 시험 난이도 배지.
// - variant="cover": 표지 위에 겹쳐 표시하는 짧은 배지('초급', '중급', '고급')
// - variant="detail": 시험 정보 영역에 세부 수준까지 표시('초급 하', '중급 입문')
// 표지 원본(PDF·Heyzine 이미지)은 수정하지 않고 이 배지만 위에 얹는다.
export default function ExamLevelBadge({ exam, variant = "cover", className = "" }) {
  const level = difficultyLevelMeta(exam?.difficulty_level);
  if (!level) return null;

  if (variant === "cover") {
    return (
      <span
        className={cn(
          "pointer-events-none inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-extrabold leading-none tracking-tight text-white shadow-lg ring-2 backdrop-blur-sm",
          level.coverClass,
          className
        )}
      >
        {level.label}
      </span>
    );
  }

  const detail = difficultyDetailOptions(level.value).find((d) => d.value === exam?.difficulty_detail);

  return (
    <Badge variant="outline" className={cn("gap-1 font-bold", level.softClass, className)}>
      {examDifficultyShort(exam)}
      {detail ? <span className="font-semibold opacity-80">{detail.label}</span> : null}
      <span className="sr-only">{examDifficultyLabel(exam)}</span>
    </Badge>
  );
}