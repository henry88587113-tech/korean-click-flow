import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import { useGameResultSave } from "@/hooks/useGameResultSave";
import { recordUnifiedSession } from "@/lib/unifiedHistory";
import { recordGameComplete } from "@/lib/rewards";

/**
 * 🧩 링고 매치 (#/games/lingo-match) · 🌧️ 링고 클릭: 워드 레인 (#/games/word-rain) — 말문클릭 정식판
 *
 * 2026-12-28 정식 탑재 (주은 님 기획 v2 샘플 → 정식):
 *  · public/games/lingo-match.html · public/games/word-rain.html (같은 출처 iframe)
 *  · 원어민 Edge-TTS MP3 138개(public/audio/lingo/*.mp3 · ₩0) 재생 · 실패 시 speechSynthesis 폴백
 *  · Web Audio 자체 합성 BGM(₩0 · 자동 덕킹: 평소 0.12 · 발음 중 0.03 · 🎤 마이크 0 · 🎵 토글)
 *  · 게임 완료 → 부모(이 화면)로 postMessage(LINGO_GAME_COMPLETE) →
 *      · 🏆 학습 보상 자동 적립(recordGameComplete: useGameResultSave 안에서 적립)
 *      · 📊 통합 학습 이력(student_history) · 2027 자동 학습 기록(learning_logs) 합산
 *      · 비로그인도 100% 무료 플레이(기기 rewards 적립 · 통합 이력은 키 연결 시 대기열에서 합산)
 *  · 모바일 키보드: 부모 visualViewport 높이를 iframe 에 그대로 넘겨 → 게임 내부 컴팩트(낙하 공간 확보)
 */
const GAME_CFG = {
  "lingo-match": {
    file: "games/lingo-match.html",
    gameType: "lingo_match",
    emoji: "🧩",
    titleKey: "p24.lingo.matchTitle",
    subKey: "p24.lingo.matchSub",
    other: "word-rain",
  },
  "word-rain": {
    file: "games/word-rain.html",
    gameType: "word_rain",
    emoji: "🌧️",
    titleKey: "p24.lingo.rainTitle",
    subKey: "p24.lingo.rainSub",
    other: "lingo-match",
  },
};

const CSS = `
.lg-root{position:fixed; left:0; right:0; top:var(--lg-vtop, 0px); height:var(--lg-vh, 100dvh); z-index:70; display:flex; flex-direction:column;
  background:#0b1230; color:#eaf6ff; overflow:hidden; font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",system-ui,sans-serif}
.lg-topbar{display:flex; align-items:center; gap:6px; padding:5px 8px; min-height:44px; flex:none;
  background:linear-gradient(180deg,#101a3f,#0c1433); border-bottom:1px solid rgba(95,245,255,.28)}
.lg-btn{width:38px; height:36px; border-radius:12px; background:rgba(255,255,255,.08); border:1.5px solid rgba(95,245,255,.35); color:#eaf6ff;
  font-size:18px; font-weight:800; display:flex; align-items:center; justify-content:center; text-decoration:none; cursor:pointer; padding:0; flex:none}
.lg-btn:active{transform:translateY(1px)}
.lg-title{flex:1; min-width:0; font-weight:900; font-size:15px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; padding:0 4px}
.lg-title small{font-weight:700; font-size:11px; color:#9fb4e8; margin-left:4px}
.lg-reward{flex:none; font-size:11.5px; font-weight:900; color:#3d2500; background:linear-gradient(180deg,#ffe07a,#ff9f1c);
  border-radius:999px; padding:4px 9px; white-space:nowrap; animation:lgPop .35s ease}
@keyframes lgPop{from{transform:scale(.7); opacity:0} to{transform:scale(1); opacity:1}}
.lg-frame{flex:1; width:100%; border:0; display:block; background:#0b1230; min-height:0}
.lg-toast{position:fixed; left:50%; bottom:16px; transform:translateX(-50%); z-index:75; background:rgba(10,16,44,.94); color:#eaf6ff;
  border:1.5px solid rgba(95,245,255,.5); border-radius:999px; padding:8px 16px; font-size:13px; font-weight:800; white-space:nowrap;
  box-shadow:0 8px 22px rgba(0,0,0,.35); pointer-events:none}
`;

function buildGameData(cfg, payload) {
  const isMatch = payload.game === "lingo-match";
  const total = Number(payload.total) || 0;
  const correct = isMatch ? Number(payload.matched) || 0 : Number(payload.correct) || 0;
  const wrong = isMatch ? Number(payload.wrong) || 0 : Number(payload.misses) || 0;
  const accuracy = Number(payload.accuracy) || (total > 0 ? Math.round((correct / total) * 100) : 0);
  const durationSec = Math.max(1, Math.round(Number(payload.durationSec) || 60));
  const words = Array.isArray(payload.words) ? payload.words : [];
  const endedAt = new Date().toISOString();
  const startedAt = new Date(Date.now() - durationSec * 1000).toISOString();
  const perSec = Math.max(1, Math.round(durationSec / Math.max(1, words.length)));
  let answerRecords = words.slice(0, 60).map((it, i) => ({
    questionIndex: i + 1,
    questionType: "word",
    prompt: String(it.w || it.ko || ""),
    correctAnswer: String(it.w || ""),
    userAnswer: String(it.w || ""),
    isCorrect: it.ok !== false,
    timeSpentSeconds: perSec,
    answeredAt: endedAt,
  }));
  if (!answerRecords.length) {
    answerRecords = [{
      questionIndex: 1,
      questionType: "word",
      prompt: cfg.gameType,
      correctAnswer: cfg.gameType,
      userAnswer: cfg.gameType,
      isCorrect: correct > 0,
      timeSpentSeconds: durationSec,
      answeredAt: endedAt,
    }];
  }
  return {
    gameType: cfg.gameType,
    difficulty: isMatch ? `grid_${payload.gridKey || "6x4"}_l${payload.level || 1}` : String(payload.difficulty || "normal"),
    totalQuestions: total || answerRecords.length,
    score: Number(payload.score) || 0,
    correctCount: correct,
    wrongCount: wrong,
    accuracy,
    durationSec,
    startedAt,
    endedAt,
    clientSessionId: `lingo-${cfg.gameType}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    clientLearningSessionId: `lingo-learning-${Date.now()}`,
    answerRecords,
  };
}

export default function LingoGamePage({ game = "lingo-match" }) {
  const cfg = GAME_CFG[game] || GAME_CFG["lingo-match"];
  const { t, lang } = useI18n();
  const rootRef = useRef(null);
  const iframeRef = useRef(null);
  const { saveResult, isAuthenticated } = useGameResultSave();
  const [reward, setReward] = useState(null);
  const rewardTimer = useRef(0);

  const src = useMemo(() => {
    // 2027-01-02 v2.2.1 — 게임 iframe 이 앱 언어를 알게 한다: ?lang={lang}
    //  (게임 HTML 이 UI 버튼·안내·토스트를 한국어/영어로 현지화하고, 기본 단어 언어도 앱 언어에 맞춘다)
    const appLang = String(lang || "ko");
    try {
      const u = new URL(cfg.file, document.baseURI);
      u.searchParams.set("lang", appLang);
      return u.href;
    } catch (e) {
      return `${cfg.file}?lang=${encodeURIComponent(appLang)}`;
    }
  }, [cfg.file, lang]);

  // 모바일 키보드: 부모 visualViewport 높이를 그대로 넘긴다 (게임 내부 compact 레이아웃 → 낙하 공간 확보)
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const apply = () => {
      try {
        const vv = window.visualViewport;
        const h = vv && typeof vv.height === "number" ? vv.height : window.innerHeight;
        const top = vv && typeof vv.offsetTop === "number" ? vv.offsetTop : 0;
        if (h && h > 0) {
          root.style.setProperty("--lg-vh", `${Math.round(h)}px`);
          root.style.setProperty("--lg-vtop", `${Math.round(top)}px`);
        }
      } catch (e) { /* 무시 */ }
    };
    apply();
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", apply);
      window.visualViewport.addEventListener("scroll", apply);
    }
    return () => {
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener("resize", apply);
        window.visualViewport.removeEventListener("scroll", apply);
      }
    };
  }, []);

  const onComplete = useCallback((payload) => {
    try {
      const gd = buildGameData(cfg, payload);
      // 🏆 학습 보상(recordGameComplete) + 오답노트 + 📊 통합 학습 이력(student_history) + 2027 자동 학습 기록(learning_logs)
      //   useGameResultSave.doSave 안에서 회원·비회원 모두 처리한다 (비회원은 기기 적립 후 종료).
      saveResult(gd);
      if (!isAuthenticated) {
        // 비로그인: 통합 이력 키가 이미 연결돼 있으면 바로 합산 · 아직 없으면 대기열에 저장해 두고 연결 시 합산
        try {
          recordUnifiedSession({
            site: "malmun",
            game: cfg.gameType,
            minutes: Math.max(1, Math.round(gd.durationSec / 60)),
            score: gd.score,
            total: gd.totalQuestions,
            accuracy: gd.accuracy,
            email: "",
          }).catch(() => {});
        } catch (e) { /* 무시 */ }
      }
      setReward({ accuracy: gd.accuracy, score: gd.score, correct: gd.correctCount, total: gd.totalQuestions });
      if (rewardTimer.current) clearTimeout(rewardTimer.current);
      rewardTimer.current = window.setTimeout(() => setReward(null), 3600);
    } catch (e) {
      /* 보상·저장 실패는 게임 흐름을 막지 않는다 */
    }
  }, [cfg, saveResult, isAuthenticated]);

  useEffect(() => {
    const onMsg = (e) => {
      const frame = iframeRef.current;
      if (!frame || e.source !== frame.contentWindow) return;
      const d = e.data;
      if (!d || typeof d !== "object" || d.type !== "LINGO_GAME_COMPLETE") return;
      onComplete(d);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [onComplete]);

  useEffect(() => () => { if (rewardTimer.current) clearTimeout(rewardTimer.current); }, []);

  return (
    <div className="lg-root" ref={rootRef} data-testid="lingo-root" data-game={game} lang={lang} dir="ltr">
      <style>{CSS}</style>
      <header className="lg-topbar">
        <Link to="/games" className="lg-btn" aria-label={t("p24.lingo.homeAria")} data-testid="lingo-home-link">🏠</Link>
        <div className="lg-title">
          {cfg.emoji} {t(cfg.titleKey)} <small>{t(cfg.subKey)}</small>
        </div>
        {reward && (
          <span className="lg-reward" data-testid="lingo-reward">
            🏆 {t("p24.lingo.rewardToast", { n: reward.accuracy })}
          </span>
        )}
        <Link
          to={`/games/${cfg.other}`}
          className="lg-btn"
          aria-label={t("p24.lingo.switchAria")}
          title={t("p24.lingo.switchAria")}
          data-testid="lingo-switch-link"
          replace
        >
          🔁
        </Link>
        <Link to="/rewards" className="lg-btn" aria-label={t("p24.lingo.rewardsAria")} title={t("p24.lingo.rewardsAria")} data-testid="lingo-rewards-link">
          🏆
        </Link>
      </header>
      <iframe
        ref={iframeRef}
        className="lg-frame"
        src={src}
        title={t(cfg.titleKey)}
        data-testid="lingo-frame"
        allow="autoplay; microphone; fullscreen"
      />
      {reward && (
        <div className="lg-toast" data-testid="lingo-reward-toast">
          🏆 {t("p24.lingo.rewardToast", { n: reward.accuracy })}
        </div>
      )}
    </div>
  );
}
