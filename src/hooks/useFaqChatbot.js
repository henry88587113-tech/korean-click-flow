import { useState, useCallback, useEffect, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { searchFaq, submitChatbotInquiry, getMyInquiries, countUnreadAnswered } from "@/services/faqChatbotService";
import { getStoredChatLanguage, setStoredChatLanguage } from "@/services/faqChatbotService";
import { chatbotFaqCategory } from "@/lib/faqChatbotCategories";
import { getChatbotI18n } from "@/lib/faqChatbotI18n";
import { NOTIFICATIONS_CHANGED_EVENT } from "@/lib/notificationEvents";

let msgSeq = 0;
const nextId = () => `m${Date.now()}_${++msgSeq}`;

export function useFaqChatbot() {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [messages, setMessages] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [lastSearch, setLastSearch] = useState(null);
  const [unresolvedCount, setUnresolvedCount] = useState(0);
  const [inquiryCreated, setInquiryCreated] = useState(null);
  const [inquiryFormOpen, setInquiryFormOpen] = useState(false);
  const [error, setError] = useState("");
  const [unreadAnswerCount, setUnreadAnswerCount] = useState(0);

  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const stored = getStoredChatLanguage();
    if (stored) setSelectedLanguage(stored);
  }, []);

  const t = getChatbotI18n(selectedLanguage || "ko");

  const setLanguage = useCallback((code) => {
    setSelectedLanguage(code);
    setStoredChatLanguage(code);
  }, []);

  // 미확인 관리자 답변 건수 갱신 (로그인 시만)
  const refreshUnreadAnswers = useCallback(async () => {
    if (!user) { setUnreadAnswerCount(0); return; }
    try {
      const res = await getMyInquiries();
      if (res?.ok) setUnreadAnswerCount(countUnreadAnswered(res.inquiries || []));
    } catch { /* ignore */ }
  }, [user]);

  // 로그인 사용자의 미확인 답변 건수 초기 로드
  useEffect(() => {
    refreshUnreadAnswers();
  }, [refreshUnreadAnswers]);

  // 알림 읽음/답변 읽음 처리 시 챗봇 미확인 배지 즉시 갱신
  useEffect(() => {
    const onChanged = () => refreshUnreadAnswers();
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
  }, [refreshUnreadAnswers]);

  const openPanel = useCallback(() => {
    setIsOpen(true);
    refreshUnreadAnswers();
  }, [refreshUnreadAnswers]);
  const closePanel = useCallback(() => setIsOpen(false), []);

  const pushBot = useCallback((text, extra = {}) => {
    const m = { id: nextId(), type: "bot", text, ts: Date.now(), ...extra };
    setMessages((prev) => [...prev, m]);
    return m;
  }, []);

  const pushUser = useCallback((text) => {
    const m = { id: nextId(), type: "user", text, ts: Date.now() };
    setMessages((prev) => [...prev, m]);
    return m;
  }, []);

  const pushSystem = useCallback((text) => {
    const m = { id: nextId(), type: "system", text, ts: Date.now() };
    setMessages((prev) => [...prev, m]);
    return m;
  }, []);

  // 카테고리 선택 → 추천 질문 로드
  const selectCategory = useCallback(async (categoryValue) => {
    if (!categoryValue) return;
    setSelectedCategory(categoryValue);
    setError("");
    const faqCat = chatbotFaqCategory(categoryValue);
    setIsSearching(true);
    try {
      const res = await searchFaq({
        language_code: selectedLanguage,
        category: faqCat,
        query: "",
        limit: 5,
        current_path: window.location.pathname,
      });
      if (!res?.ok) throw new Error(res?.error || "failed");
      const matches = res.matches || [];
      if (matches.length === 0) {
        pushBot(t.emptyFaq, { kind: "empty_faq", categoryValue });
      } else {
        pushBot(t.pickFromList, { kind: "faq_suggestion", matches, categoryValue });
      }
    } catch {
      pushBot(t.searchError, { kind: "error" });
    } finally {
      setIsSearching(false);
    }
  }, [selectedLanguage, t, pushBot]);

  // 자유 질문 검색
  const askQuestion = useCallback(async (question) => {
    const q = String(question || "").trim();
    if (q.length < 1) return;
    pushUser(q);
    setLastSearch({ question: q, language: selectedLanguage, category: selectedCategory });
    setError("");
    setIsSearching(true);
    try {
      const faqCat = chatbotFaqCategory(selectedCategory);
      const res = await searchFaq({
        language_code: selectedLanguage,
        category: faqCat,
        query: q,
        limit: 5,
        current_path: window.location.pathname,
      });
      if (!res?.ok && res?.error === "stopword_only") {
        pushBot(res.message || "궁금한 대상을 함께 입력해 주세요. 예: 학생증 신청, 결제 실패", { kind: "stopword_only" });
        return;
      }
      if (!res?.ok) throw new Error(res?.error || "failed");
      const matches = res.matches || [];
      const conf = res.confidence || "low";
      const matchedIds = matches.map((m) => m.id);

      const hasFallback = !!res.fallback;
      if ((conf === "high" || hasFallback) && matches.length > 0) {
        const top = matches[0];
        const prefix = hasFallback ? (res.fallback_language === "en" ? t.fallbackEn : t.fallbackKo) + "\n\n" : "";
        pushBot(prefix + top.answer, {
          kind: "faq_answer",
          faq: top,
          confidence: conf,
          matchedIds,
          fallback: hasFallback,
          fallback_language: res.fallback_language,
          originalQuestion: q,
        });
      } else if (conf === "medium" && matches.length > 0) {
        pushBot(t.mediumTitle, {
          kind: "faq_candidates",
          matches,
          confidence: conf,
          matchedIds,
          originalQuestion: q,
        });
      } else {
        pushBot(t.lowTitle, {
          kind: "low_confidence",
          originalQuestion: q,
          matchedIds,
        });
      }
    } catch {
      pushBot(t.searchError, { kind: "error" });
    } finally {
      setIsSearching(false);
    }
  }, [selectedLanguage, selectedCategory, t, pushUser, pushBot]);

  // 후보 질문 선택
  const selectFaqCandidate = useCallback((faq) => {
    pushUser(faq.question);
    pushBot(faq.answer, {
      kind: "faq_answer",
      faq,
      confidence: "medium",
      matchedIds: [faq.id],
      originalQuestion: faq.question,
    });
  }, [pushUser, pushBot]);

  // 해결됐어요
  const markResolved = useCallback(() => {
    setUnresolvedCount((c) => Math.max(0, c));
    pushBot("👍", { kind: "resolved_ack" });
  }, [pushBot]);

  // 해결되지 않았어요 / 관리자에게 문의 → 문의 폼 열기 (시스템 메시지 추가 없음, 중복 문구 방지)
  const markUnresolved = useCallback(() => {
    setInquiryFormOpen(true);
  }, []);
  const closeInquiryForm = useCallback(() => setInquiryFormOpen(false), []);

  // 관리자 문의 제출
  const submitInquiry = useCallback(async (form) => {
    setError("");
    if (!user) {
      setError(t.loginRequired);
      return { ok: false, error: "login_required" };
    }
    setIsSearching(true);
    try {
      const last = lastSearch || {};
      const lastFaq = messages.filter((m) => m.kind === "faq_answer").slice(-1)[0];
      const aiAnswer = lastFaq?.text || "";
      const confLabel = lastFaq?.confidence || "";
      const aiConfidenceNum = confLabel === "high" ? 0.9 : confLabel === "medium" ? 0.65 : confLabel === "low" ? 0.3 : 0;
      const res = await submitChatbotInquiry({
        category: form.category || (last.category ? mapToInquiryCategory(last.category) : "other"),
        subject: form.subject || (last.question || "FAQ 챗봇 문의"),
        message: form.message || last.question || "",
        contact_email: user.email || form.contact_email || "",
        language_code: selectedLanguage || "ko",
        current_path: window.location.pathname,
        source: "faq_chatbot",
        ai_answer: aiAnswer,
        ai_confidence: aiConfidenceNum,
        ai_matched_faq_ids: last.matchedIds || [],
      });
      if (!res?.ok) throw new Error(res?.error || "failed");
      setInquiryCreated({ id: res.id, ts: Date.now() });
      pushBot(t.inquirySent + (res.id ? ` (${t.inquiryNumber}: ${res.id.slice(-8)})` : ""), { kind: "inquiry_sent", id: res.id });
      return { ok: true, id: res.id };
    } catch (e) {
      setError(t.searchError);
      return { ok: false, error: "submit_failed" };
    } finally {
      setIsSearching(false);
    }
  }, [user, lastSearch, messages, selectedLanguage, t, pushBot]);

  const resetConversation = useCallback(() => {
    setMessages([]);
    setSelectedCategory("");
    setLastSearch(null);
    setInquiryCreated(null);
    setError("");
  }, []);

  return {
    isOpen, openPanel, closePanel,
    selectedLanguage, setLanguage,
    selectedCategory, selectCategory,
    messages, askQuestion, selectFaqCandidate,
    isSearching, error, lastSearch,
    unresolvedCount, inquiryCreated,
    markResolved, markUnresolved, submitInquiry,
    inquiryFormOpen, closeInquiryForm,
    unreadAnswerCount, refreshUnreadAnswers,
    resetConversation, t,
    user,
  };
}

function mapToInquiryCategory(chatbotCat) {
  const map = {
    account: "account", payment: "payment", pricing: "payment",
    game: "game", student_card: "certificate", tournament: "other",
    battlelingo: "other", general: "other", ranking: "other",
    review: "other", privacy: "other", bug: "other",
  };
  return map[chatbotCat] || "other";
}