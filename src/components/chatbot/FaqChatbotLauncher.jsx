import React, { useState } from "react";
import { useLocation } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import FaqChatbotPanel from "@/components/chatbot/FaqChatbotPanel";
import { useFaqChatbot } from "@/hooks/useFaqChatbot";

// 챗봇을 숨길 경로 패턴 (게임 러너, 관리자, 인증, 민감 화면)
const HIDDEN_PREFIXES = [
  "/admin",
  "/login", "/register", "/forgot-password", "/reset-password",
  "/games/typing/", "/games/sentence-order/", "/games/fill-blank/",
  "/games/tikitaka/", "/games/listening/", "/games/listening-dictation/",
  "/games/image-word-typing/", "/games/wrong-sentence/", "/games/word-rush",
  "/games/verb-typing", "/games/start/", "/level-test/run",
  "/preview/",
];

export default function FaqChatbotLauncher() {
  const loc = useLocation();
  const chatbot = useFaqChatbot();
  const [bugOpen, setBugOpen] = useState(false);

  const hidden = HIDDEN_PREFIXES.some((p) => loc.pathname.startsWith(p));
  if (hidden) return null;

  return (
    <>
      {!chatbot.isOpen && (
        <button
          type="button"
          onClick={chatbot.openPanel}
          aria-label="AI 상담봇 열기"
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