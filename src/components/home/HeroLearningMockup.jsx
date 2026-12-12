import { BookOpen, Video, Gamepad2, BarChart3 } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

// 히어로 전용 학습 플랫폼 목업.
// 게임만이 아니라 교재·수업·게임·학습기록이 연결된 화면을 CSS + lucide로 표현한다.
// 실제 데이터 없음(정적 예시). 한국어 문장은 학습 콘텐츠이므로 번역하지 않는다.
export default function HeroLearningMockup() {
  const { t } = useI18n();

  const SIDE_CARDS = [
    { icon: Video, bg: "bg-blue-100", text: "text-blue-600", key: "p5.home.visualZoom" },
    { icon: Gamepad2, bg: "bg-indigo-100", text: "text-indigo-600", key: "p5.home.visualGame" },
    { icon: BarChart3, bg: "bg-amber-100", text: "text-amber-600", key: "p5.home.visualRecords" },
  ];

  return (
    <div className="w-full max-w-md md:max-w-xl">
      {/* 큰 학습 화면: 디지털 교재 문장 학습 */}
      <div className="overflow-hidden rounded-3xl border border-white/20 bg-white shadow-2xl">
        <div className="flex items-center gap-1.5 bg-slate-100 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="ml-2 text-[10px] font-bold text-slate-400">malmoonclick.com</span>
        </div>
        <div className="p-5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
              <BookOpen className="h-3.5 w-3.5" />
              {t("p5.home.visualBook")}
            </span>
            <span className="text-[10px] font-bold text-slate-400">3 / 10</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full w-[30%] rounded-full bg-blue-500" />
          </div>

          <div className="mt-4 rounded-2xl border border-slate-100 bg-gradient-to-b from-blue-50 to-white p-4">
            <p className="text-center text-xl font-extrabold leading-relaxed text-slate-800 md:text-2xl">
              안녕하세요
            </p>
            <p className="mt-2 text-center text-base font-bold text-slate-600 md:text-lg">
              저는 한국어를 배워요
            </p>
            <p className="mt-2 text-center text-[11px] font-medium text-slate-400">
              Hello, I am learning Korean
            </p>
          </div>

          <div className="mt-3 flex items-center gap-1.5 rounded-xl border-2 border-blue-400 bg-white px-3 py-2">
            <span className="text-sm font-bold text-slate-800">저는 한국어를 배</span>
            <span className="inline-block h-4 w-0.5 animate-pulse bg-blue-500" />
          </div>

          <div className="mt-2 flex items-center justify-center gap-1">
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold text-emerald-600">
              ✓ +10
            </span>
          </div>
        </div>
      </div>

      {/* 작은 보조 카드: Zoom 수업 / 게임 학습 / 학습기록 */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {SIDE_CARDS.map((c) => {
          const Icon = c.icon;
          return (
            <span
              key={c.key}
              className="flex items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-lg"
            >
              <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${c.bg} ${c.text}`}>
                <Icon className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-bold text-slate-700">{t(c.key)}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}