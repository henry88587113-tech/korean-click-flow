import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { AVAILABLE_GAMES } from "@/lib/gameCatalog";

// About 전용 실제 게임 preview.
// gameCatalog의 기존 metadata(이름/icon/설명)를 READ ONLY로 사용하며,
// 게임 component·catalog·route는 전혀 수정/추가하지 않는다. 카드는 이동 링크 없음.
const PICK_CODES = ["typing", "fill_blank", "listening", "image_word_typing", "sentence_order", "tikitaka"];

const ACCENTS = [
  "bg-blue-50 text-blue-600",
  "bg-indigo-50 text-indigo-600",
  "bg-cyan-50 text-cyan-600",
  "bg-purple-50 text-purple-600",
  "bg-amber-50 text-amber-600",
  "bg-emerald-50 text-emerald-600",
];

export default function AboutGames() {
  const { t } = useI18n();
  const games = PICK_CODES.map((code) => AVAILABLE_GAMES.find((g) => g.code === code)).filter(Boolean);

  return (
    <section className="bg-white py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="text-center">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-3xl">
            {t("p5.about.gamesTitle")}
          </h2>
          <p className="mx-auto mt-3 max-w-2xl break-keep text-sm leading-relaxed text-slate-600 md:text-base">
            {t("p5.about.gamesDesc")}
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((g, i) => {
            const Icon = g.Icon;
            return (
              <div
                key={g.code}
                className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${ACCENTS[i % ACCENTS.length]}`}
                >
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="break-keep text-base font-bold text-slate-800">{g.name}</p>
                  <p className="mt-1.5 break-keep text-sm leading-relaxed text-slate-500">{g.description}</p>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-8 text-center">
          <Link
            to="/games"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-base font-bold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700"
          >
            {t("p5.about.gamesCta")}
            <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
      </div>
    </section>
  );
}