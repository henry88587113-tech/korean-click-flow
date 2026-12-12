import React, { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Layers,
  Repeat,
  Check,
  Lock,
  Zap,
  AlertTriangle,
} from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/AuthContext";
import {
  GAME_START_CONFIG,
  GAME_START_LEVELS,
  RELAY_ADMIN_TEST_GAMES,
  RELAY_MIN_GAMES,
  RELAY_MAX_GAMES,
} from "@/lib/gameStartConfig";
import { getGameNameKey } from "@/lib/gameDisplayNames";
import RelayPracticeRunner from "@/components/relay/RelayPracticeRunner";
import WordRushDormantScreen from "@/components/games/WordRushDormantScreen";
import GuestTrialBadge from "@/components/games/GuestTrialBadge";
import GuestTrialLimitDialog from "@/components/auth/GuestTrialLimitDialog";
import ProfileRequiredDialog from "@/components/auth/ProfileRequiredDialog";
import MembershipBanner from "@/components/membership/MembershipBanner";
import { useGameAccessGate } from "@/hooks/useGameAccessGate";
import { usePendingSurvey } from "@/hooks/usePendingSurvey";
import SurveyPromptDialog from "@/components/survey/SurveyPromptDialog";
import { useI18n } from "@/i18n/I18nContext";

const LEVEL_LABELS = {
  beginner: "초급자",
  intermediate: "중급자",
  advanced: "고급자",
  intermediate_advanced: "중·고급",
};

/**
 * 통합 게임 진입 페이지.
 * 게임 카드 → 진행 방식(단판/릴레이) → 난이도 → {t("p2.game.startBtn")}.
 * 단판은 기존 단판 라우트를 그대로 재사용. 릴레이는 관리자 테스트만(기존 RelayPracticeRunner, 2~5게임).
 * 단어 폭주는 단판만(테마/90초).
 */
export default function GameStartPage() {
  const { gameCode } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const config = useMemo(() => (gameCode ? GAME_START_CONFIG[gameCode] : null), [gameCode]);

  // 접근 게이트: 비회원 5판 제한 · 프로필 완성 · 회원 등급 (서버 검증 연동)
  const gate = useGameAccessGate(gameCode);
  // 미참여 필수 설문 확인(게임 시작 전 팝업)
  const pendingSurvey = usePendingSurvey();
  const { t } = useI18n();
  const levelLabel = (code) =>
    code === "beginner" ? t("p2.game.lvBeginner")
    : code === "intermediate" ? t("p2.game.lvIntermediate")
    : code === "advanced" ? t("p2.game.lvAdvanced")
    : code === "intermediate_advanced" ? t("p2.game.lvIntAdv")
    : code;

  const [mode, setMode] = useState("single");
  const [difficulty, setDifficulty] = useState("beginner");

  // 현재 게임이 지원하지 않는 난이도가 선택된 경우(또는 단일 난이도 게임 진입 시),
  // 해당 게임이 지원하는 첫 난이도로 자동 보정한다.
  // 예: wrong_sentence는 ["intermediate"]만 지원 → 진입 시 difficulty를 intermediate로 동기화.
  // 다중 난이도 게임에서 현재 선택값이 유효하면 그대로 유지된다.
  useEffect(() => {
    const levels = config?.levels || [];
    if (levels.length > 0 && !levels.includes(difficulty)) {
      setDifficulty(levels[0]);
    }
  }, [config?.levels, difficulty]);
  const [relayGames, setRelayGames] = useState(() => {
    if (gameCode && config?.relaySupported) return [gameCode];
    // 릴레이 미지원 게임(예: word_rush)이면 기본 2개 관리자 테스트 게임 선택
    return RELAY_ADMIN_TEST_GAMES.slice(0, 2);
  });
  const [relayActive, setRelayActive] = useState(false);
  // wrong_sentence(중급 전용) 난이도 자동 동기화 — 단일 useEffect로 한 방향만 강제하여 무한 루프 제거.
  // verb_typing은 이제 beginner/intermediate/advanced 모두 지원(백엔드 난이도별 active batch 조회).
  const [relayConflictNotice, setRelayConflictNotice] = useState(null);

  const wrongSentenceInRelay = mode === "relay" && relayGames.includes("wrong_sentence");
  useEffect(() => {
    if (wrongSentenceInRelay && difficulty !== "intermediate") {
      setDifficulty("intermediate");
    }
  }, [wrongSentenceInRelay, difficulty]);

  // 문장 변신 legacy/fallback 진입 복구.
  // 게임 카탈로그의 direct route가 반영되기 전 빌드나 오래된 링크가
  // /games/start/sentence_transform(또는 hyphen variant)로 들어와도
  // generic config lookup에서 gameNotFound를 띄우지 않고 전용 intro로 보낸다.
  // 모든 Hook 호출 이후에 반환하여 React Hook 순서를 보존한다.
  if (gameCode === "sentence_transform" || gameCode === "sentence-transform") {
    return <Navigate to="/games/sentence-transform" replace />;
  }

  // 단어폭주 휴면(점검) — 직접 URL/기존 링크 접근 시 게임 실행 차단 (모든 Hook 호출 이후)
  if (gameCode === "word_rush") {
    return <WordRushDormantScreen />;
  }

  if (!config) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader />
        <div className="mx-auto max-w-2xl px-4 py-16 text-center">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t("p2.game.gameNotFound")}</h1>
          <Link to="/games" className="mt-6 inline-block">
            <Button variant="outline" className="rounded-xl">
              <ArrowLeft className="mr-2 h-4 w-4" />
              {t("p2.game.backToGames")}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const isWordRush = !!config.isWordRush;
  const relayAvailable = config.relaySupported;
  const gameNameKey = getGameNameKey(gameCode);

  // 릴레이 실행 — 기존 RelayPracticeRunner 사용. 지원 6개 게임만.
  if (relayActive && config.relaySupported) {
    return (
      <RelayPracticeRunner
        selectedGames={relayGames}
        difficulty={difficulty}
        onExit={() => {
          setRelayActive(false);
          navigate("/games");
        }}
      />
    );
  }

  const handleSingleStart = () => {
    // 접근 게이트 통과 시에만 단판 라우트로 이동
    gate.requestStart(() => {
      const route = config.singleRoutes?.[difficulty];
      if (!route) return;
      navigate(route);
    });
  };

  const handleRelayStart = () => {
    if (!config.relaySupported) return;
    if (relayGames.length < RELAY_MIN_GAMES || relayGames.length > RELAY_MAX_GAMES) return;
    // 릴레이는 로그인 회원만 — Backend createRelayPracticePlan 정책과 정합(requireAuth).
    gate.requestStart(() => setRelayActive(true), { requireAuth: true });
  };

  const toggleRelayGame = (code) => {
    if (relayGames.includes(code)) {
      if (relayGames.length <= RELAY_MIN_GAMES) return;
      setRelayGames(relayGames.filter((g) => g !== code));
      setRelayConflictNotice(null);
      return;
    }
    // verb_typing(초급 전용)과 wrong_sentence(중급 전용)은 동시 선택 불가 — 기존 선택은 유지하고 새로 누른 게임만 차단.
    const hasVerbTyping = relayGames.includes("verb_typing");
    const hasWrongSentence = relayGames.includes("wrong_sentence");
    if ((code === "verb_typing" && hasWrongSentence) || (code === "wrong_sentence" && hasVerbTyping)) {
      setRelayConflictNotice(t("p2.game.relayConflictNotice"));
      return;
    }
    if (relayGames.length >= RELAY_MAX_GAMES) return;
    setRelayGames([...relayGames, code]);
    setRelayConflictNotice(null);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-3xl px-4 py-8 md:py-12">
        <Link to="/games" className="inline-flex items-center text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="mr-1 h-4 w-4" />
          {t("p2.game.backToGames")}
        </Link>
        <h1 className="mt-4 text-2xl font-bold text-slate-800 md:text-3xl">{gameNameKey ? t(gameNameKey) : config.name}</h1>

        {/* 회원 유형 안내 배너 */}
        <div className="mt-4">
          <MembershipBanner
            membership={gate.membership}
            profileComplete={gate.profileCheck?.complete ?? true}
            guestCompleted={gate.isGuest ? gate.guestTrial?.completedPlayCount ?? null : null}
            guestRemaining={gate.isGuest ? gate.guestTrial?.remainingPlayCount ?? null : null}
          />
          {gate.isGuest && (
            <div className="mt-3">
              <GuestTrialBadge
                completedPlayCount={gate.guestTrial?.completedPlayCount ?? 0}
                remainingPlayCount={gate.guestTrial?.remainingPlayCount ?? 5}
              />
            </div>
          )}
        </div>

        {/* 1. 진행 방식 선택 */}
        <section className="mt-8">
          <StepHeader step={1} title={t("p2.game.stepMode")} />
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {/* 단판 */}
            <button
              type="button"
              onClick={() => setMode("single")}
              aria-pressed={mode === "single"}
              className={`flex flex-col rounded-2xl border-2 p-5 text-left transition ${
                mode === "single"
                  ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                  : "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md"
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${mode === "single" ? "bg-blue-600 text-white" : "bg-blue-100 text-blue-600"}`}>
                  <Layers className="h-5 w-5" />
                </span>
                <h3 className="text-base font-bold text-slate-800 md:text-lg">{t("p2.game.singleMode")}</h3>
              </div>
              <p className="mt-3 break-keep text-sm leading-relaxed text-slate-600">
                {isWordRush ? t("p2.game.wordRushSingleDesc") : t("p2.game.singleDesc")}
              </p>
              {mode === "single" && (
                <span className="mt-3 inline-flex w-fit items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm">
                  <Check className="h-3.5 w-3.5" /> {t("p2.game.selected")}
                </span>
              )}
            </button>

            {/* 릴레이 */}
            <RelayModeCard
              isWordRush={isWordRush}
              isAdmin={isAdmin}
              relayAvailable={relayAvailable}
              selected={mode === "relay"}
              onSelect={() => relayAvailable && setMode("relay")}
            />
          </div>
        </section>

        {/* 2. 단판 — 단어 폭주(테마/90초 안내) */}
        {mode === "single" && isWordRush && (
          <section className="mt-8">
            <StepHeader step={2} title={t("p2.game.gameInfo")} />
            <div className="mt-4 rounded-2xl border-2 border-blue-100 bg-white p-5">
              <dl className="grid grid-cols-3 gap-2 text-center">
                <InfoCell label={t("p2.game.themeLabel")} value={t("p2.game.wordRushTheme")} />
                <InfoCell label={t("game.difficulty")} value={t("p2.game.lvBeginner")} />
                <InfoCell label={t("p2.game.timeLimitLabel")} value={t("p2.game.wordRushTimeLimit")} />
              </dl>
              <p className="mt-3 break-keep text-xs text-slate-500">
                {t("p2.game.wordRushInfo")}
              </p>
            </div>
            <Button
              onClick={handleSingleStart}
              className="mt-5 w-full rounded-xl bg-blue-600 py-3 text-base font-bold hover:bg-blue-700"
            >
              <Zap className="mr-2 h-5 w-5" />
              {t("p2.game.startBtn")}
            </Button>
          </section>
        )}

        {/* 2. 단판 — 일반 게임 난이도 선택 */}
        {mode === "single" && !isWordRush && (
          <section className="mt-8">
            <StepHeader step={2} title={t("p2.game.stepDifficulty")} />
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[...config.levels, ...(config.upcomingLevels || [])].map((code) => {
                const lv = GAME_START_LEVELS.find((l) => l.code === code) || { label: LEVEL_LABELS[code] || code };
                const selected = difficulty === code;
                const ready = config.levels.includes(code);
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => ready && setDifficulty(code)}
                    aria-pressed={selected}
                    disabled={!ready}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                        : ready
                        ? "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md"
                        : "border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800 md:text-base">{levelLabel(lv.code)}</h3>
                      {selected && ready ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm">
                          <Check className="h-3 w-3" /> {t("p2.game.selected")}
                        </span>
                      ) : !ready ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-400">
                          <Lock className="h-3 w-3" /> {t("game.comingSoon")}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
            <Button
              onClick={handleSingleStart}
              className="mt-5 w-full rounded-xl bg-blue-600 py-3 text-base font-bold hover:bg-blue-700"
            >
              {t("p2.game.startBtn")}
            </Button>
          </section>
        )}

        {/* 릴레이 — 게임 다중 선택 + 난이도 + 시작 */}
        {mode === "relay" && relayAvailable && (
          <section className="mt-8">
            <StepHeader step={2} title={t("p2.game.stepRelayGames")} />
            <p className="mt-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700">
              {t("p2.game.relayGuide")}
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {RELAY_ADMIN_TEST_GAMES.map((code) => {
                const selected = relayGames.includes(code);
                const relayNameKey = getGameNameKey(code);
                const name = (relayNameKey && t(relayNameKey)) || GAME_START_CONFIG[code]?.name || code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => toggleRelayGame(code)}
                    aria-pressed={selected}
                    className={`flex items-center justify-between rounded-xl border-2 px-4 py-3 text-left transition ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                        : "border-slate-200 bg-white hover:border-blue-300"
                    }`}
                  >
                    <span className="text-sm font-bold text-slate-800">{name}</span>
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full ${selected ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-400"}`}>
                      {selected ? <Check className="h-4 w-4" /> : null}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {t("p2.game.relayCount", { count: relayGames.length, min: RELAY_MIN_GAMES, max: RELAY_MAX_GAMES })}
            </p>
            {relayConflictNotice && (
              <p className="mt-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 break-keep text-sm font-medium text-amber-700">
                {relayConflictNotice}
              </p>
            )}

            <StepHeader step={3} title={t("p2.game.stepDifficulty")} />
            {wrongSentenceInRelay && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-700">
                {t("p2.game.relayWrongNotice")}
              </p>
            )}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {GAME_START_LEVELS.map((lv) => {
                const selected = difficulty === lv.code;
                const disabledByWrongSentence = wrongSentenceInRelay && lv.code !== "intermediate";
                const levelDisabled = disabledByWrongSentence;
                return (
                  <button
                    key={lv.code}
                    type="button"
                    onClick={() => setDifficulty(lv.code)}
                    aria-pressed={selected}
                    disabled={levelDisabled}
                    className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                      selected
                        ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
                        : levelDisabled
                          ? "border-slate-100 bg-slate-50 opacity-50 cursor-not-allowed"
                          : "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-800 md:text-base">{levelLabel(lv.code)}</h3>
                      {selected && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-blue-700 shadow-sm">
                          <Check className="h-3 w-3" /> {t("p2.game.selected")}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <Button
              onClick={handleRelayStart}
              disabled={relayGames.length < RELAY_MIN_GAMES || relayGames.length > RELAY_MAX_GAMES}
              className="mt-5 w-full rounded-xl bg-blue-600 py-3 text-base font-bold hover:bg-blue-700"
            >
              <Repeat className="mr-2 h-5 w-5" />
              {t("p2.game.relayStart")}
            </Button>
          </section>
        )}
      </div>

      {/* 미참여 필수 설문 팝업 */}
      {pendingSurvey.pending && pendingSurvey.survey && (
        <SurveyPromptDialog survey={pendingSurvey.survey} />
      )}

      {/* 접근 차단 다이얼로그 */}
      <GuestTrialLimitDialog
        open={gate.blockReason === "GUEST_LIMIT"}
        onClose={gate.clearBlock}
      />
      <ProfileRequiredDialog
        open={gate.blockReason === "PROFILE_INCOMPLETE"}
        onClose={gate.clearBlock}
        missingFields={gate.serverCheck?.missing_fields || gate.profileCheck?.missing_fields || []}
        returnTo={`${location.pathname}${location.search || ""}`}
      />
      {gate.blockReason === "GUEST_NOT_ALLOWED" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
            <h2 className="text-lg font-bold text-slate-800">{t("p2.game.guestGameTitle")}</h2>
            <p className="mt-2 break-keep text-sm text-slate-600">
              {t("p2.game.guestGameDesc")}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <Button
                onClick={() => {
                  gate.clearBlock();
                  navigate("/register");
                }}
                className="h-12 w-full rounded-xl bg-blue-600 text-base font-bold hover:bg-blue-700"
              >
                {t("p2.game.signUpFree")}
              </Button>
              <Button
                onClick={() => {
                  gate.clearBlock();
                  navigate("/login");
                }}
                variant="outline"
                className="h-11 w-full rounded-xl"
              >
                {t("guest.loginPrompt")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StepHeader({ step, title }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">{step}</span>
      <h2 className="text-lg font-bold text-slate-800 md:text-xl">{title}</h2>
    </div>
  );
}

function InfoCell({ label, value }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-bold text-slate-800">{value}</p>
    </div>
  );
}

function RelayModeCard({ isWordRush, relayAvailable, selected, onSelect }) {
  const { t } = useI18n();
  let badge;
  let description;
  if (isWordRush) {
    badge = t("p2.game.relayOnly");
    description = t("p2.game.relayOnlyDesc");
  } else if (relayAvailable) {
    badge = t("p2.game.relayAvailable");
    description = t("p2.game.relayAvailableDesc");
  } else {
    badge = t("p2.game.relayUnavailable");
    description = t("p2.game.relayUnavailableDesc");
  }
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={!relayAvailable}
      aria-pressed={selected}
      className={`flex flex-col rounded-2xl border-2 p-5 text-left transition ${
        selected
          ? "border-blue-500 bg-blue-50 ring-2 ring-blue-200"
          : relayAvailable
          ? "border-slate-200 bg-white hover:border-blue-300 hover:shadow-md"
          : "border-slate-100 bg-slate-50 opacity-70 cursor-not-allowed"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${relayAvailable ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-400"}`}>
          <Repeat className="h-5 w-5" />
        </span>
        <h3 className="text-base font-bold text-slate-800 md:text-lg">{t("p2.game.relayMode")}</h3>
      </div>
      <p className="mt-3 break-keep text-sm leading-relaxed text-slate-600">{description}</p>
      <span className="mt-3 inline-flex w-fit items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
        {relayAvailable ? <Repeat className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
        {badge}
      </span>
    </button>
  );
}