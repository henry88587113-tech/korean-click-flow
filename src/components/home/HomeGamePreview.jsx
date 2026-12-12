import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import Reveal from "@/components/home/Reveal";
import { AVAILABLE_GAMES } from "@/lib/gameCatalog";
import { useI18n } from "@/i18n/I18nContext";

const AREA_KEY_MAP = {
  "단어": "word",
  "문장": "sentence",
  "문법": "grammar",
  "듣기": "listening",
  "말하기": "speaking",
};

export default function HomeGamePreview() {
  const { isAuthenticated } = useAuth();
  const { t } = useI18n();
  // 비로그인 → 로그인 안내, 로그인 → 해당 게임 소개 페이지
  const tryHref = isAuthenticated ? null : "/login";
  // 이용 가능한 게임 중 최대 3개만 노출(준비 중 게임은 대표 게임에 강제 포함하지 않음)
  const preview = AVAILABLE_GAMES.slice(0, 3);

  return (
    <section id="games-preview" className="scroll-mt-20 bg-white py-16 md:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="text-center">
          <h2 className="break-keep text-2xl font-bold text-slate-800 md:text-3xl">
            {t("p2.home.gamesTitle")}
          </h2>
          <p className="mt-4 break-keep text-base text-slate-600">
            {t("p2.home.gamesDesc")}
          </p>
        </Reveal>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {preview.map((g, i) => {
            const Icon = g.Icon;
            const dest = tryHref || g.to;
            const gameName = t(`game.catalog.${g.code}.name`);
            const gameDesc = t(`game.catalog.${g.code}.desc`);
            return (
              <Reveal key={g.code} delay={i * 80}>
                <Link
                  to={dest}
                  aria-label={t("p2.home.gamesTryAria", { name: gameName })}
                  className="block h-full rounded-2xl border border-slate-100 bg-white p-7 shadow-sm transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                    <Icon className="h-7 w-7" />
                  </span>
                  <h3 className="mt-5 text-lg font-bold text-slate-800">{gameName}</h3>
                  <p className="mt-2 break-keep text-sm leading-relaxed text-slate-600">{gameDesc}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {g.areas.map((a) => (
                      <span
                        key={a}
                        className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-600"
                      >
                        {t(`game.area.${AREA_KEY_MAP[a] || a}`)}
                      </span>
                    ))}
                  </div>
                  <span className="mt-5 inline-flex items-center text-sm font-semibold text-blue-600">
                    {t("p2.home.gamesTry")} <ArrowRight className="ms-1 h-4 w-4" />
                  </span>
                </Link>
              </Reveal>
            );
          })}
        </div>

        <Reveal className="mt-10 text-center">
          <Link to="/games">
            <Button
              variant="outline"
              className="rounded-xl border-blue-200 px-6 py-3 text-base text-blue-700 hover:bg-blue-50"
            >
              {t("p2.home.gamesViewAll")}
              <ArrowRight className="ms-2 h-4 w-4" />
            </Button>
          </Link>
          <p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-slate-500">
            <Sparkles className="h-4 w-4 text-amber-500" />
            {t("p2.home.gamesMore")}
          </p>
        </Reveal>
      </div>
    </section>
  );
}