/**
 * 문제풀기 만들기 화면 설정 데이터.
 * game_type 코드는 base44/entities/GameSession.jsonc 의 game_types enum과 정확히 일치.
 */

export const PRACTICE_GAMES = [
  { code: "typing", label: "타이핑게임", available: true, description: "화면에 나온 단어나 문장을 그대로 입력합니다." },
  { code: "fill_blank", label: "빈칸 채우기", available: true, description: "빈칸에 알맞은 단어를 채웁니다." },
  { code: "sentence_order", label: "문장 나열", available: true, description: "섞인 문장 조각을 올바른 순서로 나열합니다." },
  { code: "image_click", label: "이미지 클릭", available: false, description: "들려주는 단어에 맞는 이미지를 선택합니다." },
  { code: "listening", label: "듣기게임", available: true, description: "음성을 듣고 올바른 답을 입력합니다." },
  { code: "card_flip", label: "카드 뒤집기", available: false, description: "카드를 뒤집어 짝을 맞춥니다." },
  { code: "word_rush", label: "단어 폭주", available: false, hidden: true, description: "90초 동안 테마 단어를 최대한 많이 입력합니다." },
  { code: "wrong_sentence", label: "틀린 문장 찾기", available: false, description: "틀린 부분을 찾아냅니다." },
  { code: "tikitaka", label: "티키타카", available: true, description: "빠르게 주고받는 대화에 반응합니다." },
  { code: "spelling", label: "맞춤법 게임", available: false, description: "올바른 맞춤법을 선택합니다." },
  { code: "listening_dictation", label: "듣기 받아쓰기", available: true, description: "음성을 듣고 들은 대로 받아적습니다." },
];

export const PRACTICE_DIFFICULTIES = [
  { code: "beginner", label: "초급자", description: "기본 단어와 간단한 생활 문장" },
  { code: "intermediate", label: "중급자", description: "일상 대화와 상황별 표현" },
  { code: "advanced", label: "고급자", description: "실제 회화, 뉘앙스와 자연스러운 말투" },
];

export const PRACTICE_ROUTES = {
  typing: {
    beginner: "/games/typing/beginner",
    intermediate: "/games/typing/intermediate",
    advanced: "/games/typing/advanced",
  },
  fill_blank: {
    beginner: "/games/fill-blank/beginner",
    intermediate: "/games/fill-blank/intermediate",
    advanced: "/games/fill-blank/advanced",
  },
  sentence_order: {
    beginner: "/games/sentence-order/beginner",
    intermediate: "/games/sentence-order/intermediate",
    advanced: "/games/sentence-order/advanced",
  },
  tikitaka: {
    beginner: "/games/tikitaka/beginner",
    intermediate: "/games/tikitaka/intermediate",
    advanced: "/games/tikitaka/advanced",
  },
  listening: {
    beginner: "/games/listening/beginner",
    intermediate: "/games/listening/intermediate",
    advanced: "/games/listening/advanced",
  },
  listening_dictation: {
    beginner: "/games/listening-dictation/beginner",
    intermediate: "/games/listening-dictation/intermediate",
    advanced: "/games/listening-dictation/advanced",
  },
  word_rush: {
    beginner: "/games/word-rush",
  },
};

export const VALID_DIFFICULTIES = ["beginner", "intermediate", "advanced"];
export const VALID_PRACTICE_GAMES = ["typing", "fill_blank", "sentence_order", "tikitaka", "listening", "listening_dictation"];
export const DEFAULT_PRACTICE_GAME = "typing";
export const TYPING_TOTAL_QUESTIONS = 10;
export const TYPING_MAX_SCORE = 1000;