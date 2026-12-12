/**
 * 학습 기록 섹션용 대시보드 목업.
 *
 * 설명용 UI 목업(샘플 데이터) — 실제 학습 기록 Entity와 무관합니다.
 * 실제 사용자 데이터를 불러오지 않으며, 실제 기록은 마이페이지에서만 표시됩니다.
 * 실제 데이터가 연결될 때 이 목업을 교체하면 됩니다.
 */
import { TrendingUp, Flame, Clock } from "lucide-react";

const SAMPLE = {
  todayWords: 18,
  todaySentences: 12,
  accuracy: 82,
  streak: 5,
  weeklyMinutes: 96,
  weak: ["~에 가다", "~을 좋아한다", "얼마"],
  recommend: "빈칸 채우기 · 복습",
};

function Stat({ label, value, unit, accent }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-xl font-bold ${accent || "text-slate-800"}`}>
        {value}
        {unit && <span className="ml-0.5 text-sm font-semibold text-slate-400">{unit}</span>}
      </p>
    </div>
  );
}

export default function DashboardMockup() {
  return (
    <div
      role="img"
      aria-label="학습 기록 화면 예시"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="border-b border-slate-100 bg-slate-50 px-5 py-3">
        <p className="text-sm font-bold text-slate-700">나의 학습 기록</p>
        <p className="text-xs text-slate-500">오늘의 학습 요약</p>
      </div>
      <div className="space-y-3 p-5">
        <div className="grid grid-cols-2 gap-3">
          <Stat label="오늘 학습한 단어" value={SAMPLE.todayWords} unit="개" accent="text-blue-700" />
          <Stat label="완성한 문장" value={SAMPLE.todaySentences} unit="개" accent="text-emerald-700" />
          <Stat label="오늘의 정답률" value={SAMPLE.accuracy} unit="%" accent="text-blue-700" />
          <Stat label="연속 학습" value={SAMPLE.streak} unit="일" accent="text-amber-600" />
        </div>

        <div className="flex items-center justify-between rounded-xl bg-blue-50 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-blue-700">
            <Clock className="h-4 w-4" /> 이번 주 학습 시간
          </span>
          <span className="text-sm font-bold text-slate-700">{SAMPLE.weeklyMinutes}분</span>
        </div>

        <div className="rounded-xl border border-slate-100 p-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-red-500">
            <TrendingUp className="h-3.5 w-3.5" /> 자주 틀린 표현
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
            <Flame className="h-4 w-4" /> 추천 복습 게임
          </span>
          <span className="text-sm font-bold text-slate-700">{SAMPLE.recommend}</span>
        </div>
      </div>
      <div className="border-t border-slate-100 bg-slate-50 px-5 py-2.5">
        <p className="text-center text-xs text-slate-400">
          화면은 학습 기록 기능을 설명하기 위한 예시입니다.
        </p>
      </div>
    </div>
  );
}