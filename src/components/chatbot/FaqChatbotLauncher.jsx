import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import FaqChatbotPanel from "@/components/chatbot/FaqChatbotPanel";
import { useFaqChatbot } from "@/hooks/useFaqChatbot";
import { shouldHideFabs } from "@/lib/fabVisibility";
import { useI18n } from "@/i18n/I18nContext";

// 게임·퀴즈·학습·입력 화면에서 플로팅 버튼(💬 AI 상담봇 · 💬 AI 안내 도우미 · 🐛 버그 신고)을 자동 숨김
//  — 판정 규칙은 src/lib/fabVisibility.js 한 곳에서 관리한다(감사·시험용).
//  · 숨김 경로 예: "/games/lingo-match", "/games/word-rain", "/games/word-defense", "/topik-game/topik1", "/escape"
function fabHiddenOn(pathname) {
  return shouldHideFabs(pathname);
}

export default function FaqChatbotLauncher() {
  const loc = useLocation();
  const { t } = useI18n();
  const chatbot = useFaqChatbot();
  const [bugOpen, setBugOpen] = useState(false);

  const hidden = fabHiddenOn(loc.pathname);

  // 게임·방탈출 화면에서는 주입형 위젯(💬 AI 안내 도우미)과 🐛 버그 신고 버튼도 함께 숨긴다.
  //  — 플로팅 버튼이 보기·다음 문제·결과 CTA를 가리는 문제를 막는다.
  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    const root = document.documentElement;
    if (hidden) root.setAttribute("data-fabs-hidden", "true");
    else root.removeAttribute("data-fabs-hidden");
    return () => root.removeAttribute("data-fabs-hidden");
  }, [hidden]);

  if (hidden) return null;

  return (
    <>
      {!chatbot.isOpen && (
        <button
          type="button"
          onClick={chatbot.openPanel}
          aria-label={t("ui.faqFab.open")}
          data-fab="ai-chat"
          className="fixed right-[10px] z-40 flex h-14 w-14 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg shadow-blue-600/30 transition hover:scale-105 hover:bg-blue-700"
          style={{ bottom: 'calc(var(--ahw-bot-bottom, 134px) + env(safe-area-inset-bottom))' }}
        >
          <MessageCircle className="h-7 w-7" />
        </button>
      )}
      {chatbot.isOpen && (
        <FaqChatbotPanel chatbot={chatbot} bugOpen={bugOpen} setBugOpen={setBugOpen} />
      )}
    </>
  );
}