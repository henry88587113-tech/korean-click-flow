import { Link } from "react-router-dom";
import { Play, ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { base44 } from "@/api/base44Client";
import { lastPlayEmoji, lastPlayLabel, lastPlayRoute, readLastPlay } from "@/lib/lastPlay";

// 게임 이름은 공식 게임 명칭 키(p2.intro.*.heroTitle), 설명·버튼은 homeLanding.* 키를 사용한다.
// 게임 key·routing은 절대 변경하지 않는다.
const GAMES = [
  { code: "typing", nameKey: "p2.intro.typing.heroTitle", descKey: "homeLanding.gameTypingDesc", to: "/games/typing/beginner" },
  { code: "sentence_order", nameKey: "p2.intro.sentenceOrder.heroTitle", descKey: "homeLanding.gameSentenceOrderDesc", to: "/games/sentence-order/beginner" },
  { code: "listening", nameKey: "p2.intro.listening.heroTitle", descKey: "homeLanding.gameListeningDesc", to: "/games/listening/beginner" },
  { code: "image_word_typing", nameKey: "p2.intro.imageWord.heroTitle", descKey: "homeLanding.gameImageWordDesc", to: "/games/image-word-typing/beginner" },
  { code: "fill_blank", nameKey: "p2.intro.fillBlank.heroTitle", descKey: "homeLanding.gameFillBlankDesc", to: "/games/fill-blank/beginner" },
  { code: "tikitaka", nameKey: "p2.intro.tikitaka.heroTitle", descKey: "homeLanding.gameTikitakaDesc", to: "/games/tikitaka/beginner" },
];

export default function InstantPlaySection() {
  const { t } = useI18n();
  // 🃏 목록 위에도 [▶ 바로 한 판] 하나 — 마지막으로 친 게임·난이도로 즉시 시작
  const last = readLastPlay();
  const quickTo = lastPlayRoute(last);
  const quickLabel = lastPlayLabel(last, t);

  const handleCardClick = (gameCode) => {
    base44.analytics.track({ eventName: "game_card_click", properties: { game: gameCode, source: "instant_play" } });
    base44.analytics.track({ eventName: "guest_game_start", properties: { game: gameCode } });
  };

  return (
    <section id="instant-play" className="scroll-mt-20 bg-white py-14 md:py-20">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-8 flex flex-col items-center">
          <Link
            to={quickTo}
            data-testid="instant-quick-play"
            onClick={() => handleCardClick(last.gameId)}
            className="inline-flex min-h-[60px] w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 px-7 py-3 text-xl font-black text-slate-900 ring-2 ring-amber-200/80 shadow-[0_0_36px_-4px_rgba(253,224,71,0.95)] transition hover:scale-[1.02] active:scale-[0.99]"
          >
            <span aria-hidden="true">{lastPlayEmoji(last)}</span>
            {t("p20.gostop.quickPlay")}
            <Play className="h-5 w-5 fill-current" />
          </Link>
          <p data-testid="instant-quick-play-label" className="mt-2 text-sm font-bold text-slate-500">
            {t("p20.gostop.lastPlay", { label: quickLabel })}
          </p>
        </div>
        <div className="text-center">
          <h2 className="break-keep text-2xl font-extrabold text-slate-800 md:text-4xl">
            {t("homeLanding.instantTitle")}
          </h2>
          <p className="mt-3 break-keep text-base text-slate-500">{t("homeLanding.instantSub")}</p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GAMES.map((g) => (
            <Link
              key={g.code}
              to={g.to}
              onClick={() => handleCardClick(g.code)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg"
            >
              {/* 게임 화면 썸네일 */}
              <GameThumbnail code={g.code} />

              <div className="flex flex-1 flex-col p-4">
                <h3 className="text-lg font-extrabold text-slate-900">{t(g.nameKey)}</h3>
                <p className="mt-1.5 break-keep text-sm leading-relaxed text-slate-600">
                  {t(g.descKey)}
                </p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-4 py-2 text-sm font-extrabold text-blue-700 transition group-hover:bg-blue-600 group-hover:text-white">
                    <Play className="h-4 w-4 fill-current" />
                    {t("homeLanding.playNow")}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link
            to="/games"
            onClick={() => base44.analytics.track({ eventName: "game_card_click", properties: { game: "all_games", source: "view_all" } })}
          >
            <button className="inline-flex items-center gap-2 rounded-xl border-2 border-blue-200 px-6 py-3 text-base font-bold text-blue-700 transition hover:bg-blue-50">
              {t("p2.home.gamesViewAll")}
              <ArrowRight className="h-5 w-5" />
            </button>
          </Link>
        </div>
      </div>
    </section>
  );
}

function GameThumbnail({ code }) {
  const thumbs = {
    typing: <TypingThumb />,
    sentence_order: <SentenceOrderThumb />,
    listening: <ListeningThumb />,
    image_word_typing: <ImageWordThumb />,
    fill_blank: <FillBlankThumb />,
    tikitaka: <TikitakaThumb />,
  };
  return (
    <div className={`relative h-32 overflow-hidden bg-gradient-to-br ${THUMB_BG[code] || THUMB_BG.typing}`}>
      {thumbs[code] || <TypingThumb />}
    </div>
  );
}

// 게임별 soft pastel thumbnail 배경 (route·analytics 영향 없음).
const THUMB_BG = {
  typing: "from-blue-50 to-blue-100",
  sentence_order: "from-indigo-50 to-indigo-100",
  listening: "from-sky-50 to-sky-100",
  image_word_typing: "from-amber-50 to-orange-100",
  fill_blank: "from-emerald-50 to-emerald-100",
  tikitaka: "from-purple-50 to-purple-100",
};

function TypingThumb() {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
      <div className="w-full max-w-[200px] rounded-lg border-2 border-blue-400 bg-white px-3 py-2 text-center">
        <span className="text-lg font-bold text-slate-800">안녕하세요</span>
        <span className="inline-block h-5 w-0.5 animate-pulse bg-blue-500 align-middle" />
      </div>
      <div className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-400">{t("homeLanding.thumbTypeHint")}</div>
    </div>
  );
}

function SentenceOrderThumb() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
      <div className="flex flex-wrap justify-center gap-1.5">
        {["나는", "도서관에", "갑니다"].map((w, i) => (
          <span
            key={w}
            className={`rounded-lg px-2.5 py-1.5 text-sm font-bold ${
              i === 0 ? "bg-blue-500 text-white" : i === 1 ? "bg-indigo-400 text-white" : "bg-emerald-400 text-white"
            }`}
          >
            {w}
          </span>
        ))}
      </div>
      <div className="flex gap-1 text-xs text-slate-300">⠿ ⠿ ⠿</div>
    </div>
  );
}

function ListeningThumb() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-4">
      <div className="flex items-center gap-3 rounded-full bg-blue-100 px-4 py-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500 text-white">🔊</span>
        <div className="flex items-end gap-0.5">
          {[8, 16, 24, 16, 20, 10, 18, 6].map((h, i) => (
            <span key={i} className="w-1 rounded-full bg-blue-400" style={{ height: h }} />
          ))}
        </div>
      </div>
      <div className="flex gap-1.5">
        {["O", "X"].map((m) => (
          <span key={m} className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-slate-200 bg-white text-sm font-bold text-slate-600">
            {m}
          </span>
        ))}
      </div>
    </div>
  );
}

function ImageWordThumb() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
      <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-gradient-to-br from-amber-200 to-orange-300 text-3xl">
        🍎
      </div>
      <div className="rounded-lg border-2 border-blue-400 bg-white px-3 py-1.5 text-sm font-bold text-slate-700">
        사과<span className="animate-pulse">|</span>
      </div>
    </div>
  );
}

function FillBlankThumb() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
      <div className="rounded-lg bg-white px-3 py-2 text-center text-sm font-bold text-slate-700 shadow-sm">
        나는 학교에 <span className="rounded bg-amber-200 px-1 text-amber-700">___</span> 갑니다
      </div>
      <div className="flex gap-1.5">
        {["매일", "내일", "어제"].map((o, i) => (
          <span
            key={o}
            className={`rounded-lg px-2 py-1 text-xs font-bold ${
              i === 0 ? "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-400" : "bg-slate-100 text-slate-500"
            }`}
          >
            {o}
          </span>
        ))}
      </div>
    </div>
  );
}

function TikitakaThumb() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-4">
      <div className="self-start rounded-2xl rounded-bl-sm bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600">
        이름이 뭐예요?
      </div>
      <div className="self-end rounded-2xl rounded-br-sm bg-blue-500 px-3 py-1.5 text-xs font-bold text-white">
        저는 민수예요.
      </div>
      <div className="flex gap-1.5">
        {["저는 ~예요", "네, 맞아요", "아니요"].map((o, i) => (
          <span
            key={o}
            className={`rounded-lg px-2 py-1 text-[10px] font-bold ${
              i === 0 ? "bg-blue-100 text-blue-700 ring-1 ring-blue-400" : "bg-slate-100 text-slate-500"
            }`}
          >
            {o}
          </span>
        ))}
      </div>
    </div>
  );
}