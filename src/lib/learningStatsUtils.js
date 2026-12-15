/**
 * 학습 통계 계산용 순수 함수 모듈.
 * React 상태와 Entity 호출을 하지 않습니다.
 * 모든 게임 타입의 LearningSession에 공통으로 적용됩니다.
 */

import { normalizeGameScore } from "../../base44/shared/scoringConfig";

export const GAME_TYPE_LABELS = {
  typing: "타이핑게임",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 배열",
  image_click: "이미지 클릭",
  listening: "듣기",
  card_flip: "카드 뒤집기",
  word_rush: "단어 러시",
  wrong_sentence: "틀린 문장 찾기",
  tikitaka: "티키타카",
  verb_typing: "동사 타이핑",
  spelling: "맞춤법",
  listening_dictation: "받아쓰기",
  sentence_transform: "문장 변신",
  word_match: "단어 매칭",
  word_puzzle: "낱말 퍼즐",
  topik_exam: "TOPIK 실전",
};

export const DIFFICULTY_LABELS = {
  beginner: "초급자",
  intermediate: "중급자",
  advanced: "고급자",
  intermediate_advanced: "중·고급",
  mixed: "혼합",
};

export const SESSION_MODE_LABELS = {
  single: "단판",
  relay: "릴레이",
};

function clampNonNegative(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function clampPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

export function formatNumberWithCommas(n) {
  const num = Math.round(clampNonNegative(n));
  return num.toLocaleString("ko-KR");
}

export function formatDuration(seconds) {
  const s = Math.round(clampNonNegative(seconds));
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}분 ${rem}초` : `${m}분`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  return remM > 0 ? `${h}시간 ${remM}분` : `${h}시간`;
}

export function formatDateTime(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${yyyy}.${mm}.${dd} ${hh}:${mi}`;
}

export function getGameTypeLabel(gameTypes) {
  if (!Array.isArray(gameTypes) || gameTypes.length === 0) return "학습게임";
  const first = GAME_TYPE_LABELS[gameTypes[0]];
  if (!first) return "학습게임";
  if (gameTypes.length === 1) return first;
  return `${first} 외 ${gameTypes.length - 1}개`;
}

export function getDifficultyLabel(difficulty) {
  return DIFFICULTY_LABELS[difficulty] ?? "기타";
}

export function getSessionModeLabel(mode) {
  return SESSION_MODE_LABELS[mode] ?? "학습";
}

/**
 * 중복 제거: 같은 client_learning_session_id를 가진 기록 중
 * completed 상태의 가장 빠른 created_date 기록 1개 사용.
 * client_learning_session_id가 없는 기록은 id 기준 개별 취급.
 */
export function dedupeLearningSessions(records) {
  if (!Array.isArray(records)) return [];
  const byClientId = new Map();
  const noClientId = [];

  for (const record of records) {
    const cid = record.client_learning_session_id;
    if (cid) {
      if (!byClientId.has(cid)) {
        byClientId.set(cid, []);
      }
      byClientId.get(cid).push(record);
    } else {
      noClientId.push(record);
    }
  }

  const result = [];
  for (const [, group] of byClientId) {
    const completed = group.filter((r) => r.completion_status === "completed");
    const pool = completed.length > 0 ? completed : group;
    pool.sort((a, b) => {
      const aDate = new Date(a.created_date || 0).getTime();
      const bDate = new Date(b.created_date || 0).getTime();
      return aDate - bDate;
    });
    result.push(pool[0]);
  }

  return [...result, ...noClientId];
}

/**
 * 완료된 기록만 필터링
 */
export function filterCompletedSessions(records) {
  if (!Array.isArray(records)) return [];
  return records.filter((r) => r.completion_status === "completed");
}

/**
 * 누적 통계 계산 (중복 제거 + 완료 필터링 후)
 */
export function computeLearningStats(rawRecords) {
  const deduped = dedupeLearningSessions(rawRecords);
  const completed = filterCompletedSessions(deduped);

  let totalLearningPoints = 0;
  let completedGames = 0;
  let totalQuestions = 0;
  let totalAnswered = 0;
  let totalCorrect = 0;
  let totalWrong = 0;
  let totalSkipped = 0;
  let totalActiveSeconds = 0;
  let verifiedRankingPoints = 0;
  let lastLearningAt = null;

  for (const session of completed) {
    // relay LearningSession은 여러 게임의 합계 점수를 ranking_points에 저장한다.
    // 단판 100점 체계 정규화(normalizeGameScore)를 relay 합계에 적용하면
    // /10 또는 100 상한으로 인해 실제 학습 점수가 과소 평가된다.
    // relay는 원본 ranking_points를 그대로 합산하고,
    // 단판(game_types 길이 1)은 기존 normalizeGameScore 정책을 유지한다.
    const isRelaySession =
      session.session_mode === "relay" ||
      (Array.isArray(session.game_types) && session.game_types.length > 1);
    totalLearningPoints += isRelaySession
      ? clampNonNegative(session.ranking_points)
      : normalizeGameScore(session.ranking_points, session.scoring_version, session.total_questions);

    const cg = Number(session.completed_games);
    completedGames += Number.isFinite(cg) && cg > 0 ? cg : 1;

    totalQuestions += clampNonNegative(session.total_questions);
    totalAnswered += clampNonNegative(session.answered_count);
    totalCorrect += clampNonNegative(session.correct_count);
    totalWrong += clampNonNegative(session.wrong_count);
    totalSkipped += clampNonNegative(session.skipped_count);
    totalActiveSeconds += clampNonNegative(session.active_duration_seconds);

    if (session.ranking_eligible === true) {
      verifiedRankingPoints += normalizeGameScore(session.ranking_points, session.scoring_version, session.total_questions);
    }

    const endedAt = session.ended_at;
    if (endedAt) {
      const d = new Date(endedAt).getTime();
      if (!isNaN(d) && (lastLearningAt === null || d > lastLearningAt)) {
        lastLearningAt = d;
      }
    }
  }

  const averageAccuracy =
    totalQuestions > 0 ? clampPercent((totalCorrect / totalQuestions) * 100) : 0;

  return {
    totalLearningPoints: Math.round(totalLearningPoints),
    completedGames,
    totalQuestions,
    totalAnswered,
    totalCorrect,
    totalWrong,
    totalSkipped,
    totalActiveSeconds: Math.round(totalActiveSeconds),
    averageAccuracy: Math.round(averageAccuracy * 10) / 10,
    verifiedRankingPoints: Math.round(verifiedRankingPoints),
    lastLearningAt: lastLearningAt ? new Date(lastLearningAt).toISOString() : null,
    sessionCount: completed.length,
  };
}

/**
 * 표시용 세션 목록 정렬 (ended_at 최신순)
 */
export function sortSessionsByEndedAtDesc(records) {
  if (!Array.isArray(records)) return [];
  return [...records].sort((a, b) => {
    const aDate = new Date(a.ended_at || a.created_date || 0).getTime();
    const bDate = new Date(b.ended_at || b.created_date || 0).getTime();
    return bDate - aDate;
  });
}

/**
 * 게임 한눈에 보기 카드용 공식 game_type 정규화.
 *
 * 말문클릭 공식 한국어 게임(카드 키):
 *   typing, fill_blank, sentence_order, card_flip, spelling,
 *   image_click, tikitaka, word_burst, listening, wrong_sentence, dictation
 *
 * 옛날 별칭 및 Entity enum 값을 공식 값으로 변환한다.
 * - typing_game / general_typing / verb_typing → typing
 * - sentence-order / sentenceorder → sentence_order
 * - fill-blank / fillblank → fill_blank
 * - card-flip / cardflip → card_flip
 * - spelling_game → spelling
 * - image-click / imageclick → image_click
 * - tikitaka_game → tikitaka
 * - word-burst / wordburst / word_rush(Entity enum) → word_burst
 * - listening_game → listening
 * - wrong-sentence / wrongsentence → wrong_sentence
 * - dictation_game / listening_dictation(Entity enum) → dictation
 *
 * 공식 값은 그대로 반환. 알 수 없는 값은 소문자 정규화된 원문 그대로 반환.
 * 화면 컴포넌트마다 별칭 조건문을 중복 작성하지 말고 이 함수만 사용한다.
 */
const GAME_TYPE_ALIASES = {
  // typing 계열
  typing_game: "typing",
  general_typing: "typing",
  // sentence_order 계열
  "sentence-order": "sentence_order",
  sentenceorder: "sentence_order",
  // fill_blank 계열
  "fill-blank": "fill_blank",
  fillblank: "fill_blank",
  // card_flip 계열
  "card-flip": "card_flip",
  cardflip: "card_flip",
  // spelling 계열
  spelling_game: "spelling",
  // image_click 계열
  "image-click": "image_click",
  imageclick: "image_click",
  // tikitaka 계열
  tikitaka_game: "tikitaka",
  // word_burst 계열 (Entity enum word_rush도 공식 word_burst로 정규화)
  "word-burst": "word_burst",
  wordburst: "word_burst",
  word_rush: "word_burst",
  // listening 계열
  listening_game: "listening",
  // wrong_sentence 계열
  "wrong-sentence": "wrong_sentence",
  wrongsentence: "wrong_sentence",
  // dictation 계열 (Entity enum listening_dictation도 공식 dictation으로 정규화)
  dictation_game: "dictation",
  listening_dictation: "dictation",
};

export function normalizeGameType(gameType) {
  if (!gameType) return "";
  const key = String(gameType).trim().toLowerCase();
  if (!key) return "";
  return GAME_TYPE_ALIASES[key] || key;
}

/**
 * 게임 한눈에 보기 카드용 공식 게임 이름 (한국어).
 * 새 게임은 이 목록에만 등록하면 카드에 자동 표시된다.
 * 영어 게임은 말문클릭 화면에 표시하지 않는다.
 */
export const GAME_OVERVIEW_LABELS = {
  typing: "타이핑게임",
  fill_blank: "빈칸 채우기",
  sentence_order: "문장 나열",
  card_flip: "카드 뒤집기",
  spelling: "스펠링게임",
  image_click: "이미지 클릭",
  tikitaka: "티키타카",
  word_burst: "단어 폭주",
  listening: "듣게임",
  wrong_sentence: "틀린 문장 찾기",
  dictation: "듣기 받아쓰기",
  verb_typing: "동사 타이핑",
  image_word_typing: "이미지 단어 찾기",
  sentence_transform: "문장 변신",
  word_match: "단어 매칭",
  word_puzzle: "낱말 퍼즐",
  topik_exam: "TOPIK 실전",
};

// 랭킹·학습 이력 화면용 공식 게임 이름 — word_match도 동일 체계로 표시된다.

/**
 * 게임 한눈에 보기 카드용 게임별 집산.
 *
 * 처리 순서:
 * 1. dedupeLearningSessions (중복 client_learning_session_id 제거)
 * 2. filterCompletedSessions (미완료·중단 제거)
 * 3. 단일 게임 세션(game_types 길이 1)만 해당 게임에 귀속.
 *    릴레이(2+ 게임) 세션은 점수가 합계이므로 특정 카드에 귀속하지 않는다.
 * 4. game_types[0]을 normalizeGameType으로 공식 값으로 변환.
 *
 * 반환: { [gameType]: { gameType, gameName, latestScore, latestAccuracy,
 *   playCount, latestLevel, latestCompletedAt, growthStatus, hasHistory } }
 *  - latestScore: 가장 최근 완료 기록의 ranking_points (랭킹 최고점과 별개)
 *  - latestAccuracy: 가장 최근 완료 기록의 accuracy_percent
 *  - playCount: 해당 게임의 모든 난이도 정상 완료 시도 전체 개수
 *  - latestLevel: 가장 최근 기록의 difficulty (beginner/intermediate/advanced)
 *  - latestCompletedAt: 가장 최근 완료 기록의 ended_at (ISO 문자열, 화면에서 timezone 변환)
 *  - growthStatus: "상승" | "유지" | "하락" | "기록 축적 중"
 *  - hasHistory: 항상 true (맵에 존재한다는 것 자체가 기록이 있음)
 *
 * ranking_eligible / achievement_eligible을 표시 조건으로 사용하지 않는다.
 * 유효한 일반 연습 기록은 랭킹 대상이 아니더라도 요약 카드에 표시될 수 있다.
 * 관리자·게스트 기록은 LearningSession RLS가 소유자 기록만 반환하고
 * 게스트는 LearningSession에 저장하지 않으므로 암묵적으로 제외된다.
 */
export function computeGameOverview(rawRecords) {
  const deduped = dedupeLearningSessions(rawRecords);
  const completed = filterCompletedSessions(deduped);

  const byGame = new Map();
  for (const session of completed) {
    if (!Array.isArray(session.game_types) || session.game_types.length !== 1) continue;
    const game = normalizeGameType(session.game_types[0]);
    if (!game) continue;
    if (!byGame.has(game)) byGame.set(game, []);
    byGame.get(game).push(session);
  }

  const overview = {};
  for (const [game, list] of byGame) {
    const sorted = [...list].sort((a, b) => {
      const aDate = new Date(a.ended_at || a.created_date || 0).getTime();
      const bDate = new Date(b.ended_at || b.created_date || 0).getTime();
      return bDate - aDate;
    });
    const recent = sorted[0];
    const recentScore = Math.round(normalizeGameScore(recent.ranking_points, recent.scoring_version, recent.total_questions));
    const recentAccuracy = Math.round(clampPercent(recent.accuracy_percent) * 10) / 10;
    const playCount = sorted.length;
    const latestLevel = recent.difficulty || "";
    const latestCompletedAt = recent.ended_at || null;

    let growthStatus = "기록 축적 중";
    if (playCount >= 3) {
      const recent3 = sorted.slice(0, 3);
      const rest = sorted.slice(3);
      if (rest.length > 0) {
        const recentAvg =
          recent3.reduce((sum, r) => sum + normalizeGameScore(r.ranking_points, r.scoring_version, r.total_questions), 0) / 3;
        const restAvg =
          rest.reduce((sum, r) => sum + normalizeGameScore(r.ranking_points, r.scoring_version, r.total_questions), 0) / rest.length;
        if (recentAvg > restAvg) growthStatus = "상승";
        else if (recentAvg < restAvg) growthStatus = "하락";
        else growthStatus = "유지";
      }
    }

    overview[game] = {
      gameType: game,
      gameName: GAME_OVERVIEW_LABELS[game] || game,
      recentScore,
      recentAccuracy,
      playCount,
      latestLevel,
      latestCompletedAt,
      growthStatus,
      hasHistory: true,
    };
  }

  return overview;
}