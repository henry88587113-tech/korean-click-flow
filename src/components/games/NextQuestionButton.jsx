import React from "react";
import { Button } from "@/components/ui/button";
import { ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 학습형 게임 공통 "다음 문제" / "결과 보기" 버튼.
 * 정답·오답 판정 후 피드백 영역 아래에 표시하며, 학생이 직접 눌러야 다음 문제로 이동한다.
 * 자동 이동은 하지 않는다. 마지막 문제이면 isLast=true 로 "결과 보기" 문구를 사용한다.
 */
export default function NextQuestionButton({ isLast = false, disabled = false, onClick, className = "" }) {
  const { t } = useI18n();
  return (
    <Button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`mt-4 w-full rounded-xl py-3 text-base font-bold disabled:opacity-50 ${className}`}
    >
      {isLast ? t("p2.run.seeResult") : t("p2.run.nextQuestion")}
      <ChevronRight className="ml-2 h-5 w-5" />
    </Button>
  );
}