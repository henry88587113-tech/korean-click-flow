/**
 * 통합 게임 진입(진행 방식 선택 → 난이도 선택 → 게임 시작) 설정.
 * 단판 경로는 기존 라우트를 그대로 재사용한다(중복 게임 러너 생성 금지).
 *
 * relaySupported: 관리자 릴레이 테스트 대상(기존 RelayPracticeRunner 사용). word_rush 제외.
 * isWordRush: 단어 폭주 — 테마 선택 + 90초 속도 게임. “10문제·100점” 문구 없음.
 */

export const GAME_START_LEVELS = [
  { code: "beginner", label: "초급자" },
  { code: "intermediate", label: "중급자" },
  { code: "advanced", label: "고급자" },
];

// 릴레이 지원 게임(10종). word_rush·image_word_typing 제외.
export const RELAY_ADMIN_TEST_GAMES = [
  "typing",
  "fill_blank",
  "sentence_order",
  "tikitaka",
  "listening",
  "listening_dictation",
  "verb_typing",
  "wrong_sentence",
  "word_match",
  "word_puzzle",
];

export const RELAY_MIN_GAMES = 2;
export const RELAY_MAX_GAMES = 5;

export const WORD_RUSH_DURATION_SECONDS = 90;
export const WORD_RUSH_THEME_LABEL = "음식과 요리";

export const GAME_START_CONFIG = {
  typing: {
    name: "타이핑 게임",
    singleRoutes: {
      beginner: "/games/typing/beginner",
      intermediate: "/games/typing/intermediate",
      advanced: "/games/typing/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  fill_blank: {
    name: "빈칸 채우기",
    singleRoutes: {
      beginner: "/games/fill-blank/beginner",
      intermediate: "/games/fill-blank/intermediate",
      advanced: "/games/fill-blank/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  sentence_order: {
    name: "문장 나열",
    singleRoutes: {
      beginner: "/games/sentence-order/beginner",
      intermediate: "/games/sentence-order/intermediate",
      advanced: "/games/sentence-order/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  tikitaka: {
    name: "티키타카",
    singleRoutes: {
      beginner: "/games/tikitaka/beginner",
      intermediate: "/games/tikitaka/intermediate",
      advanced: "/games/tikitaka/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  listening: {
    name: "듣기 게임",
    singleRoutes: {
      beginner: "/games/listening/beginner",
      intermediate: "/games/listening/intermediate",
      advanced: "/games/listening/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  listening_dictation: {
    name: "듣기 받아쓰기",
    singleRoutes: {
      beginner: "/games/listening-dictation/beginner",
      intermediate: "/games/listening-dictation/intermediate",
      advanced: "/games/listening-dictation/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  verb_typing: {
    name: "동사 타이핑",
    singleRoutes: {
      beginner: "/games/verb-typing/beginner",
      intermediate: "/games/verb-typing/intermediate",
      advanced: "/games/verb-typing/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  image_word_typing: {
    name: "이미지 단어 찾기",
    singleRoutes: {
      beginner: "/games/image-word-typing/beginner",
      intermediate: "/games/image-word-typing/intermediate",
      advanced: "/games/image-word-typing/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: false,
  },
  wrong_sentence: {
    name: "맞는 문장·틀린 문장 찾기",
    singleRoutes: {
      beginner: "/games/wrong-sentence/beginner",
      intermediate: "/games/wrong-sentence/intermediate",
      advanced: "/games/wrong-sentence/advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
  sentence_transform: {
    name: "문장 변신",
    singleRoutes: {
      beginner: "/games/sentence-transform/beginner",
      intermediate_advanced: "/games/sentence-transform/intermediate_advanced",
    },
    levels: ["beginner", "intermediate_advanced"],
    relaySupported: false,
  },
  word_rush: {
    name: "단어 폭주",
    singleRoutes: { beginner: "/games/word-rush" },
    levels: ["beginner"],
    relaySupported: false,
    isWordRush: true,
    themes: [{ code: "음식과 요리", difficulty: "beginner" }],
  },
  word_match: {
    name: "단어 매칭",
    singleRoutes: {
      beginner: "/games/word-match/beginner",
      intermediate_advanced: "/games/word-match/intermediate_advanced",
    },
    levels: ["beginner", "intermediate_advanced"],
    relaySupported: true,
  },
  word_puzzle: {
    name: "낱말 퍼즐",
    singleRoutes: {
      beginner: "/games/word-puzzle/beginner",
      intermediate: "/games/word-puzzle/intermediate",
      advanced: "/games/word-puzzle/advanced",
      // backward compatibility — 기존 통합 난이도 route 유지(난이도 선택 화면·소개 화면에는 노출하지 않음)
      intermediate_advanced: "/games/word-puzzle/intermediate_advanced",
    },
    levels: ["beginner", "intermediate", "advanced"],
    relaySupported: true,
  },
};