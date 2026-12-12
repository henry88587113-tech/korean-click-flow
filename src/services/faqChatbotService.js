import { base44 } from "@/api/base44Client";
const unwrap = (r) => r?.data ?? r;

const STORAGE_KEY = "malmoonclick_faq_chat_language";

export function getStoredChatLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY) || "";
  } catch { return ""; }
}

export function setStoredChatLanguage(code) {
  try {
    if (code) localStorage.setItem(STORAGE_KEY, code);
    else localStorage.removeItem(STORAGE_KEY);
  } catch { /* ignore */ }
}

/**
 * FAQ 검색 (검색/추천 모드).
 * query가 비면 추천 모드(해당 언어+카테고리 priority Top N).
 */
export async function searchFaq(payload) {
  const res = await base44.functions.invoke("searchFaqKnowledge", payload);
  return unwrap(res);
}

/**
 * 챗봇 미해결 문의 자동 생성.
 * 기존 submitSupportInquiry 재사용 + source=faq_chatbot + AI 필드.
 */
export async function submitChatbotInquiry(payload) {
  const res = await base44.functions.invoke("submitSupportInquiry", { ...payload, source: "faq_chatbot" });
  return unwrap(res);
}

/**
 * 본인 문의 목록 조회 (로그인 필요).
 */
export async function getMyInquiries() {
  const res = await base44.functions.invoke("getMyInquiries", { action: "list" });
  return unwrap(res);
}

/**
 * 본인 문의 단건 조회 (알림 상세에서 사용).
 * 서버에서 requester_user_id === auth.me().id 검증(타인 문의 접근 차단).
 */
export async function getMyInquiry(inquiryId) {
  const res = await base44.functions.invoke("getMyInquiries", { action: "get", id: inquiryId });
  return unwrap(res);
}

/**
 * 관리자 답변 읽음 처리 (answer_read_at 갱신 + 연결 알림 읽음).
 * 본인 문의만 처리 가능.
 */
export async function markInquiryAnswerRead(inquiryId) {
  const res = await base44.functions.invoke("getMyInquiries", { action: "mark_answer_read", id: inquiryId });
  return unwrap(res);
}

/**
 * 문의 조회 시각 갱신 (student_last_viewed_at).
 */
export async function markInquiryViewed(inquiryId) {
  const res = await base44.functions.invoke("getMyInquiries", { action: "mark_viewed", id: inquiryId });
  return unwrap(res);
}

/**
 * 미확인 답변(관리자 답변 있음 + answer_read_at 없음) 건수 계산.
 */
export function countUnreadAnswered(inquiries) {
  if (!Array.isArray(inquiries)) return 0;
  return inquiries.filter((x) => !!x.admin_answer && !x.answer_read_at).length;
}