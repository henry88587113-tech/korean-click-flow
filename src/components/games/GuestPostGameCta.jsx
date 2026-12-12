import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { RotateCcw, Star, Check } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { trackSignupClick } from "@/services/attributionService";

/**
 * 게스트 게임 완료 후 가입 유도 CTA (독립 오버레이 — 기존 게임 결과 화면은 변경하지 않는다).
 * useGameResultSave의 게스트 완료 시점에 발송되는 "malmoonclick:guest-game-complete"
 * 이벤트를 수신해 결과 화면 아래에 표시된다.
 */
const GUEST_COMPLETE_EVENT = "malmoonclick:guest-game-complete";
const GAME_PATH_RE = /^\/games\//;

export default function GuestPostGameCta() {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [cta, setCta] = useState(null); // { score, accuracy }

  useEffect(() => {
    const onGameComplete = (e) => {
      const d = e?.detail || {};
      setCta({
        score: Number.isFinite(Number(d.score)) ? Number(d.score) : 0,
        accuracy: Number.isFinite(Number(d.accuracy)) ? Number(d.accuracy) : 0,
      });
    };
    window.addEventListener(GUEST_COMPLETE_EVENT, onGameComplete);
    return () => window.removeEventListener(GUEST_COMPLETE_EVENT, onGameComplete);
  }, []);

  // 게임 경로를 벗어나면(가입 페이지 이동 등) 숨긴다
  useEffect(() => {
    if (!GAME_PATH_RE.test(location.pathname || "")) setCta(null);
  }, [location.pathname]);

  if (!cta || isAuthenticated) return null;

  const handlePlayAgain = () => {
    setCta(null);
    window.location.reload();
  };

  const handleSaveScore = () => {
    trackSignupClick(window.location.pathname);
    navigate("/register");
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-3">
      <div className="pointer-events-auto w-full max-w-xl rounded-2xl border-2 border-amber-300 bg-white p-5 shadow-2xl">
        <p className="text-center text-xl font-extrabold text-slate-800">Great Job! 🎉</p>
        <div className="mt-2 flex items-center justify-center gap-6 text-sm font-bold text-slate-700">
          <span>Your Score: {cta.score}</span>
          <span>Accuracy: {cta.accuracy}%</span>
        </div>
        <div className="mt-4 flex gap-2">
          <Button
            variant="outline"
            className="h-12 flex-1 rounded-xl text-sm font-semibold"
            onClick={handlePlayAgain}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            PLAY AGAIN
          </Button>
          <Button
            className="h-12 flex-[2] rounded-xl bg-amber-500 text-base font-extrabold text-white shadow-lg shadow-amber-200 hover:bg-amber-600"
            onClick={handleSaveScore}
          >
            <Star className="mr-2 h-5 w-5 fill-white" />
            SAVE MY SCORE
          </Button>
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-500">
          <li className="flex items-center gap-1"><Check className="h-3.5 w-3.5 shrink-0 text-amber-500" />Save your score</li>
          <li className="flex items-center gap-1"><Check className="h-3.5 w-3.5 shrink-0 text-amber-500" />Track your progress</li>
          <li className="flex items-center gap-1"><Check className="h-3.5 w-3.5 shrink-0 text-amber-500" />Join the rankings</li>
          <li className="flex items-center gap-1"><Check className="h-3.5 w-3.5 shrink-0 text-amber-500" />Prepare for BattleLingo</li>
        </ul>
      </div>
    </div>
  );
}