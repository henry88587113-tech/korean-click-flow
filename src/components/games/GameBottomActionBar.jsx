import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { List, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 말문클릭 연습게임 공통 하단 액션.
 * - 게임 진행 중에만 Runner가 렌더한다.
 * - 나가기 확인은 화면 안 모달로 띄운다.
 *   (예전에는 window.confirm 을 썼는데, 인앱 브라우저·자동화 환경에서 확인창이 자동으로 닫혀
 *    버튼이 먹통인 것처럼 보였다 — 뮤즈 검수 FAIL: Quit game / Back to games 클릭 불가)
 * - 릴레이/대회 모드에서는 Runner 쪽에서 렌더하지 않는다.
 */
export default function GameBottomActionBar({
  quitTo = "/games",
  listTo = "/games",
  className = "",
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [pendingTarget, setPendingTarget] = useState(null);

  const ask = (target) => setPendingTarget(target || "/games");
  const confirmAndGo = () => {
    const target = pendingTarget || "/games";
    setPendingTarget(null);
    navigate(target);
  };

  return (
    <>
      <div className={`game-bottom-action-bar mt-4 grid grid-cols-2 gap-2 ${className}`}>
        <Button
          type="button"
          variant="outline"
          onClick={() => ask(quitTo)}
          data-testid="game-quit-button"
          className="h-11 w-full rounded-xl border-red-200 text-sm font-bold text-red-600 hover:bg-red-50"
        >
          <LogOut className="mr-2 h-4 w-4" />
          {t("p2.game.quitGame")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => ask(listTo)}
          data-testid="game-back-to-list-button"
          className="h-11 w-full rounded-xl border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50"
        >
          <List className="mr-2 h-4 w-4" />
          {t("p2.result.backToGameList")}
        </Button>
      </div>

      {pendingTarget ? (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          data-testid="game-quit-confirm"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl">
            <p className="text-base font-bold text-slate-800">{t("p2.game.quitConfirmTitle")}</p>
            <p className="mt-2 text-sm text-slate-600">{t("p2.game.quitConfirmDesc")}</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-11 rounded-xl border-slate-200 text-slate-700"
                onClick={() => setPendingTarget(null)}
                data-testid="game-quit-cancel"
              >
                {t("p2.game.keepPlaying")}
              </Button>
              <Button
                type="button"
                className="h-11 rounded-xl bg-red-600 text-white hover:bg-red-700"
                onClick={confirmAndGo}
                data-testid="game-quit-confirm-button"
              >
                {t("p2.game.quitGame")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
