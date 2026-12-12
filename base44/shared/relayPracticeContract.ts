// Relay V2 공통 서버 계약 — 단판·릴레이 공통 실행 구조의 단일 원본.
// 이 파일은 릴레이 문제 배분·점수·지원 게임의 단일 원본이다.

// 게임당 문제 수와 점수는 고정. 전체 문제 수 / 최대 점수는 선택 게임 수에 비례.
// - 선택 게임 수 × 10문제가 전체 문제 수
// - 선택 게임 수 × 100점이 전체 최대 점수
export const RELAY_PER_GAME_QUESTIONS = 10;
export const RELAY_PER_GAME_MAX_SCORE = 100;
export const RELAY_POINTS_PER_CORRECT = 10;
export const RELAY_MIN_GAMES = 2;
export const RELAY_MAX_GAMES = 5;

// 릴레이 지원 대상(10종). image_word_typing은 60초·단어당 2.5점 구조로 미지원.
// word_match는 10라운드·라운드당 10점(5/5 매칭) 구조로 릴레이 공통 규칙과 호환된다.
// word_puzzle은 퍼즐판 1개(10단어·단어당 10점) 구조로 릴레이 공통 규칙(correct×10, 최대 100)과 호환된다.
export const RELAY_SUPPORTED_GAMES = [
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
] as const;

export type RelayGameType = (typeof RELAY_SUPPORTED_GAMES)[number];

export type AllocationResult =
  | { ok: true; counts: number[] }
  | { ok: false; error: string };

/**
 * 선택한 각 게임마다 10문제씩 배분한다.
 * - 2개 → [10, 10] (총 20문제)
 * - 3개 → [10, 10, 10] (총 30문제)
 * - 4개 → [10, 10, 10, 10] (총 40문제)
 * - 5개 → [10, 10, 10, 10, 10] (총 50문제)
 * 각 게임 question_count=10, 게임당 최대 점수 100점.
 * 중복 game_type, 2개 미만/5개 초과, 미지원 game_type은 거부.
 */
export function allocateRelayQuestionCounts(selectedGames: unknown): AllocationResult {
  if (!Array.isArray(selectedGames)) return { ok: false, error: "invalid_games" };

  const games: string[] = [];
  for (const g of selectedGames) {
    const s = String(g ?? "").toLowerCase();
    if (s.length === 0) return { ok: false, error: "invalid_games" };
    games.push(s);
  }
  if (games.length < RELAY_MIN_GAMES) return { ok: false, error: "min_games_required" };
  if (games.length > RELAY_MAX_GAMES) return { ok: false, error: "max_games_exceeded" };

  const seen = new Set<string>();
  for (const g of games) {
    if (seen.has(g)) return { ok: false, error: "duplicate_game" };
    seen.add(g);
  }
  const supported = new Set<string>(RELAY_SUPPORTED_GAMES);
  for (const g of games) {
    if (!supported.has(g)) return { ok: false, error: "unsupported_game" };
  }

  const counts = new Array<number>(games.length).fill(RELAY_PER_GAME_QUESTIONS);
  return { ok: true, counts };
}