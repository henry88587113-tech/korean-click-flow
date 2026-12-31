import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, ArrowRight, CheckCircle2, Lock } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";
import {
  AVAILABLE_GAMES,
  COMING_GAMES,
  LEVEL_FILTERS,
  AREA_FILTERS,
  LEVEL_LABELS,
  recommendedLevelLabel,
} from "@/lib/gameCatalog";
import { getGameNameKey } from "@/lib/gameDisplayNames";
import GameReviewPreview from "@/components/games/GameReviewPreview";
import UsageGuideButton from "@/components/help/UsageGuide";
import { useAuth } from "@/lib/AuthContext";
import { isGuestAllowedGame } from "@/lib/membershipAccess";
import { lastPlayEmoji, lastPlayLabel, lastPlayRoute, readLastPlay } from "@/lib/lastPlay";

// 카탈로그의 내부 값(한국어 코드)은 필터 비교용으로 그대로 유지하고,
// 화면에 출력되는 문자열만 t()로 변환한다. game key·URL·available은 변경하지 않는다.
const AREA_KEY_BY_LABEL = {
  "단어": "game.area.word",
  "문장": "game.area.sentence",
  "문법": "game.area.grammar",
  "듣기": "game.area.listening",
  "말하기": "game.area.speaking",
};
const LEVEL_KEY_BY_LABEL = {
  "초급자": "p2.game.lvBeginner",
  "중급자": "p2.game.lvIntermediate",
  "고급자": "p2.game.lvAdvanced",
};
const LEVEL_MIX_KEYS = {
  "초급자 · 중·고급자": "p2.catalog.levelMixBegIntAdv",
  "초급 · 중·고급": "p2.catalog.levelMixBegIntAdvShort",
  "초급 · 중급 · 고급": "p2.catalog.levelBegIntAdvPlain",
  "중·고급자": "p2.catalog.levelIntAdvLearner",
};

function translateLevelText(text, t) {
  if (LEVEL_MIX_KEYS[text]) return t(LEVEL_MIX_KEYS[text]);
  const parts = String(text).split(" · ");
  if (parts.length > 1 && parts.every((p) => LEVEL_KEY_BY_LABEL[p])) {
    return parts.map((p) => t(LEVEL_KEY_BY_LABEL[p])).join(" · ");
  }
  return text;
}

function translateFilterLabel(label, t) {
  if (label === "전체") return t("common.all");
  if (AREA_KEY_BY_LABEL[label]) return t(AREA_KEY_BY_LABEL[label]);
  if (LEVEL_KEY_BY_LABEL[label]) return t(LEVEL_KEY_BY_LABEL[label]);
  return label;
}

function FilterChips({ items, active, onChange, label, formatLabel }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {items.map((it) => {
        const isActive = it === active;
        return (
          <button
            key={it}
            type="button"
            onClick={() => onChange(it)}
            aria-pressed={isActive}
            className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 ${
              isActive
                ? "border-blue-600 bg-blue-600 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700"
            }`}
          >
            {formatLabel ? formatLabel(it, t) : it}
          </button>
        );
      })}
    </div>
  );
}

function resolveGameStartHref(game) {
  // sentence_transform은 자체 소개/난이도 선택 화면을 사용한다.
  // catalog.route가 누락되거나 이전 Preview 상태가 남아 있어도
  // /games/start/sentence_transform fallback으로 빠지지 않도록 진입점을 고정한다.
  if (game?.code === "sentence_transform") return "/games/sentence-transform";
  return game?.route || `/games/start/${game?.code}`;
}

function GameCard({ game, isGuest = false }) {
  const { t } = useI18n();
  const Icon = game.Icon;
  const rawLevelText = game.recommendedLevelText || recommendedLevelLabel(game.levels);
  const levelText = translateLevelText(rawLevelText, t);
  const nameKey = getGameNameKey(game.code);
  const name = nameKey ? t(nameKey) : game.name;
  // 비회원은 무료 체험 대상 게임만 바로 시작할 수 있다 — 나머지는 로그인 벽이 열리므로
  // 목록 카드에도 '회원 전용' 배지를 분명히 보여 준다(뮤즈 검수 FAIL: 전부 Available 로 표기).
  const memberOnly = isGuest && !isGuestAllowedGame(game.code);
  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <Icon className="h-6 w-6" />
        </span>
        {memberOnly ? (
          <span
            data-testid={`game-card-member-only-${game.code}`}
            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600"
          >
            <Lock className="h-3 w-3" /> {t("p2.catalog.memberOnly")}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-600">
            <CheckCircle2 className="h-3 w-3" /> {t("p2.catalog.available")}
          </span>
        )}
      </div>
      <h3 className="mt-4 text-lg font-bold text-slate-800">
        {name}
        {game.badge && (
          <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 align-middle text-[10px] font-bold text-violet-700">
            {game.badge}
          </span>
        )}
        {game.pilot && (
          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">{t("p2.catalog.pilot")}</span>
        )}
      </h3>
      <p className="mt-2 flex-1 break-keep text-sm leading-relaxed text-slate-600">{t(`game.catalog.${game.code}.desc`)}</p>

      <dl className="mt-4 space-y-1.5 text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-slate-600">{t("p2.catalog.recommendedLevel")}</span>
          <span>{levelText}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" />
          <span className="font-semibold text-slate-600">{t("p2.catalog.estimatedTime")}</span>
          <span>{t("p2.catalog.aboutMin", { n: game.estMinutes })}</span>
        </div>
      </dl>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {game.areas.map((a) => (
          <span key={a} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            {t(AREA_KEY_BY_LABEL[a] || a)}
          </span>
        ))}
      </div>

      <Link to={resolveGameStartHref(game)} className="mt-5" aria-label={t("p2.catalog.startGameAria", { name })}>
        <Button className="w-full bg-blue-600 hover:bg-blue-700">
          {t("p2.common.start")} <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </Link>
    </div>
  );
}

function ComingCard({ game }) {
  const { t } = useI18n();
  const Icon = game.Icon;
  const nameKey = getGameNameKey(game.code);
  const name = nameKey ? t(nameKey) : game.name;
  return (
    <div className="flex h-full flex-col rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6">
      <div className="flex items-center justify-between">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
          <Icon className="h-6 w-6" />
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
          <Lock className="h-3 w-3" /> {t("game.comingSoon")}
        </span>
      </div>
      <h3 className="mt-4 text-base font-bold text-slate-600">{name}</h3>
      <p className="mt-2 flex-1 break-keep text-sm leading-relaxed text-slate-500">{t(`game.catalog.${game.code}.desc`)}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {game.areas.map((a) => (
          <span key={a} className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
            {t(AREA_KEY_BY_LABEL[a] || a)}
          </span>
        ))}
      </div>
      <Button
        disabled
        variant="outline"
        className="mt-5 w-full border-slate-200 bg-white text-slate-400"
      >
        {t("game.comingSoon")}
      </Button>
    </div>
  );
}

export default function GameLearning() {
  const { t, lang } = useI18n();
  const isKoUi = String(lang || "ko").toLowerCase().startsWith("ko");
  const { isAuthenticated } = useAuth();
  const isGuest = !isAuthenticated;
  const [levelFilter, setLevelFilter] = useState("전체");
  const [areaFilter, setAreaFilter] = useState("전체");
  // 🃏 게임 목록 맨 위에서도 [▶ 바로 한 판] — 마지막으로 친 게임·난이도로 즉시 시작
  const last = readLastPlay();
  const quickTo = lastPlayRoute(last);
  const quickLabel = lastPlayLabel(last, t);

  const filteredAvailable = useMemo(() => {
    return AVAILABLE_GAMES.filter((g) => {
      if (levelFilter !== "전체") {
        const code = Object.entries(LEVEL_LABELS).find(([, v]) => v === levelFilter)?.[0];
        if (code && !g.levels.includes(code)) return false;
      }
      if (areaFilter !== "전체" && !g.areas.includes(areaFilter)) return false;
      return true;
    });
  }, [levelFilter, areaFilter]);

  const resetFilters = () => {
    setLevelFilter("전체");
    setAreaFilter("전체");
  };

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        {/* 헤더 영역 */}
        <section className="bg-gradient-to-b from-blue-50 to-white">
          <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <h1 className="break-keep text-3xl font-bold text-slate-800 md:text-4xl">{t("p2.catalog.titleHero")}</h1>
              <UsageGuideButton guideId="games" testId="games-usage-guide" />
            </div>
            <p className="mt-4 max-w-2xl break-keep text-base leading-relaxed text-slate-600 md:text-lg">
              {t("p2.catalog.titleDesc")}
            </p>
            {/* 🃏 첫 화면 불빛 1개 — [▶ 바로 한 판] 만 밝게 발광 */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                to={quickTo}
                data-testid="catalog-quick-play"
                className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 px-7 py-3 text-lg font-black text-slate-900 ring-2 ring-amber-200/80 shadow-[0_0_32px_-4px_rgba(253,224,71,0.95)] transition hover:scale-[1.02] active:scale-[0.99]"
              >
                <span aria-hidden="true">{lastPlayEmoji(last)}</span>
                {t("p20.gostop.quickPlay")}
              </Link>
              <span data-testid="catalog-quick-play-label" className="text-sm font-bold text-slate-500">
                {t("p20.gostop.lastPlay", { label: quickLabel })}
              </span>
            </div>
          </div>
        </section>

        {/* 🎰 전국 팔도 사투리 룰렛 — 2026-12-31 정식 탑재 · 게임 허브 맨 위 NEW 카드 */}
        <section className="mx-auto max-w-6xl px-4 pt-8" data-testid="games-satoori-roulette-section">
          <Link
            to="/games/satoori-roulette"
            data-testid="games-satoori-roulette-entry"
            aria-label={isKoUi ? "전국 팔도 사투리 룰렛 시작하기" : "Start Korean Dialect Roulette"}
            className="group flex flex-col gap-4 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-orange-50 to-white p-5 transition hover:border-amber-500 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between md:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-2xl">
                🎰
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-800">{isKoUi ? "전국 팔도 사투리 룰렛" : "Korean Dialect Roulette"}</span>
                  <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {isKoUi ? "6지역 × 6상황 · 36표현" : "6 regions × 6 situations · 36 lines"}
                  </span>
                  <span className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                    NEW
                  </span>
                </div>
                <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">
                  {isKoUi
                    ? "🎰 룰렛을 돌리면 틱-틱-틱 → 뙁! 서울·충청·전라·부산·대구·강원·제주 사투리가 표준어 짝꿍·발음 힌트·영어 뜻·꿀팁과 함께! 🎤 따라 말하고 발음 체크 · 🗺️ 어느 지역 말? 퀴즈 · 🍚 '밥 한 끼' 6컷 여행"
                    : "🎰 Spin the wheel — ticks slow to a clack! 36 expressions across 6 Korean regions with standard Korean, pronunciation hints, English meaning and tips · 🎤 speak check · 🗺️ region quiz · 🍚 6-cut 'one meal' story"}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-bold text-white transition group-hover:bg-amber-700">
              {isKoUi ? "시작하기" : "Start"} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* 🎬 K-드라마 말투 변신 — 2026-12-31 정식 탑재 · 게임 허브 NEW 카드 */}
        <section className="mx-auto max-w-6xl px-4 pt-8" data-testid="games-kdrama-tone-section">
          <Link
            to="/games/kdrama-tone"
            data-testid="games-kdrama-tone-entry"
            aria-label={isKoUi ? "K-드라마 말투 변신 시작하기" : "Start K-Drama Tone Switch"}
            className="group flex flex-col gap-4 rounded-2xl border-2 border-rose-200 bg-gradient-to-r from-rose-50 via-fuchsia-50 to-white p-5 transition hover:border-rose-400 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between md:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-400 to-fuchsia-600 text-2xl">
                🎬
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-800">{isKoUi ? "K-드라마 말투 변신" : "K-Drama Tone Switch"}</span>
                  <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {isKoUi ? "10상황 × 4말투 · 40문장" : "10 situations × 4 tones · 40 lines"}
                  </span>
                  <span className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                    NEW
                  </span>
                </div>
                <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">
                  {isKoUi
                    ? "👔직장 😎친구 👑사극 💘로맨스 — 같은 상황을 4가지 말투로 촥! 바꿔 듣고 · 말투 퀴즈 · 🎤 따라 말하기"
                    : "👔Office 😎Friend 👑Sageuk 💘Romance — switch 40 lines across 4 tones, take the tone quiz and speak along"}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white transition group-hover:bg-rose-700">
              {isKoUi ? "시작하기" : "Start"} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* 🎰 일상 짝꿍 동사 룰렛 100쌍 · 🗣️ 4단계 자동 입트임 드릴 · 🔄 한국어 동사 활용 룰렛 — 2026-12-31 정식 탑재 */}
        <section className="mx-auto max-w-6xl px-4 pt-8" data-testid="games-new-roulette-section">
          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                key: "collocation-roulette",
                emoji: "🎰",
                ko: "일상 짝꿍 동사 룰렛 100쌍",
                en: "Everyday Collocation Roulette · 100 pairs",
                badgeKo: "룰렛 · 100쌍",
                badgeEn: "Roulette · 100 pairs",
                descKo: "명사 + 동사 짝꿍 100쌍을 룰렛으로! ⭕ 맞아요 / ❌ 어색해요 판정과 초1도 아는 1줄 팁 · ⭐ 100칸 별판",
                descEn: "Spin 100 everyday noun + verb pairs, judge ⭕ / ❌ and get a one-line tip · ⭐ 100-cell star board",
                card: "border-indigo-200 bg-gradient-to-br from-indigo-50 via-violet-50 to-white hover:border-indigo-400",
                icon: "from-indigo-400 to-violet-600",
                badge: "bg-indigo-600",
                btn: "bg-indigo-600 group-hover:bg-indigo-700",
              },
              {
                key: "pattern-drill",
                emoji: "🗣️",
                ko: "4단계 자동 입트임 드릴",
                en: "4-Step Automatic Speaking Drill",
                badgeKo: "480문장 · 🎤 발음 체크",
                badgeEn: "480 sentences · mic check",
                descKo: "동사 고정 → 명사 교체 → 시제 확장 → 스피드 톡! 🎤 말하기 체크로 발음이 흔들린 문장은 자동으로 [발음 다시 공부]에 모여요",
                descEn: "Fixed verb → swap nouns → tenses → speed talk! The 🎤 mic check moves shaky sentences to Pronunciation Re-study",
                card: "border-pink-200 bg-gradient-to-br from-pink-50 via-rose-50 to-white hover:border-pink-400",
                icon: "from-pink-400 to-rose-600",
                badge: "bg-pink-600",
                btn: "bg-pink-600 group-hover:bg-pink-700",
              },
              {
                key: "verb-roulette",
                emoji: "🔄",
                ko: "한국어 동사 활용 룰렛",
                en: "Korean Verb Conjugation Roulette",
                badgeKo: "동사 10 × 6활용",
                badgeEn: "10 verbs × 6 forms",
                descKo: "가다·오다·먹다… 10동사 × 6활용 60칸 룰렛 · 소리 퀴즈 · 따라하기 · ⭐ 60칸 도장",
                descEn: "10 verbs × 6 forms = 60 cells, sound quiz, repeat-along and a ⭐ 60-cell stamp board",
                card: "border-sky-200 bg-gradient-to-br from-sky-50 via-cyan-50 to-white hover:border-sky-400",
                icon: "from-sky-400 to-cyan-600",
                badge: "bg-sky-600",
                btn: "bg-sky-600 group-hover:bg-sky-700",
              },
            ].map((g) => (
              <Link
                key={g.key}
                to={`/games/${g.key}`}
                data-testid={`games-${g.key}-entry`}
                aria-label={isKoUi ? `${g.ko} 시작하기` : `Start ${g.en}`}
                className={`group flex h-full flex-col rounded-2xl border-2 p-5 transition hover:shadow-lg ${g.card}`}
              >
                <div className="flex items-center gap-3">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl ${g.icon}`}>
                    {g.emoji}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${g.badge}`}>
                        {isKoUi ? g.badgeKo : g.badgeEn}
                      </span>
                      <span className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-0.5 text-[11px] font-black text-white">NEW</span>
                    </div>
                    <h3 className="mt-1 break-keep text-base font-black text-slate-800">{isKoUi ? g.ko : g.en}</h3>
                  </div>
                </div>
                <p className="mt-2 flex-1 break-keep text-sm leading-relaxed text-slate-600">{isKoUi ? g.descKo : g.descEn}</p>
                <span className={`mt-4 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition ${g.btn}`}>
                  {isKoUi ? "시작하기" : "Start"} <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* 🎡 한글 소리 룰렛 (가나다 휠) — 2026-12-28 정식 탑재 · 입문자 추천 NEW 카드 */}
        <section className="mx-auto max-w-6xl px-4 pt-8" data-testid="games-hangul-roulette-section">
          <Link
            to="/games/hangul-roulette"
            data-testid="games-hangul-roulette-entry"
            aria-label={t("p27.roulette.entryAria")}
            className="group flex flex-col gap-4 rounded-2xl border-2 border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-white p-5 transition hover:border-emerald-400 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between md:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-2xl">
                🎡
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-800">{t("p27.roulette.entryTitle")}</span>
                  <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {t("p27.roulette.entryBadge")}
                  </span>
                  <span className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                    NEW
                  </span>
                </div>
                <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">
                  {t("p27.roulette.entryDesc")}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition group-hover:bg-emerald-700">
              {t("p27.roulette.entryCta")} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* 🐝 한·영 스펠링 비 (Spelling Bee) — 2026-12-29 정식 탑재 · NEW 카드 */}
        <section className="mx-auto max-w-6xl px-4 pt-4" data-testid="games-spelling-bee-section">
          <Link
            to="/games/spelling-bee"
            data-testid="games-spelling-bee-entry"
            aria-label={isKoUi ? "한·영 스펠링 비 게임으로 이동" : "Go to the Korean-English Spelling Bee game"}
            className="group flex flex-col gap-4 rounded-2xl border-2 border-amber-200 bg-gradient-to-r from-amber-50 via-yellow-50 to-white p-5 transition hover:border-amber-400 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-2xl">
                🐝
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-800">{isKoUi ? "한·영 스펠링 비" : "Korean · English Spelling Bee"}</span>
                  <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[11px] font-bold text-white">{isKoUi ? "듣고 한 글자씩" : "Listen & spell"}</span>
                  <span className="rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2.5 py-0.5 text-[11px] font-black text-white">NEW</span>
                </div>
                <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">
                  {isKoUi
                    ? "단어를 듣고 자모(알파벳)를 콕콕 눌러 맞히는 스펠링 비! 한국어 60 + English 60 = 120단어 · 3하트 · 콤보 · 정답 뒤 🎤 따라 말하기 보너스"
                    : "Listen to a word and tap the jamo or letters to spell it! 120 words (Korean 60 + English 60) · 3 hearts · combos · optional say-it-aloud bonus"}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-bold text-white transition group-hover:bg-amber-700">
              {isKoUi ? "시작하기" : "Start"} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* 📝 TOPIK I·II 실전 게임 — 목록 맨 위에서 바로 찾을 수 있게 안내한다. */}
        <section className="mx-auto max-w-6xl px-4 pt-4">
          <Link
            to="/topik-game"
            aria-label={t("topik.entry.aria")}
            className="group flex flex-col gap-4 rounded-2xl border-2 border-violet-200 bg-gradient-to-r from-violet-50 to-white p-5 transition hover:border-violet-400 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between md:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-2xl">
                📝
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-800">{t("topik.entry.title")}</span>
                  <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    TOPIK I · II
                  </span>
                </div>
                <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">
                  {t("topik.entry.desc")}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white transition group-hover:bg-violet-700">
              {t("topik.entry.cta")} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* 👾 몬스터 단어 막기 (Word Defense) — 2026-12-28 정식 탑재 · 목록 맨 위 NEW 카드 */}
        <section className="mx-auto max-w-6xl px-4 pt-4">
          <Link
            to="/games/word-defense"
            data-testid="games-word-defense-entry"
            aria-label={t("p23.wordDefense.entryAria")}
            className="group flex flex-col gap-4 rounded-2xl border-2 border-sky-200 bg-gradient-to-r from-sky-50 via-indigo-50 to-white p-5 transition hover:border-sky-400 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between md:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-2xl">
                👾
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-slate-800">{t("p23.wordDefense.entryTitle")}</span>
                  <span className="rounded-full bg-gradient-to-r from-sky-500 to-indigo-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                    NEW
                  </span>
                </div>
                <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">
                  {t("p23.wordDefense.entryDesc")}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white transition group-hover:bg-indigo-700">
              {t("p23.wordDefense.entryCta")} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* 🧩🌧️ 링고 매치 · 링고 클릭: 워드 레인 — 2026-12-28 정식 탑재 · 목록 맨 위 NEW 카드 (주은 님 기획 v2) */}
        <section className="mx-auto max-w-6xl px-4 pt-4" data-testid="games-lingo-section">
          <div className="grid gap-4 sm:grid-cols-2">
            <Link
              to="/games/lingo-match"
              data-testid="games-lingo-match-entry"
              aria-label={t("p24.lingo.matchEntryAria")}
              className="group flex flex-col gap-4 rounded-2xl border-2 border-amber-200 bg-gradient-to-r from-amber-50 via-orange-50 to-white p-5 transition hover:border-amber-400 hover:shadow-lg"
            >
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-2xl">
                  🧩
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-black text-slate-800">{t("p24.lingo.matchEntryTitle")}</span>
                    <span className="rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                      NEW
                    </span>
                  </div>
                  <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">{t("p24.lingo.matchEntryDesc")}</p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-bold text-white transition group-hover:from-amber-600 group-hover:to-orange-600">
                {t("p24.lingo.matchEntryCta")} <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
            <Link
              to="/games/word-rain"
              data-testid="games-word-rain-entry"
              aria-label={t("p24.lingo.rainEntryAria")}
              className="group flex flex-col gap-4 rounded-2xl border-2 border-sky-200 bg-gradient-to-r from-sky-50 via-cyan-50 to-white p-5 transition hover:border-sky-400 hover:shadow-lg"
            >
              <div className="flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-500 text-2xl">
                  🌧️
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-black text-slate-800">{t("p24.lingo.rainEntryTitle")}</span>
                    <span className="rounded-full bg-gradient-to-r from-sky-500 to-blue-500 px-2.5 py-0.5 text-[11px] font-black text-white">
                      NEW
                    </span>
                  </div>
                  <p className="mt-1 break-keep text-sm leading-relaxed text-slate-600">{t("p24.lingo.rainEntryDesc")}</p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-xl bg-gradient-to-r from-sky-500 to-blue-500 px-5 py-2.5 text-sm font-bold text-white transition group-hover:from-sky-600 group-hover:to-blue-600">
                {t("p24.lingo.rainEntryCta")} <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          </div>
        </section>

        {/* ⚔️ 실시간 대결·중계 — 방 만들기·16:9 멀티 핸드폰 중계화면 (#37941) */}
        <section className="mx-auto max-w-6xl px-4 pt-4">
          <Link
            to="/battle"
            data-testid="games-battle-entry"
            aria-label={t("battle.hub.aria")}
            className="group flex flex-col gap-4 rounded-2xl border-2 border-amber-300/60 bg-[linear-gradient(110deg,#070c1d,#1b2a52)] p-5 text-white shadow-[0_18px_40px_-26px_rgba(7,12,29,0.9)] transition hover:border-amber-200 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between md:p-6"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-amber-200/50 bg-amber-300/15 text-2xl">
                ⚔️
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-white">{t("battle.hub.title")}</span>
                  <span className="rounded-full bg-gradient-to-r from-amber-300 to-amber-500 px-2.5 py-0.5 text-[11px] font-black text-[#231803]">
                    NEW
                  </span>
                </div>
                <p className="mt-1 break-keep text-sm leading-relaxed text-amber-50/80">{t("battle.hub.desc")}</p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-5 py-2.5 text-sm font-black text-[#231803] transition group-hover:from-amber-200 group-hover:to-amber-400">
              {t("battle.hub.cta")} <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </section>

        {/* 필터 */}
        <section className="sticky top-16 z-30 border-y border-slate-100 bg-white/95 backdrop-blur">
          <div className="mx-auto max-w-6xl space-y-3 px-4 py-4">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-6">
              <span className="text-xs font-bold text-slate-500 md:w-16">{t("p2.catalog.levelFilter")}</span>
              <FilterChips items={LEVEL_FILTERS} active={levelFilter} onChange={setLevelFilter} label={t("p2.catalog.levelFilterAria")} formatLabel={translateFilterLabel} />
            </div>
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-6">
              <span className="text-xs font-bold text-slate-500 md:w-16">{t("p2.catalog.areaFilter")}</span>
              <FilterChips items={AREA_FILTERS} active={areaFilter} onChange={setAreaFilter} label={t("p2.catalog.areaFilterAria")} formatLabel={translateFilterLabel} />
            </div>
          </div>
        </section>

        {/* 지금 바로 학습할 수 있는 게임 */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:py-24">
          <h2 className="break-keep text-xl font-bold text-slate-800 md:text-2xl">{t("p2.catalog.availableSection")}</h2>
          {isGuest && (
            <p className="mt-2 text-sm text-slate-500" data-testid="games-guest-notice">
              {t("p2.catalog.guestNotice")}
            </p>
          )}
          <div aria-live="polite">
            {filteredAvailable.length > 0 ? (
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAvailable.map((g) => (
                  <GameCard key={g.code} game={g} isGuest={isGuest} />
                ))}
              </div>
            ) : (
              <div className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                <p className="text-sm text-slate-500">{t("p2.catalog.noMatch")}</p>
                <p className="mt-1 text-xs text-slate-400">{t("p2.catalog.noMatchSub")}</p>
                <Button
                  variant="outline"
                  onClick={resetFilters}
                  className="mt-4 rounded-xl border-slate-200 text-slate-600 hover:bg-slate-50"
                >
                  {t("p2.catalog.resetFilters")}
                </Button>
              </div>
            )}
          </div>
        </section>

        {/* 후기 미리보기 */}
        <GameReviewPreview />

        {/* 곧 추가될 게임 */}
        <section className="bg-slate-50 py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="break-keep text-xl font-bold text-slate-800 md:text-2xl">{t("p2.catalog.comingSection")}</h2>
            <p className="mt-2 text-sm text-slate-500">{t("p2.catalog.comingDesc")}</p>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {COMING_GAMES.map((g) => (
                <ComingCard key={g.code} game={g} />
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}