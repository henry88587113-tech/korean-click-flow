import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X, Minus, Globe, Send, ArrowLeft, BellRing } from "lucide-react";
import { SUPPORTED_LANGUAGES, getLanguageLabel } from "@/lib/faqLanguages";
import { CHATBOT_CATEGORIES, chatbotFaqCategory } from "@/lib/faqChatbotCategories";
import { isRtl } from "@/lib/faqChatbotI18n";
import FaqChatbotMessage from "@/components/chatbot/FaqChatbotMessage";
import FaqChatbotInquiryForm from "@/components/chatbot/FaqChatbotInquiryForm";
import BugReportDialog from "@/components/student/BugReportDialog";

export default function FaqChatbotPanel({ chatbot, bugOpen, setBugOpen }) {
  const {
    selectedLanguage, setLanguage, t, messages, askQuestion, isSearching,
    closePanel, selectCategory, selectFaqCandidate, markResolved, markUnresolved,
    submitInquiry, user, resetConversation, error,
    inquiryFormOpen, closeInquiryForm,
    unreadAnswerCount, refreshUnreadAnswers,
  } = chatbot;
  const navigate = useNavigate();
  const [showLangPicker, setShowLangPicker] = useState(!selectedLanguage);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef(null);
  const rtl = isRtl(selectedLanguage);

  // 언어가 설정되면 언어 선택 화면 닫기
  useEffect(() => {
    if (selectedLanguage) setShowLangPicker(false);
    else setShowLangPicker(true);
  }, [selectedLanguage]);

  // 메시지 자동 스크롤
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, isSearching]);

  // ESC 닫기
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") closePanel(); };
    if (chatbot.isOpen) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [chatbot.isOpen, closePanel]);

  const handleSend = () => {
    const q = draft.trim();
    if (!q || isSearching) return;
    setDraft("");
    askQuestion(q);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const openBugReport = () => {
    setBugOpen(true);
  };

  return (
    <>
      <div className="fixed inset-0 z-40 flex items-end justify-end sm:p-0" dir={rtl ? "rtl" : "ltr"}>
        {/* 모바일 어둡게 */}
        <div className="absolute inset-0 bg-black/30 sm:hidden" onClick={closePanel} />
        <div className="relative flex h-[85dvh] w-full flex-col bg-white shadow-2xl sm:h-[620px] sm:max-h-[85dvh] sm:w-[400px] sm:rounded-2xl sm:mr-6 sm:mb-6">
          {/* 헤더 */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-blue-600 px-4 py-3 text-white sm:rounded-t-2xl">
            <div className="flex min-w-0 items-center gap-2">
              {showLangPicker && (
                <button onClick={() => setShowLangPicker(false)} aria-label={t.close} className="rounded p-1 hover:bg-white/10" disabled={!selectedLanguage}>
                  <ArrowLeft className="h-5 w-5" />
                </button>
              )}
              <span className="truncate text-sm font-bold">{t.title}</span>
              {selectedLanguage && !showLangPicker && (
                <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">{getLanguageLabel(selectedLanguage)}</span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button onClick={() => setShowLangPicker(true)} aria-label={t.changeLanguage} className="rounded p-1.5 hover:bg-white/10">
                <Globe className="h-5 w-5" />
              </button>
              <button onClick={closePanel} aria-label={t.close} className="rounded p-1.5 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* 언어 선택 화면 */}
          {showLangPicker ? (
            <div className="flex-1 overflow-y-auto p-4">
              <p className="mb-3 text-sm font-medium text-slate-700">{t.pickLanguage}</p>
              <div className="grid grid-cols-2 gap-2">
                {SUPPORTED_LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    onClick={() => setLanguage(l.code)}
                    className={`h-12 rounded-xl border px-3 text-sm font-medium transition ${selectedLanguage === l.code ? "border-blue-500 bg-blue-50 text-blue-600" : "border-slate-200 text-slate-700 hover:border-blue-300"}`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* 메시지 영역 */}
              <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-3 py-4" dir={rtl ? "rtl" : "ltr"}>
                {user && unreadAnswerCount > 0 && !inquiryFormOpen && (
                  <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5">
                    <BellRing className="h-4 w-4 shrink-0 text-blue-600" />
                    <p className="flex-1 text-xs font-medium text-blue-800">
                      {(t.answerArrived || "관리자 답변 {n}건이 도착했습니다.").replace("{n}", String(unreadAnswerCount))}
                    </p>
                    <button
                      type="button"
                      onClick={() => { closePanel(); navigate("/support?tab=mine"); }}
                      className="h-8 shrink-0 rounded-full bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      {t.checkAnswer || "답변 확인"}
                    </button>
                  </div>
                )}
                {messages.length === 0 && (
                  <div className="space-y-3">
                    <BotBubble text={t.greeting} rtl={rtl} />
                    <p className="px-1 text-xs text-slate-400">{t.privacyNotice}</p>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-2">
                      {CHATBOT_CATEGORIES.map((c) => (
                        <CategoryButton key={c.value} cat={c} onClick={() => c.isBug ? openBugReport() : selectCategory(c.value)} />
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m) => (
                  <FaqChatbotMessage
                    key={m.id}
                    message={m}
                    t={t}
                    rtl={rtl}
                    onSelectCandidate={selectFaqCandidate}
                    onResolved={markResolved}
                    onUnresolved={markUnresolved}
                    onAskAdmin={markUnresolved}
                    onBugReport={openBugReport}
                    onAskAnother={() => { resetConversation(); }}
                  />
                ))}
                {isSearching && (
                  <div className="flex items-center gap-2 px-2 text-xs text-slate-400">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-blue-400" />
                    <span className="h-2 w-2 animate-pulse rounded-full bg-blue-400" style={{ animationDelay: "0.2s" }} />
                    <span className="h-2 w-2 animate-pulse rounded-full bg-blue-400" style={{ animationDelay: "0.4s" }} />
                  </div>
                )}
                {error && <BotBubble text={error} rtl={rtl} />}
              </div>

              {/* 입력 영역 */}
              {inquiryFormOpen ? (
                <FaqChatbotInquiryForm
                  t={t}
                  user={user}
                  chatbot={chatbot}
                  onCancel={closeInquiryForm}
                  onSubmitted={closeInquiryForm}
                />
              ) : (
                <div className="border-t border-slate-200 bg-white p-3" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
                  <div className="flex items-end gap-2">
                    <textarea
                      rows={1}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={t.placeholder}
                      aria-label={t.placeholder}
                      className="max-h-24 min-h-[44px] flex-1 resize-none rounded-2xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSend}
                      disabled={!draft.trim() || isSearching}
                      aria-label={t.send}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white disabled:opacity-40"
                    >
                      <Send className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <BugReportDialog
        open={bugOpen}
        onOpenChange={setBugOpen}
        currentPath={typeof window !== "undefined" ? window.location.pathname : ""}
        languageCode={selectedLanguage || ""}
        recentQuestion={chatbot.lastSearch?.question || ""}
      />
    </>
  );
}

function CategoryButton({ cat, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-11 rounded-xl border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50"
    >
      {cat.label}
    </button>
  );
}

function BotBubble({ text, rtl }) {
  return (
    <div className={`flex ${rtl ? "justify-start" : "justify-start"}`}>
      <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-sm text-slate-700 shadow-sm">
        {text}
      </div>
    </div>
  );
}