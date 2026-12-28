/**
 * 학습 기록 섹션용 대시보드 목업.
 *
 * 설명용 UI 목업(샘플 데이터) — 실제 학습 기록 Entity와 무관합니다.
 * 실제 사용자 데이터를 불러오지 않으며, 실제 기록은 마이페이지에서만 표시됩니다.
 * 실제 데이터가 연결될 때 이 목업을 교체하면 됩니다.
 *  · 2026-12-28 Wave 2: 영어 모드에서 목업 라벨이 한국어로 남던 문제 수리(i18n).
 */
import { TrendingUp, Flame, Clock } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

const SAMPLE = {
  todayWords: 18,
  todaySentences: 12,
  accuracy: 82,
  streak: 5,
  weeklyMinutes: 96,
  weak: ["~에 가다", "~을 좋아한다", "얼마"],
};

function Stat({ label, value, unit, accent }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${accent || "text-slate-800"}`}>
        {value}
        {unit ? <span className="ml-0.5 text-sm font-semibold text-slate-400">{unit}</span> : null}
      </p>
    </div>
  );
}

export default function DashboardMockup() {
  const { t } = useI18n();
  const countUnit = t("p25.learningNav.mockUnitCount");
  return (
    <div
      role="img"
      aria-label={t("p25.learningNav.mockAria")}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
        <p className="text-sm font-bold text-slate-700">{t("p25.learningNav.mockTitle")}</p>
        <p className="text-xs text-slate-500">{t("p25.learningNav.mockSub")}</p>
      </div>
      <div className="space-y-3 p-5">
        <div className="grid grid-cols-2 gap-3">
          <Stat label={t("p25.learningNav.mockWords")} value={SAMPLE.todayWords} unit={countUnit} accent="text-blue-700" />
          <Stat label={t("p25.learningNav.mockSentences")} value={SAMPLE.todaySentences} unit={countUnit} accent="text-emerald-700" />
          <Stat label={t("p25.learningNav.mockAccuracy")} value={SAMPLE.accuracy} unit="%" accent="text-blue-700" />
          <Stat label={t("p25.learningNav.mockStreak")} value={SAMPLE.streak} unit={t("p25.learningNav.mockUnitDay")} accent="text-amber-600" />
        </div>

        <div className="flex items-center justify-between rounded-xl bg-blue-50 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-blue-700">
            <Clock className="h-4 w-4" /> {t("p25.learningNav.mockWeekly")}
          </span>
          <span className="text-sm font-bold text-slate-700">{t("p25.learningNav.mockWeeklyMin", { n: SAMPLE.weeklyMinutes })}</span>
        </div>

        <div className="rounded-xl border border-slate-100 p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-red-500">
            <TrendingUp className="h-3.5 w-3.5" /> {t("p25.learningNav.mockWeak")}
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SAMPLE.weak.map((e) => (
              <span key={e} className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600">
                {e}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
            <Flame className="h-4 w-4" /> {t("p25.learningNav.mockRecommend")}
          </span>
          <span className="text-sm font-bold text-slate-700">{t("p25.learningNav.mockRecommendValue")}</span>
        </div>
      </div>
      <div className="border-t border-slate-100 bg-slate-50 px-5 py-2.5">
        <p className="text-center text-xs text-slate-400">
          {t("p25.learningNav.mockNote")}
        </p>
      </div>
    </div>
  );
}
