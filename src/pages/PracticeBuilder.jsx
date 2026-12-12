import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import SiteHeader from "@/components/SiteHeader";
import ModeSelectionCards from "@/components/practice/ModeSelectionCards";
import GameSelectionCards from "@/components/practice/GameSelectionCards";
import DifficultySelectionCards from "@/components/practice/DifficultySelectionCards";
import PracticeSummaryCard from "@/components/practice/PracticeSummaryCard";
import RelayLoginRequiredDialog from "@/components/auth/RelayLoginRequiredDialog";
import { useGuestTrial } from "@/hooks/useGuestTrial";
import {
  DEFAULT_PRACTICE_GAME,
  PRACTICE_ROUTES,
  VALID_DIFFICULTIES,
  VALID_PRACTICE_GAMES,
} from "@/lib/practiceConfig";

export default function PracticeBuilder() {
  const { isGuest, trialState } = useGuestTrial();
  const navigate = useNavigate();

  const [mode, setMode] = useState("single");
  const [selectedGame, setSelectedGame] = useState(DEFAULT_PRACTICE_GAME);
  const [difficulty, setDifficulty] = useState("beginner");
  const [showRelayDialog, setShowRelayDialog] = useState(false);

  // URL query 파싱 — 잘못된 값은 무시하고 안전한 기본값 사용
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gameParam = params.get("game");
    const diffParam = params.get("difficulty");

    if (VALID_PRACTICE_GAMES.includes(gameParam)) {
      setSelectedGame(gameParam);
    }
    // gameParam이 유효하지 않으면 기본값 typing 유지

    if (VALID_DIFFICULTIES.includes(diffParam)) {
      setDifficulty(diffParam);
    }
    // diffParam이 유효하지 않으면 기본값 beginner 유지
  }, []);

  const handleModeSelect = (nextMode) => {
    if (nextMode === "relay") {
      if (isGuest) {
        // 비회원: 로그인 안내 모달, mode 변경 없음
        setShowRelayDialog(true);
        return;
      }
      // 로그인 회원: 릴레이 선택 허용하되 실행은 연결하지 않음
      setMode("relay");
      return;
    }
    setMode("single");
  };

  const handleGameSelect = (game) => {
    if (mode !== "single") return;
    if (!game.available) return;
    setSelectedGame(game.code);
  };

  const handleDifficultySelect = (code) => {
    if (!VALID_DIFFICULTIES.includes(code)) return;
    setDifficulty(code);
  };

  const canStart = mode === "single" && VALID_PRACTICE_GAMES.includes(selectedGame);

  const handleStart = () => {
    if (!canStart) return;
    const route = PRACTICE_ROUTES[selectedGame]?.[difficulty];
    if (!route) return;
    navigate(route);
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />

      <div className="mx-auto max-w-4xl px-4 py-10 md:py-14">
        {/* 페이지 헤더 */}
        <header className="text-center">
          <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">문제풀기 만들기</h1>
          <p className="mx-auto mt-3 max-w-xl break-keep text-sm text-slate-600 md:text-base">
            나에게 맞는 게임과 난이도를 선택하고 한국어 문제풀이를 시작해 보세요.
          </p>
        </header>

        {/* 단계별 섹션 */}
        <div className="mt-8 space-y-8 md:mt-10 md:space-y-10">
          <ModeSelectionCards mode={mode} onSelect={handleModeSelect} />
          <GameSelectionCards
            selectedGame={selectedGame}
            mode={mode}
            onSelect={handleGameSelect}
          />
          <DifficultySelectionCards
            difficulty={difficulty}
            onSelect={handleDifficultySelect}
          />
          <PracticeSummaryCard
            mode={mode}
            selectedGame={selectedGame}
            difficulty={difficulty}
            isGuest={isGuest}
            remainingPlayCount={trialState.remainingPlayCount}
            canStart={canStart}
            onStart={handleStart}
            onSwitchToSingle={() => setMode("single")}
          />
        </div>

        {/* 뒤로가기 */}
        <div className="mt-10 flex justify-center">
          <Link to="/games/typing">
            <Button
              variant="outline"
              className="rounded-xl border-slate-200 px-6 py-3 text-slate-600 hover:bg-slate-100"
            >
              <ArrowLeft className="mr-2 h-5 w-5" />
              타이핑 게임 안내로 돌아가기
            </Button>
          </Link>
        </div>
      </div>

      {/* 비회원 릴레이 로그인 안내 모달 */}
      <RelayLoginRequiredDialog
        open={showRelayDialog}
        onClose={() => setShowRelayDialog(false)}
      />
    </div>
  );
}