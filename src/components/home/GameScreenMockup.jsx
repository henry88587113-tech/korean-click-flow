/**
 * 히어로 섹션용 게임 화면 목업.
 *
 * 설명용 UI 목업(샘플 데이터) — 실제 Entity/게임 상태와 무관합니다.
 * 한국어 학습 문장과 선택지는 원문을 유지하고, 주변 UI만 선택 언어로 번역합니다.
 */
import { Check, X } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

const SAMPLE = {
  prompt: "오늘은 날씨가 ____ 좋습니다.",
  options: ["매우", "조금", "별로", "항상"],
  correct: "매우",
  selected: "매우",
  progress: 3,
  total: 10,
  score: 300,
  correctCount: 2,
  wrongCount: 1,
  expressions: ["반갑습니다", "감사합니다", "잠시만요"],
};

export default function GameScreenMockup() {
  const { t } = useI18n();

  return (
    <div
      role="img"
      aria-label={t("p2.home.mockup.ariaLabel")}
      className="relative mx-auto w-full max-w-md"
    >
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-red-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
          <span className="ms-3 truncate text-xs font-medium text-slate-400">
            {t("p2.home.mockup.title")}
          </span>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span dir="ltr" className="text-slate-500">
              {SAMPLE.progress} / {SAMPLE.total}
            </span>
            <span dir="ltr" className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700">
              {SAMPLE.score}{t("p2.home.mockup.scoreUnit")}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-500"
              style={{ width: `${(SAMPLE.progress / SAMPLE.total) * 100}%` }}
            />
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
            <p className="text-xs font-bold text-blue-500">
              {t("p2.home.mockup.instruction")}
            </p>
            <p dir="auto" className="mt-2 break-keep text-xl font-bold leading-relaxed text-slate-800">
              {SAMPLE.prompt}
            </p>
          </div>

          <div dir="auto" className="grid grid-cols-2 gap-2">
            {SAMPLE.options.map((opt) => {
              const isCorrect = opt === SAMPLE.correct;
              const isSelected = opt === SAMPLE.selected;
              return (
                <div
                  key={opt}
                  className={`flex items-center justify-center rounded-lg border-2 px-3 py-2.5 text-sm font-semibold ${
                    isCorrect
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-500"
                  }`}
                >
                  {opt}
                  {isCorrect && isSelected && <Check className="ms-1 h-3.5 w-3.5" />}
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-700">
            <span className="flex items-center gap-1">
              <Check className="h-3.5 w-3.5" />
              {t("p2.home.mockup.correct")} <span dir="ltr">{SAMPLE.correctCount}</span>
            </span>
            <span className="flex items-center gap-1 text-red-500">
              <X className="h-3.5 w-3.5" />
              {t("p2.home.mockup.wrong")} <span dir="ltr">{SAMPLE.wrongCount}</span>
            </span>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-400">
              {t("p2.home.mockup.learnedExpressions")}
            </p>
            <div dir="auto" className="mt-1.5 flex flex-wrap gap-1.5">
              {SAMPLE.expressions.map((expression) => (
                <span
                  key={expression}
                  className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700"
                >
                  {expression}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute -inset-3 -z-10 rounded-3xl bg-gradient-to-br from-blue-100/60 to-emerald-100/50 blur-2xl" />
    </div>
  );
}
