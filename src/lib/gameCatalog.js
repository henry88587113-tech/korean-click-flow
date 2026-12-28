/**
 * 게임 학습 페이지용 게임 카탈로그 (공개 메타데이터 단일 소스).
 *
 * - status: "available" → 지금 바로 학습 가능 (라우트 존재)
 * - status: "comingSoon" → 곧 추가될 게임 (준비 중)
 *
 * levels: 해당 게임이 지원하는 실제 난이도(beginner/intermediate/advanced).
 * areas: 학습 영역 태그(게임 학습 페이지 필터에 사용).
 *
 * LEVEL_FILTERS / AREA_FILTERS는 "이용 가능한 게임"에만 존재하는 값으로 파생됩니다.
 * (빈 결과를 내는 필터는 표시하지 않기 위함입니다.)
 */
import {
  Keyboard,
  Languages,
  FormInput,
  AlignLeft,
  Layers,
  SpellCheck,
  MousePointerClick,
  Repeat,
  Zap,
  Headphones,
  PenLine,
  Image as ImageIcon,
  SearchCheck,
  MessageCircleQuestion,
  Link2,
  ArrowLeftRight,
  Puzzle,
  Hash,
  ClipboardCheck,
  Shield,
} from "lucide-react";

import { LEVEL_LABELS, getLevelLabel } from "@/lib/levelLabels";

export { LEVEL_LABELS };

// 학습 영역 라벨 (표시 순서 기준)
export const AREA_LABELS = ["단어", "문장", "문법", "듣기", "말하기"];

export const GAME_CATALOG = [
  {
    code: "typing",
    name: "타이핑 게임",
    Icon: Keyboard,
    description: "한국어 단어와 문장을 직접 입력하며 철자와 표현을 익힙니다.",
    areas: ["단어", "문장"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/typing",
  },
  {
    code: "verb_typing",
    name: "동사 타이핑",
    Icon: Languages,
    description: "영어 뜻을 보고 알맞은 한국어 동사를 직접 입력하며 기본형과 활용 표현을 익힙니다.",
    areas: ["단어", "문법"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/start/verb_typing",
  },
  {
    code: "fill_blank",
    name: "빈칸 채우기",
    Icon: FormInput,
    description: "상황과 문맥에 맞는 단어를 선택해 자연스러운 문장을 완성합니다.",
    areas: ["문법", "문장"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/fill-blank",
  },
  {
    code: "sentence_order",
    name: "문장 나열",
    Icon: AlignLeft,
    description: "섞인 문장 조각을 올바른 순서로 배열해 완전한 문장을 만듭니다.",
    areas: ["문장", "말하기"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/sentence-order",
  },
  {
    code: "wrong_sentence",
    name: "맞는 문장·틀린 문장 찾기",
    Icon: SearchCheck,
    description: "매 문제마다 맞는 문장 또는 틀린 문장을 찾아 문법과 문맥 판단력을 기릅니다.",
    areas: ["문법", "문장"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/wrong-sentence/intermediate",
  },
  {
    code: "card_flip",
    name: "카드 뒤집기",
    Icon: Layers,
    description: "카드를 뒤집어 짝을 지으며 단어와 이미지를 연결합니다.",
    areas: ["단어"],
    levels: ["beginner"],
    estMinutes: 4,
    available: false,
    status: "comingSoon",
  },
  {
    code: "spelling",
    name: "맞춤법 게임",
    Icon: SpellCheck,
    description: "올바른 맞춤법을 선택해 정확한 표현을 익힙니다.",
    areas: ["문법"],
    levels: ["intermediate"],
    estMinutes: 5,
    available: false,
    status: "comingSoon",
  },
  {
    code: "image_click",
    name: "이미지 클릭",
    Icon: MousePointerClick,
    description: "들려주는 단어에 맞는 이미지를 선택합니다.",
    areas: ["단어", "듣기"],
    levels: ["beginner"],
    estMinutes: 4,
    available: false,
    status: "comingSoon",
  },
  {
    code: "tikitaka",
    name: "티키타카",
    Icon: Repeat,
    description: "가: 질문 / 나: ___ 대화에서 알맞은 답을 선택하며 자연스러운 한국어 표현을 익힙니다.",
    areas: ["말하기"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 4,
    available: true,
    status: "available",
    to: "/games/tikitaka",
  },
  {
    code: "word_rush",
    name: "단어 폭주",
    Icon: Zap,
    description: "90초 동안 테마에 맞는 한국어 단어를 최대한 많이 입력하며 집중력을 기릅니다.",
    areas: ["단어"],
    levels: ["beginner"],
    estMinutes: 3,
    available: false,
    status: "dormant",
    hidden: true,
    to: "/games/start/word_rush",
  },
  {
    code: "listening",
    name: "듣기 게임",
    Icon: Headphones,
    description: "음성을 듣고 올바른 답을 입력하며 청해력을 기릅니다.",
    areas: ["듣기"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/listening",
  },
  {
    code: "listening_dictation",
    name: "듣기 받아쓰기",
    Icon: PenLine,
    description: "음성을 듣고 들은 대로 직접 입력하며 정확한 표기와 청해력을 기릅니다.",
    areas: ["듣기"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/listening-dictation",
  },
  {
    code: "image_word_typing",
    name: "이미지 단어 찾기",
    Icon: ImageIcon,
    description: "사진을 보고 해당 단어를 직접 입력해 찾으며 시각 자료와 어휘를 연결합니다.",
    areas: ["단어"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/image-word-typing",
  },
  {
    code: "initial_consonant_ai",
    name: "초성 AI 스무고개",
    Icon: MessageCircleQuestion,
    description:
      "초성을 보고 정답을 추리하세요. 모르면 AI에게 한국어로 질문하며 정답을 찾아보는 게임입니다.",
    areas: ["단어", "말하기"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    route: "/games/pilot/initial-consonant-ai",
    pilot: true,
    recommendedLevelText: "초급자 · 중·고급자",
  },
  {
    code: "sentence_transform",
    name: "문장 변신",
    Icon: ArrowLeftRight,
    description:
      "문장을 듣고 현재·과거·미래·'안'·'못' 형태로 바꾸며 한국어 문법 활용을 익히는 듣기 문법 게임입니다.",
    areas: ["문법", "듣기"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/sentence-transform",
    route: "/games/sentence-transform",
    // 실제 게임 난이도는 beginner / intermediate_advanced 두 선택.
    // combined 난이도 게임 기존 패턴(initial_consonant_ai 등)과 동일하게
    // 필터용 levels는 유지하고 표시 텍스트는 recommendedLevelText로 제공한다.
    recommendedLevelText: "초급 · 중·고급",
  },
  {
    code: "word_match",
    name: "단어 매칭",
    Icon: Puzzle,
    description:
      "영어 표현과 뜻이 맞는 한국어 카드를 연결하며 어휘를 자연스럽게 익히는 매칭 게임입니다.",
    areas: ["단어"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/word-match",
    route: "/games/word-match",
    // 실제 게임 난이도는 beginner / intermediate_advanced 두 선택.
    recommendedLevelText: "초급 · 중·고급",
  },
  {
    code: "word_puzzle",
    name: "낱말 퍼즐",
    Icon: Hash,
    description:
      "십자 퍼즐판에서 가로·세로 번호와 힌트를 보고 한국어 단어를 완성하는 낱말 퍼즐 게임입니다.",
    areas: ["단어"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 5,
    available: true,
    status: "available",
    to: "/games/word-puzzle",
    route: "/games/word-puzzle",
    recommendedLevelText: "초급 · 중급 · 고급",
  },
  {
    code: "word_defense",
    name: "몬스터 단어 막기",
    Icon: Shield,
    description:
      "몬스터가 머리에 쓴 한국어 문장의 시제(과거·현재·미래)와 영어 낱말의 뜻을 3색 대포로 막아 집을 지키는 타워 디펜스 단어 게임입니다.",
    areas: ["단어", "문법"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 4,
    available: true,
    status: "available",
    to: "/games/word-defense",
    route: "/games/word-defense",
    badge: "NEW",
    recommendedLevelText: "초급 · 중급 · 고급",
  },
  {
    code: "lingo_match",
    name: "링고 매치",
    Icon: Puzzle,
    description:
      "그림과 한국어·영어 단어를 두 번 이하로 꺾이는 선으로 이어 지우는 타일 연결 단어 퍼즐입니다. 한국어·영어·한·영 모드, 4×4·6×4·6×6 판, L1·L2·L3 학습 모드를 고를 수 있습니다.",
    areas: ["단어"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 3,
    available: true,
    status: "available",
    to: "/games/lingo-match",
    route: "/games/lingo-match",
    badge: "NEW",
    recommendedLevelText: "초급 · 중급 · 고급",
  },
  {
    code: "word_rain",
    name: "링고 클릭: 워드 레인",
    Icon: Layers,
    description:
      "위에서 천천히 내려오는 영단어(또는 한국어 단어)를 타이핑하거나 말해서 맞히는 낙하 단어 게임입니다. 20단어를 끝내면 스테이지 클리어!",
    areas: ["단어", "듣기"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 3,
    available: true,
    status: "available",
    to: "/games/word-rain",
    route: "/games/word-rain",
    badge: "NEW",
    recommendedLevelText: "초급 · 중급 · 고급",
  },
  {
    code: "topik_exam",
    name: "TOPIK 실전 게임",
    Icon: ClipboardCheck,
    description:
      "실제 TOPIK 읽기 유형(어휘·문법, 빈칸, 순서 배열, 중심 생각, 내용 일치)을 10문제로 풀어 보는 실전 게임입니다. 급수를 고르고 타이머 안에서 풀면 해설과 오답 복습까지 이어집니다.",
    areas: ["단어", "문법", "문장"],
    levels: ["beginner", "intermediate", "advanced"],
    estMinutes: 8,
    available: true,
    status: "available",
    to: "/topik-game",
    route: "/topik-game",
    badge: "TOPIK I · II",
    recommendedLevelText: "초급 · 중·고급",
  },
  {
    code: "sentence_chain_ai",
    name: "문장 연결 AI",
    Icon: Link2,
    description:
      "AI와 짧은 한국어 문장 조각을 번갈아 이어 하나의 자연스러운 긴 문장을 완성하는 게임입니다. 중급은 자유 연결, 고급은 연결어 논리 관계를 맞춰 이어가요.",
    areas: ["문장", "말하기"],
    levels: ["intermediate", "advanced"],
    estMinutes: 6,
    available: true,
    status: "available",
    route: "/games/pilot/sentence-chain-ai",
    pilot: true,
    recommendedLevelText: "중·고급자",
  },
];

export const AVAILABLE_GAMES = GAME_CATALOG.filter((g) => g.available && !g.hidden);
export const COMING_GAMES = GAME_CATALOG.filter((g) => !g.available && !g.hidden);

// 이용 가능한 게임에만 존재하는 수준/영역만 필터에 노출
const LEVEL_ORDER = ["beginner", "intermediate", "advanced"];
const availableLevelCodes = LEVEL_ORDER.filter((c) =>
  AVAILABLE_GAMES.some((g) => g.levels.includes(c))
);
const availableAreaSet = new Set(AVAILABLE_GAMES.flatMap((g) => g.areas));

export const LEVEL_FILTERS = ["전체", ...availableLevelCodes.map((c) => LEVEL_LABELS[c])];
export const AREA_FILTERS = ["전체", ...AREA_LABELS.filter((a) => availableAreaSet.has(a))];

export function levelLabel(code) {
  return getLevelLabel(code);
}

export function recommendedLevelLabel(levels) {
  if (!levels || levels.length === 0) return "준비 중";
  const sorted = [...levels].sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b));
  return sorted.map(levelLabel).join(" · ");
}