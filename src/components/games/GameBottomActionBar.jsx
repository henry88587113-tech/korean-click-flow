import React from "react";
import { useNavigate } from "react-router-dom";
import { List, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 말문클릭 연습게임 공통 하단 액션.
 * - 게임 진행 중에만 Runner가 렌더한다.
 * - window.confirm을 사용해 별도 상태/타이머 로직을 침범하지 않는다.
 * - 릴레이/대회 모드에서는 Runner 쪽에서 렌더하지 않는다.
 */
export default function GameBottomActionBar({
  quitTo = "/games",
  listTo = "/games",
  className = "",
}) {
  const { t } = useI18n();
  const navigate = useNavigate();

  const confirmAndGo = (target) => {
    const message = `${t("p2.game.quitConfirmTitle")}\n${t("p2.game.quitConfirmDesc")}`;
    if (typeof window !== "undefined" && !window.confirm(message)) return;
    navigate(target || "/games");
  };

  return (
    <div className={`game-bottom-action-bar mt-4 grid grid-cols-2 gap-2 ${className}`}>
      <Button
        type="button"
        variant="outline"
        onClick={() => confirmAndGo(quitTo)}
        className="h-11 w-full rounded-xl border-red-200 text-sm font-bold text-red-600 hover:bg-red-50"
      >
        <LogOut className="mr-2 h-4 w-4" />
        {t("p2.game.quitGame")}
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => confirmAndGo(listTo)}
        className="h-11 w-full rounded-xl border-slate-200 text-sm font-bold text-slate-700 hover:bg-slate-50"
      >
        <List className="mr-2 h-4 w-4" />
        {t("p2.result.backToGameList")}
      </Button>
    </div>
  );
}