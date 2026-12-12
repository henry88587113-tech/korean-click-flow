import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Share2 } from "lucide-react";
import ExamShareDialog from "@/components/exams/ExamShareDialog";
import { cn } from "@/lib/utils";

// 시험 카드·결과 화면 공유 버튼. 실제 공유 동작은 ExamShareDialog가 담당한다.
export default function ExamShareButton({ exam, coverUrl = "", variant = "outline", size = "sm", label = "공유", className }) {
  const [open, setOpen] = useState(false);
  if (!exam || exam.status !== "published" || exam.is_level_test === true) return null;

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className={cn("rounded-xl", className)}
      >
        <Share2 className="h-4 w-4" />
        {label ? <span className="ml-1.5">{label}</span> : null}
      </Button>
      <ExamShareDialog open={open} onOpenChange={setOpen} exam={exam} coverUrl={coverUrl} />
    </>
  );
}