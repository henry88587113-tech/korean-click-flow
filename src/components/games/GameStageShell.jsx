import React from "react";
import { ArrowLeft, Clock, Flame, Heart, Star, Target, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import QuestionQuickReport from "@/components/games/QuestionQuickReport";
import GameTutorialOverlay from "@/components/tutorial/GameTutorialOverlay";
import { TutorialContext } from "@/components/tutorial/TutorialContext";
import ScorePop from "@/components/games/ScorePop";
import { createScorePopState, stepScorePop } from "@/lib/scorePop";
import { useI18n } from "@/i18n/I18nContext";
import {
  DEFAULT_GAME_UI_THEME,
  getGameUiThemeMeta,
  normalizeGameUiTheme,
  readCachedGameUiTheme,
} from "@/lib/gameUiTheme";

/**
 * GameStageShell — 말문클릭 학습게임 공통 게임창(스테이지).
 *
 * 시안 A/B/C 의 색·글자 크기·간격은 index.css 의 `[data-game-theme]` 변수가 담당하고,
 * 이 컴포넌트는 모든 게임이 똑같이 쓰는 **상단 브랜드 바 + 진행률 + 점수/콤보 HUD**
 * 를 그린다. 게임 규칙·채점 로직은 건드리지 않는다.
 *
 * variant:
 *  - "full"  : 브랜드 + HUD + 진행 바를 그리고, 게임이 자체로 그리던
 *              중복 헤더(`.game-compact-header` / `.game-mobile-meta`)와
 *              작은 진행 바(`.game-progress` / `.game-mobile-secondary`)를 CSS 로 숨긴다.
 *  - "frame" : 브랜드 바만 얹는다. 게임 고유 헤더(타이머·종료 버튼 등)를 그대로 쓴다.
 */
function formatClock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

export default function GameStageShell({
  gameCode = "",
  gameName = "",
  levelLabel = "",
  unitLabel = "",
  current = null,
  total = null,
  score = null,
  combo = 0,
  correctCount = null,
  wrongCount = null,
  elapsedSeconds = null,
  timerSeconds = null,
  timerLabel = "",
  hearts = null,
  maxHearts = 3,
  backTo = "/games",
  onExit = null,
  exitLabel = "나가기",
  variant = "full",
  showBrand = true,
  className = "",
  children = null,
  footer = null,
  // 🎮 인터랙티브 튜토리얼 — useGameTutorial(gameKey) 반환값을 그대로 넘긴다.
  //    넘기면 상단 HUD 에 [?] 다시보기 버튼과 단계별 오버레이가 붙는다.
  tutorial = null,
}) {
  const { t } = useI18n();
  const [theme, setTheme] = useState(() => {
    if (typeof document !== "undefined") {
      const attr = document.documentElement.getAttribute("data-game-theme");
      if (attr) return normalizeGameUiTheme(attr);
    }
    return readCachedGameUiTheme() || DEFAULT_GAME_UI_THEME;
  });

  // 테마는 <html data-game-theme> 를 단일 소스로 삼는다(관리자 저장 시 즉시 반영).
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const el = document.documentElement;
    setTheme(normalizeGameUiTheme(el.getAttribute("data-game-theme")));
    if (typeof MutationObserver === "undefined") return undefined;
    const observer = new MutationObserver(() => {
      setTheme(normalizeGameUiTheme(el.getAttribute("data-game-theme")));
    });
    observer.observe(el, { attributes: true, attributeFilter: ["data-game-theme"] });
    return () => observer.disconnect();
  }, []);

  const meta = getGameUiThemeMeta(theme);
  // 🃏 2026-12-26 고스톱 손맛 — 점수·정답 수가 올라가는 순간만 [ +10 · 연속 콤보 ] 팝업 + 탁 붙는 애니메이션
  const popStateRef = useRef(createScorePopState());
  const popTimerRef = useRef(null);
  const [scorePop, setScorePop] = useState(null);
  useEffect(() => {
    const { state, pop } = stepScorePop(popStateRef.current, { score, correctCount, wrongCount });
    popStateRef.current = state;
    if (!pop) return undefined;
    setScorePop({ ...pop, id: `${Date.now()}-${Math.random()}` });
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
    popTimerRef.current = setTimeout(() => setScorePop(null), 720);
    return undefined;
  }, [score, correctCount, wrongCount]);
  useEffect(() => () => {
    if (popTimerRef.current) clearTimeout(popTimerRef.current);
  }, []);
  const hasProgress = Number.isFinite(Number(current)) && Number(total) > 0;
  const safeTotal = Math.max(1, Number(total) || 0);
  const safeCurrent = Math.min(Math.max(0, Number(current) || 0), safeTotal);
  const progressPercent = hasProgress ? Math.round((safeCurrent / safeTotal) * 100) : 0;
  const timeText =
    elapsedSeconds != null ? formatClock(elapsedSeconds) : timerSeconds != null ? formatClock(timerSeconds) : "";

  const showExit = variant === "full" || typeof onExit === "function";
  const exitButton = showExit && (onExit ? (
    <button type="button" onClick={onExit} className="gs-exit" aria-label={exitLabel}>
      <X className="h-4 w-4" aria-hidden="true" />
      <span className="gs-exit__label">{exitLabel}</span>
    </button>
  ) : (
    <Link to={backTo} className="gs-exit" aria-label={exitLabel}>
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      <span className="gs-exit__label">{exitLabel}</span>
    </Link>
  ));

  return (
    <div
      className={`game-stage game-stage--${theme} game-stage--${variant} ${className}`.trim()}
      data-game-theme={theme}
      data-game-code={gameCode || undefined}
      data-hide-legacy={variant === "full" ? "true" : undefined}
    >
      {showBrand && (
        <header className="gs-bar">
          <div className="gs-bar__lead">
            <span className="gs-brand" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" width="20" height="20">
                <path
                  d="M4 5.6h16a1.6 1.6 0 0 1 1.6 1.6v8.4a1.6 1.6 0 0 1-1.6 1.6h-7.2L8 21v-3.8H4A1.6 1.6 0 0 1 2.4 15.6V7.2A1.6 1.6 0 0 1 4 5.6Z"
                  fill="currentColor"
                />
                <path d="M7 10h10M7 13.4h6.5" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
              </svg>
            </span>
            <div className="gs-bar__title">
              <p className="gs-bar__brand">말문클릭</p>
              <p className="gs-bar__game">
                {gameName || "학습 게임"}
                {levelLabel ? <span className="gs-bar__chip">{levelLabel}</span> : null}
                {unitLabel ? <span className="gs-bar__chip gs-bar__chip--soft">{unitLabel}</span> : null}
              </p>
            </div>
            {/* 🎓 2027 자동 학습 — "말문클릭으로 배우기" (개별 게임 결과도 오늘의 코스 기록에 자동 합산) */}
            <Link
              to="/auto-course"
              data-testid="learn-with-malmun-link"
              className="ml-1 inline-flex max-w-[46vw] shrink-0 items-center gap-1 truncate rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-900 ring-1 ring-amber-300 transition hover:bg-amber-200 sm:max-w-none"
            >
              {t("p15.autoStudy.learnWithMalmun")}
            </Link>
          </div>

          <div className="gs-bar__hud">
            {hasProgress && (
              <span className="gs-pill gs-pill--progress">
                <Target className="h-4 w-4" aria-hidden="true" />
                {safeCurrent}
                <span className="gs-pill__dim">/ {safeTotal}</span>
              </span>
            )}
            {combo > 1 && (
              <span className="gs-pill gs-pill--combo">
                <Flame className="h-4 w-4" aria-hidden="true" />
                {combo}
                <span className="gs-pill__dim">연속</span>
              </span>
            )}
            {score != null && (
              <span className="gs-pill gs-pill--score">
                <Star className="h-4 w-4" aria-hidden="true" />
                {Number(score).toLocaleString()}
              </span>
            )}
            {(correctCount != null || wrongCount != null) && variant === "full" && (
              <span className="gs-pill gs-pill--counts">
                <span className="gs-pill__ok">{Number(correctCount) || 0}</span>
                <span className="gs-pill__dim">/</span>
                <span className="gs-pill__bad">{Number(wrongCount) || 0}</span>
              </span>
            )}
            {timeText && (
              <span className="gs-pill gs-pill--time" aria-live="off">
                <Clock className="h-4 w-4" aria-hidden="true" />
                {timeText}
                {timerLabel ? <span className="gs-pill__dim">{timerLabel}</span> : null}
              </span>
            )}
            {Array.isArray(hearts) && (
              <span className="gs-pill gs-pill--hearts" aria-label={`하트 ${hearts.length}개`}>
                {Array.from({ length: Math.max(Number(maxHearts) || 3, hearts.length) }).map((_, i) => (
                  <Heart
                    key={`heart-${i}`}
                    className={`gs-heart ${i < hearts.length ? "gs-heart--on" : "gs-heart--off"}`}
                    aria-hidden="true"
                  />
                ))}
              </span>
            )}
            {tutorial?.hasTutorial ? (
              <button
                type="button"
                data-testid="tutorial-help-btn"
                onClick={tutorial.openTutorial}
                aria-label={tutorial.helpLabel}
                title={tutorial.helpLabel}
                className="gs-help"
              >
                ?
              </button>
            ) : null}
            {showExit && exitButton}
            {variant === "full" && <QuestionQuickReport gameCode={gameCode} gameName={gameName} />}
          </div>
        </header>
      )}

      {hasProgress && variant === "full" && (
        <div className="gs-progress" role="progressbar" aria-valuemin={0} aria-valuemax={safeTotal} aria-valuenow={safeCurrent}>
          <div className="gs-progress__track">
            <div className="gs-progress__fill" style={{ width: `${progressPercent}%` }} />
          </div>
          <p className="gs-progress__text">
            문제 {safeCurrent} / {safeTotal}
          </p>
        </div>
      )}

        <div className={`gs-body ${scorePop ? "gs-hit" : ""}`} data-theme-label={meta.shortName}>
          <TutorialContext.Provider value={tutorial}>{children}</TutorialContext.Provider>
        </div>

        {/* 🃏 정답 순간 탁 붙는 점수 팝업 (+10 · 연속 콤보) */}
        {scorePop ? (
          <ScorePop key={scorePop.id} show points={scorePop.points} combo={scorePop.combo} />
        ) : null}

      {footer ? <footer className="gs-footer">{footer}</footer> : null}

      {/* 🎮 단계별 인터랙티브 튜토리얼 오버레이 */}
      {tutorial?.hasTutorial ? (
        <GameTutorialOverlay
          gameKey={tutorial.gameKey}
          open={tutorial.open}
          onClose={tutorial.closeTutorial}
        />
      ) : null}
    </div>
  );
}
