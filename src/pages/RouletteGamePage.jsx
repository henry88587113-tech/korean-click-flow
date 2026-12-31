import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 🎰 일상 짝꿍 동사 룰렛 100쌍 (#/games/collocation-roulette)
 * 🗣️ 4단계 자동 입트임 드릴 (#/games/pattern-drill)
 * 🔄 한국어 동사 활용 룰렛 (#/games/verb-roulette)
 * 🎬 K-드라마 말투 변신 (#/games/kdrama-tone · public/games/kdrama-tone.html · 10상황 × 4말투 = 40문장 · 기본 한국어 설명)
 * 🎰 전국 팔도 사투리 룰렛 (#/games/satoori-roulette · public/games/satoori-roulette.html · 6지역 × 6상황 = 36표현 · 감속 틱 룰렛 · 🎤 따라 말하고 발음 체크 · 지역 퀴즈 · 밥 한 끼 6컷)
 *
 * 2026-12-31 정식 탑재 (성헌님 확정 지시):
 *  · public/games/*.html 단일 완결 HTML(외부 요청 0 · ₩0 · 원어민 MP3 내장)을 같은 출처 iframe 으로 전체 화면 재생
 *  · collocation-roulette.html → localStorage collocation100.kcf.v1 · 기본 언어 ko
 *  · pattern-drill.html → 기본 한국어 · 🎤 말하기 체크(무료 브라우저 음성 인식 · 발음 다시 공부 patternDrill.pronWeak.v1)
 *  · verb-roulette.html → ?lang=ko 로 시작 (한국어 동사 활용 룰렛 v2 · 60칸)
 */
const GAME_CFG = {
  "collocation-roulette": {
    file: "games/collocation-roulette.html",
    query: "",
    emoji: "🎰",
    ko: "일상 짝꿍 동사 룰렛 100쌍",
    en: "Everyday Collocation Roulette · 100 pairs",
    subKo: "명사 + 동사 짝꿍 100쌍",
    subEn: "100 everyday noun + verb pairs",
    colors: "#4f46e5",
  },
  "pattern-drill": {
    file: "games/pattern-drill.html",
    query: "",
    emoji: "🗣️",
    ko: "4단계 자동 입트임 드릴",
    en: "4-Step Automatic Speaking Drill",
    subKo: "480문장 · 🎤 말하기 체크",
    subEn: "480 sentences · mic check",
    colors: "#db2777",
  },
  "verb-roulette": {
    file: "games/verb-roulette.html",
    query: "?lang=ko",
    emoji: "🔄",
    ko: "한국어 동사 활용 룰렛",
    en: "Korean Verb Conjugation Roulette",
    subKo: "10동사 × 6활용 · 60칸",
    subEn: "10 verbs × 6 forms · 60 cells",
    colors: "#0ea5e9",
  },
  "kdrama-tone": {
    file: "games/kdrama-tone.html",
    query: "",
    emoji: "🎬",
    ko: "K-드라마 말투 변신",
    en: "K-Drama Tone Switch",
    subKo: "40문장 · 말투 퀴즈 · 따라 말하기",
    subEn: "40 lines · tone quiz · speak along",
    colors: "#e11d48",
  },
  "satoori-roulette": {
    file: "games/satoori-roulette.html",
    query: "",
    emoji: "🎰",
    ko: "전국 팔도 사투리 룰렛",
    en: "Korean Dialect Roulette",
    subKo: "6지역 × 6상황 · 36표현",
    subEn: "6 regions × 6 situations · 36 lines",
    colors: "#f59e0b",
  },
};

const CSS = `
.rl-root{position:fixed; inset:0; z-index:70; display:flex; flex-direction:column; background:#f8fbff; overflow:hidden;
  font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif}
.rl-topbar{display:flex; align-items:center; gap:6px; padding:5px 8px; min-height:46px; flex:none;
  background:linear-gradient(180deg,#2563eb,#1d4ed8); color:#fff; box-shadow:0 2px 8px rgba(29,78,216,.35)}
.rl-btn{width:38px; height:36px; border-radius:12px; background:rgba(255,255,255,.16); border:1.5px solid rgba(255,255,255,.38); color:#fff;
  font-size:18px; font-weight:800; display:flex; align-items:center; justify-content:center; text-decoration:none; cursor:pointer; padding:0; flex:none}
.rl-btn:active{transform:translateY(1px)}
.rl-title{flex:1; min-width:0; font-weight:900; font-size:15px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; padding:0 4px}
.rl-title small{font-weight:700; font-size:11px; color:#cfe0ff; margin-left:4px}
@media (max-width:420px){ .rl-title small{display:none} }
.rl-frame{flex:1; width:100%; border:0; display:block; background:#f8fbff; min-height:0}
`;

export default function RouletteGamePage({ game = "collocation-roulette" }) {
  const cfg = GAME_CFG[game] || GAME_CFG["collocation-roulette"];
  const { lang } = useI18n();
  const isKo = String(lang || "ko").toLowerCase().startsWith("ko");
  const title = isKo ? cfg.ko : cfg.en;
  const sub = isKo ? cfg.subKo : cfg.subEn;

  const src = useMemo(() => {
    let base = cfg.file;
    try {
      base = new URL(cfg.file, document.baseURI).href;
    } catch (e) { /* 무시 */ }
    return base + (cfg.query || "");
  }, [cfg.file, cfg.query]);

  return (
    <div className="rl-root" data-testid="rl-root" data-game={game} lang={lang} dir="ltr">
      <style>{CSS}</style>
      <header className="rl-topbar">
        <Link to="/games" className="rl-btn" aria-label={isKo ? "게임 목록으로" : "Back to games"} data-testid="rl-home-link">🏠</Link>
        <div className="rl-title">
          {cfg.emoji} {title} <small>{sub}</small>
        </div>
        <Link to="/rewards" className="rl-btn" aria-label={isKo ? "학습 보상 보기" : "View learning rewards"} title={isKo ? "학습 보상 보기" : "View learning rewards"} data-testid="rl-rewards-link">🏆</Link>
      </header>
      <iframe
        className="rl-frame"
        src={src}
        title={title}
        data-testid="rl-frame"
        allow="autoplay; microphone; fullscreen"
      />
    </div>
  );
}
