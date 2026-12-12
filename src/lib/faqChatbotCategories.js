/**
 * FAQ 챗봇 빠른 카테고리 정의.
 * value: 챗봇 내부 코드, faqCategory: FaqKnowledge Entity category 매핑.
 * 매핑이 없는 항목은 검색 시 카테고리 필터 없이 키워드 검색으로 동작.
 */
export const CHATBOT_CATEGORIES = [
  { value: "general", label: "일반 문의", faqCategory: "general", icon: "MessageCircle" },
  { value: "student_card", label: "학생증", faqCategory: "student_card", icon: "CreditCard" },
  { value: "game", label: "게임", faqCategory: "game", icon: "Gamepad2" },
  { value: "ranking", label: "랭킹", faqCategory: "ranking", icon: "Trophy" },
  { value: "payment", label: "결제", faqCategory: "payment", icon: "Wallet" },
  { value: "pricing", label: "가격 문의", faqCategory: "pricing", icon: "Tag" },
  { value: "review", label: "후기·별점", faqCategory: "review", icon: "Star" },
  { value: "tournament", label: "대회", faqCategory: "tournament", icon: "Medal" },
  { value: "battlelingo", label: "배틀링고 대회", faqCategory: "battlelingo", icon: "Swords" },
  { value: "account", label: "계정·로그인", faqCategory: "account", icon: "UserRound" },
  { value: "bug", label: "오류·버그", faqCategory: "bug", icon: "Bug", isBug: true },
  { value: "privacy", label: "개인정보·탈퇴", faqCategory: "privacy", icon: "ShieldCheck" },
];

export const CHATBOT_CATEGORY_MAP = CHATBOT_CATEGORIES.reduce((acc, c) => {
  acc[c.value] = c;
  return acc;
}, {});

export function getChatbotCategory(value) {
  return CHATBOT_CATEGORY_MAP[value] || null;
}

export function chatbotFaqCategory(value) {
  const c = CHATBOT_CATEGORY_MAP[value];
  return c?.faqCategory || "";
}