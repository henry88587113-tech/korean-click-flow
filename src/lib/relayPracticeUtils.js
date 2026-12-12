// 릴레이 V2 클라이언트 미리보기 유틸리티.
// 서버 계약(base44/shared/relayPracticeContract.ts)과 동일한 배분 알고리즘을 구현하지만,
// 이 클라이언트 계산은 화면 미리보기용으로만 사용한다.
// 실제 문제 개수와 최종 검증은 반드시 서버(createRelayPracticePlan) 결과를 신뢰한다.

// 게임당 문제 수와 점수는 고정. 전체는 선택 게임 수에 비례.
export const RELAY_PER_GAME_QUESTIONS = 10;
export const RELAY_PER_GAME_MAX_SCORE = 100;
export const RELAY_MIN_GAMES = 2;
export const RELAY_MAX_GAMES = 5;
export const RELAY_POINTS_PER_CORRECT = 10;

// 이번 릴레이 지원 대상(9종). image_word_typing은 60초·단어당 2.5점 구조로 미지원.
// word_puzzle은 퍼즐판 1개(10단어·단어당 10점) 구조로 릴레이 공통 규칙과 호환된다.
export const RELAY_SUPPORTED_GAMES = [
  "typing",
  "fill_blank",
  "sentence_order",
  "tikitaka",
  "listening",
  "listening_dictation",
  "verb_typing",
  "wrong_sentence",
  "word_puzzle",
];

const SUPPORTED_SET = new Set(RELAY_SUPPORTED_GAMES);

/**
 * 선택한 각 게임마다 10문제씩 배분한다(미리보기용).
 * - 2개 → [10, 10] (총 20문제)
 * - 3개 → [10, 10, 10] (총 30문제)
 * - 4개 → [10, 10, 10, 10] (총 40문제)
 * - 5개 → [10, 10, 10, 10, 10] (총 50문제)
 * 각 게임 question_count=10, 게임당 최대 점수 100점.
 * 중복 game_type, 2개 미만/5개 초과, 미지원 game_type은 거부.
 * 반환: { ok: true, counts } | { ok: false, error }
 */
export function allocateRelayQuestionCounts(selectedGames) {
  if (!Array.isArray(selectedGames)) return { ok: false, error: "invalid_games" };

  const games = [];
  for (const g of selectedGames) {
    const s = String(g ?? "").toLowerCase();
    if (s.length === 0) return { ok: false, error: "invalid_games" };
    games.push(s);
  }
  if (games.length < RELAY_MIN_GAMES) return { ok: false, error: "min_games_required" };
  if (games.length > RELAY_MAX_GAMES) return { ok: false, error: "max_games_exceeded" };

  const seen = new Set();
  for (const g of games) {
    if (seen.has(g)) return { ok: false, error: "duplicate_game" };
    seen.add(g);
  }
  for (const g of games) {
    if (!SUPPORTED_SET.has(g)) return { ok: false, error: "unsupported_game" };
  }

  const counts = new Array(games.length).fill(RELAY_PER_GAME_QUESTIONS);
  return { ok: true, counts };
}

// 미리보기용 배분 결과 + 선택 게임 묶음. 서버 결과가 있으면 서버값을 우선 사용한다.
export function buildRelayPreview(selectedGames) {
  const result = allocateRelayQuestionCounts(selectedGames);
  if (!result.ok) return { ok: false, error: result.error };
  const games = selectedGames.map((g) => String(g).toLowerCase());
  const distribution = games.map((gameType, i) => ({
    game_type: gameType,
    question_count: result.counts[i],
  }));
  return {
    ok: true,
    total_questions: games.length * RELAY_PER_GAME_QUESTIONS,
    max_score: games.length * RELAY_PER_GAME_MAX_SCORE,
    distribution,
  };
}