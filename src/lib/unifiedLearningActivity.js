/**
 * 게임 LearningSession + 듣기 ListenRepeatLearningSession 통합 조회/집계 (읽기 전용, 순수 함수).
 *
 * 원칙:
 * - 두 원본 엔티티의 스키마·데이터를 변경하지 않는다(조회 후 파생 행만 생성).
 * - 소스는 `game` / `listen` 으로 항상 구분하며, 게임 지표(정확도·점수)와
 *   듣기 지표(학습시간·재생수)를 절대 섞지 않는다.
 * - 날짜 키는 전부 Asia/Seoul(KST) 기준. 서버 dateBucket은 UTC 일자로 버킷되므로
 *   날짜 집계에 사용하지 않고, 세션 시각(ended_at 우선)을 KST로 변환해 계산한다.
 * - 중복 집계 방지: 게임은 client_learning_session_id(기존 dedupeSessions),
 *   듣기는 엔티티 id 로 1차 키를 만든다(game:<id> / listen:<id>).
 * - 듣기 집계 기준은 기존 getAdminListenRepeatAnalytics와 동일하게 맞춘다:
 *   · 학습시간 = listened_seconds 합(상한 없음)
 *   · 학습 세션/학습 회원 = sentence_play_count > 0 ("실제로 들은" 세션)
 *   · 세션은 마지막 활동 시각(ended_at) 하루에 전액 귀속
 */
import { toDateKey, dedupeSessions, getValidTimezone } from "@/lib/achievementStats";
import {
  getValidDurationSeconds,
  sessionDateKey,
  shiftDaysKey,
} from "@/lib/learningActivityStats";
import { effectiveOwnerId } from "@/lib/ownerId";
import { normalizeGameType, GAME_OVERVIEW_LABELS } from "@/lib/learningStatsUtils";
import { SOURCE_TEXTBOOK, SOURCE_EXAM } from "@/lib/adminExtraLearningSources";

export const UNIFIED_TIMEZONE = "Asia/Seoul";
export const SOURCE_GAME = "game";
export const SOURCE_LISTEN = "listen";

export const SOURCE_FILTER_OPTIONS = [
  { value: "all", label: "전체" },
  { value: SOURCE_GAME, label: "게임 학습" },
  { value: SOURCE_LISTEN, label: "듣고 따라 말하기" },
];

export function sourceLabel(source) {
  if (source === SOURCE_GAME) return "게임 학습";
  if (source === SOURCE_LISTEN) return "듣고 따라 말하기";
  return "전체";
}

/** 듣기 세션에서 실제로 들은 세션인지(기존 듣기 분석과 동일 규칙). */
export function isListenStudied(session) {
  return (Number(session?.sentence_play_count) || 0) > 0;
}

/** ISO → KST dateKey(YYYY-MM-DD). */
export function kstDayKey(value, timezone = UNIFIED_TIMEZONE) {
  return toDateKey(value || "", getValidTimezone(timezone));
}

/** 오늘(KST) dateKey. */
export function kstTodayKey(now = new Date(), timezone = UNIFIED_TIMEZONE) {
  return toDateKey(now.toISOString(), getValidTimezone(timezone));
}

/** KST 기준 n일 전 00:00 → ISO 문자열(서버 기간 조회 경계). */
export function kstWindowStartIso(days, now = new Date(), timezone = UNIFIED_TIMEZONE) {
  const todayKey = kstTodayKey(now, timezone);
  const startKey = shiftDaysKey(todayKey, -(Math.max(1, Number(days) || 1) - 1));
  return new Date(`${startKey}T00:00:00+09:00`).toISOString();
}

/** 게임 세션 → 통합 행. */
export function toGameActivityRow(session, timezone = UNIFIED_TIMEZONE) {
  if (!session?.id) return null;
  const seconds = getValidDurationSeconds(session) || 0;
  const endedAt = session.ended_at || session.started_at || session.created_date || "";
  const accuracy = Number(session.accuracy_percent);
  return {
    key: `${SOURCE_GAME}:${session.id}`,
    id: session.id,
    source: SOURCE_GAME,
    ownerUserId: effectiveOwnerId(session) || "",
    dateKey: sessionDateKey(session, timezone),
    startedAt: session.started_at || endedAt,
    endedAt,
    seconds,
    questions: Number(session.total_questions) || 0,
    correct: Number(session.correct_count) || 0,
    accuracyPercent: Number.isFinite(accuracy) ? accuracy : null,
    gameTypes: Array.isArray(session.game_types) ? session.game_types : [],
    sessionMode: session.session_mode || "",
    difficulty: session.difficulty || "",
    bookId: "",
    bookTitle: "",
    pageNumbers: [],
    playCount: 0,
    sourceType: "",
  };
}

/** 듣기 세션 → 통합 행. */
export function toListenActivityRow(session, timezone = UNIFIED_TIMEZONE) {
  if (!session?.id) return null;
  const endedAt = session.ended_at || session.started_at || session.created_date || "";
  const pages = Array.isArray(session.page_numbers) ? session.page_numbers : [];
  return {
    key: `${SOURCE_LISTEN}:${session.id}`,
    id: session.id,
    source: SOURCE_LISTEN,
    ownerUserId: session.owner_user_id || effectiveOwnerId(session) || "",
    dateKey: kstDayKey(endedAt, timezone),
    startedAt: session.started_at || endedAt,
    endedAt,
    seconds: Number(session.listened_seconds) || 0,
    questions: 0,
    correct: 0,
    accuracyPercent: null,
    gameTypes: [],
    sessionMode: "",
    difficulty: "",
    bookId: session.book_id || "",
    bookTitle: session.book_title || session.textbook_title || "",
    pageNumbers: pages,
    playCount: Number(session.sentence_play_count) || 0,
    sourceType: session.source_type || "",
  };
}

/** 두 소스를 합쳐 종료시각 내림차순 통합 행 목록 생성(중복 키 제거). */
export function buildUnifiedActivity({
  gameSessions = [],
  listenSessions = [],
  timezone = UNIFIED_TIMEZONE,
} = {}) {
  const rows = [];
  const seen = new Set();
  const push = (row) => {
    if (!row?.key || seen.has(row.key)) return;
    seen.add(row.key);
    rows.push(row);
  };
  for (const s of dedupeSessions(gameSessions || [])) push(toGameActivityRow(s, timezone));
  for (const s of listenSessions || []) push(toListenActivityRow(s, timezone));
  rows.sort((a, b) => new Date(b.endedAt || 0).getTime() - new Date(a.endedAt || 0).getTime());
  return rows;
}

/** 소스 필터. */
export function filterRowsBySource(rows, source) {
  if (!source || source === "all") return rows || [];
  return (rows || []).filter((r) => r.source === source);
}

/** KST 날짜 범위 필터(from/to dateKey 포함). */
export function filterRowsByDateRange(rows, from, to) {
  return (rows || []).filter((r) => {
    if (!r?.dateKey) return false;
    if (from && r.dateKey < from) return false;
    if (to && r.dateKey > to) return false;
    return true;
  });
}

/** 기간(currentStart~currentEnd) 내 행만. */
export function rowsInPeriod(rows, period) {
  if (!period) return rows || [];
  return (rows || []).filter(
    (r) => r?.dateKey && r.dateKey >= period.currentStart && r.dateKey <= period.currentEnd
  );
}

/**
 * 통합 요약: 전체/게임/듣기 학습 회원(중복 제외), 각 학습시간, 세션 수, 최근 활동.
 * - 학습 회원: 세션이 1건 이상 있는 고유 사용자(듣기는 sentence_play_count > 0).
 * - 학습시간: 게임 active_duration_seconds 합 + 듣기 listened_seconds 합.
 */
export function summarizeUnifiedActivity(rows, options = {}) {
  const {
    recentDays = 7,
    now = new Date(),
    timezone = UNIFIED_TIMEZONE,
    extraRows = [],
  } = options;
  const tz = getValidTimezone(timezone);
  const cutoff = shiftDaysKey(toDateKey(now.toISOString(), tz), -(recentDays - 1));

  const totalMembers = new Set();
  const gameMembers = new Set();
  const listenMembers = new Set();
  const textbookMembers = new Set();
  const examMembers = new Set();
  const recentMembers = new Set();
  let gameSeconds = 0;
  let listenSeconds = 0;
  let gameSessions = 0;
  let listenSessions = 0;
  let listenAllSessions = 0;
  let listenPlays = 0;

  for (const r of rows || []) {
    const uid = r.ownerUserId;
    if (r.source === SOURCE_GAME) {
      gameSeconds += r.seconds;
      gameSessions += 1;
      if (uid) {
        totalMembers.add(uid);
        gameMembers.add(uid);
      }
    } else {
      listenSeconds += r.seconds;
      listenPlays += r.playCount;
      listenAllSessions += 1;
      if (isListenStudied({ sentence_play_count: r.playCount })) {
        listenSessions += 1;
        if (uid) {
          totalMembers.add(uid);
          listenMembers.add(uid);
        }
      }
    }
    if (uid && r.dateKey && r.dateKey >= cutoff) recentMembers.add(uid);
  }

  // 추가 소스(일반교재 읽기 / 시험·레벨테스트) — 별도 항목으로만 더한다.
  // 전체 학습 회원만 4종 합집합으로 계산하고, 기존 게임·듣기 시간/세션 정의는 유지한다.
  let textbookSeconds = 0;
  let textbookSessions = 0;
  let examSessions = 0;
  let examLevelTestCount = 0;
  let examScoreSum = 0;
  let examScoreCount = 0;
  for (const r of extraRows || []) {
    const uid = r?.ownerUserId;
    if (r?.source === SOURCE_TEXTBOOK) {
      textbookSeconds += r.seconds || 0;
      if ((r.seconds || 0) > 0) textbookSessions += 1;
      if (uid) {
        totalMembers.add(uid);
        textbookMembers.add(uid);
      }
    } else if (r?.source === SOURCE_EXAM) {
      examSessions += 1;
      if (r.isLevelTest) examLevelTestCount += 1;
      if (uid) {
        totalMembers.add(uid);
        examMembers.add(uid);
      }
      if (r.score != null) {
        examScoreSum += r.score;
        examScoreCount += 1;
      }
    } else {
      continue;
    }
    if (uid && r.dateKey && r.dateKey >= cutoff) recentMembers.add(uid);
  }

  return {
    totalMembers: totalMembers.size,
    gameMembers: gameMembers.size,
    listenMembers: listenMembers.size,
    textbookMembers: textbookMembers.size,
    examMembers: examMembers.size,
    textbookSeconds,
    textbookSessions,
    examSessions,
    examLevelTestCount,
    // 시험 점수는 게임 정확도/점수와 합산하지 않고 평균만 별도 제공한다.
    examAvgScore: examScoreCount ? Math.round((examScoreSum / examScoreCount) * 10) / 10 : null,
    recentMembers: recentMembers.size,
    recentDays,
    gameSeconds,
    listenSeconds,
    totalSeconds: gameSeconds + listenSeconds,
    gameSessions,
    // 듣기 세션 수는 "실제 재생(재생 1회 이상)" 기준이며, 전체 듣기 세션을 함께 제공한다.
    listenSessions,
    listenAllSessions,
    listenZeroPlaySessions: listenAllSessions - listenSessions,
    totalSessions: gameSessions + listenSessions,
    listenPlays,
  };
}

/**
 * 듣기 학습 증가(직전 동일 길이 기간 대비). 듣기 지표만 사용한다.
 */
export function compareListenActivity(rows, period, timezone = UNIFIED_TIMEZONE) {
  if (!period) return null;
  const listenRows = (rows || []).filter((r) => r.source === SOURCE_LISTEN);
  const current = listenRows.filter(
    (r) => r.dateKey >= period.currentStart && r.dateKey <= period.currentEnd
  );
  const previous = listenRows.filter(
    (r) => r.dateKey >= period.prevStart && r.dateKey <= period.prevEnd
  );
  const sum = (list) => list.reduce((a, r) => a + r.seconds, 0);
  const currentSeconds = sum(current);
  const prevSeconds = sum(previous);
  const isNew = prevSeconds === 0 && currentSeconds > 0;
  const rate = prevSeconds > 0 ? (currentSeconds - prevSeconds) / prevSeconds : null;
  return {
    currentSeconds,
    prevSeconds,
    currentSessions: current.filter((r) => r.playCount > 0).length,
    prevSessions: previous.filter((r) => r.playCount > 0).length,
    currentMembers: new Set(current.filter((r) => r.playCount > 0).map((r) => r.ownerUserId).filter(Boolean)).size,
    prevMembers: new Set(previous.filter((r) => r.playCount > 0).map((r) => r.ownerUserId).filter(Boolean)).size,
    currentPlays: current.reduce((a, r) => a + r.playCount, 0),
    prevPlays: previous.reduce((a, r) => a + r.playCount, 0),
    rate,
    isNew,
  };
}

/**
 * 학생별 통합 활동 행(학습 활동 분석 표).
 * 게임 정확도/문제 수는 게임 세션에서만 계산한다(듣기와 혼합 금지).
 */
export function buildUnifiedStudentRows(rows, options = {}) {
  const {
    userInfoMap = {},
    timezone = UNIFIED_TIMEZONE,
    now = new Date(),
    extraRows = [],
  } = options;
  const tz = getValidTimezone(timezone);
  const todayKey = toDateKey(now.toISOString(), tz);
  const cutoff7 = shiftDaysKey(todayKey, -6);
  const cutoff30 = shiftDaysKey(todayKey, -29);
  const byUser = new Map();

  const ensureUser = (uid) => {
    if (!byUser.has(uid)) {
      byUser.set(uid, {
        userId: uid,
        gameSeconds: 0,
        listenSeconds: 0,
        textbookSeconds: 0,
        totalSeconds: 0,
        gameSessions: 0,
        listenSessions: 0,
        listenPlays: 0,
        textbookSessions: 0,
        examCount: 0,
        examScoreSum: 0,
        examScoreCount: 0,
        totalQuestions: 0,
        totalCorrect: 0,
        singleCount: 0,
        relayCount: 0,
        time7Seconds: 0,
        time30Seconds: 0,
        lastKey: "",
        lastEndedMs: 0,
        gameCounts: new Map(),
        listenBooks: new Set(),
      });
    }
    return byUser.get(uid);
  };

  for (const r of rows || []) {
    const uid = r.ownerUserId;
    if (!uid) continue;
    const a = ensureUser(uid);
    a.totalSeconds += r.seconds;
    if (r.dateKey) {
      if (!a.lastKey || r.dateKey > a.lastKey) a.lastKey = r.dateKey;
      if (r.dateKey >= cutoff7) a.time7Seconds += r.seconds;
      if (r.dateKey >= cutoff30) a.time30Seconds += r.seconds;
    }
    const endedMs = new Date(r.endedAt || 0).getTime();
    if (!isNaN(endedMs) && endedMs > a.lastEndedMs) a.lastEndedMs = endedMs;

    if (r.source === SOURCE_GAME) {
      a.gameSeconds += r.seconds;
      a.gameSessions += 1;
      a.totalQuestions += r.questions;
      a.totalCorrect += r.correct;
      if (r.sessionMode === "single") a.singleCount += 1;
      else if (r.sessionMode === "relay") a.relayCount += 1;
      for (const g of r.gameTypes || []) {
        const n = normalizeGameType(g);
        if (n) a.gameCounts.set(n, (a.gameCounts.get(n) || 0) + 1);
      }
    } else {
      a.listenSeconds += r.seconds;
      a.listenPlays += r.playCount;
      if (r.playCount > 0) a.listenSessions += 1;
      if (r.bookTitle) a.listenBooks.add(r.bookTitle);
    }
  }

  // 추가 소스(일반교재 읽기 / 시험·레벨테스트):
  // 교재·시험 시간은 별도 항목으로만 더하고(기존 게임·듣기 시간 정의 유지),
  // '최근 학습일'은 네 가지 학습 중 가장 최근 실제 활동 시각으로 계산한다.
  for (const r of extraRows || []) {
    const uid = r?.ownerUserId;
    if (!uid) continue;
    const a = ensureUser(uid);
    if (r.dateKey && (!a.lastKey || r.dateKey > a.lastKey)) a.lastKey = r.dateKey;
    const atMs = new Date(r.atIso || 0).getTime();
    if (!isNaN(atMs) && atMs > a.lastEndedMs) a.lastEndedMs = atMs;

    if (r.source === SOURCE_TEXTBOOK) {
      a.textbookSeconds += r.seconds || 0;
      if ((r.seconds || 0) > 0) a.textbookSessions += 1;
    } else if (r.source === SOURCE_EXAM) {
      a.examCount += 1;
      if (r.score != null) {
        a.examScoreSum += r.score;
        a.examScoreCount += 1;
      }
    }
  }

  const out = [];
  for (const a of byUser.values()) {
    let topGame = "";
    let topCount = 0;
    for (const [g, c] of a.gameCounts) {
      if (c > topCount) {
        topCount = c;
        topGame = g;
      }
    }
    const info = userInfoMap[a.userId] || {};
    out.push({
      userId: a.userId,
      nickname: info.nickname || info.full_name || "(닉네임 없음)",
      email: info.email || "",
      country_code: info.country_code || "",
      recentLearningKey: a.lastKey,
      recentLearningAt: a.lastEndedMs ? new Date(a.lastEndedMs).toISOString() : null,
      sessionCount: a.gameSessions + a.listenSessions,
      totalQuestions: a.totalQuestions,
      totalSeconds: a.totalSeconds,
      avgAccuracy:
        a.totalQuestions > 0
          ? Math.round((a.totalCorrect / a.totalQuestions) * 100 * 10) / 10
          : 0,
      singleCount: a.singleCount,
      relayCount: a.relayCount,
      topGame,
      topGameLabel: topGame ? GAME_OVERVIEW_LABELS[topGame] || topGame : "기록 없음",
      time7Seconds: a.time7Seconds,
      time30Seconds: a.time30Seconds,
      gameSeconds: a.gameSeconds,
      listenSeconds: a.listenSeconds,
      gameSessions: a.gameSessions,
      listenSessions: a.listenSessions,
      listenPlays: a.listenPlays,
      // 추가 소스 — 별도 항목(기존 게임·듣기 지표와 합산하지 않음)
      textbookSeconds: a.textbookSeconds,
      textbookSessions: a.textbookSessions,
      examCount: a.examCount,
      examAvgScore: a.examScoreCount
        ? Math.round((a.examScoreSum / a.examScoreCount) * 10) / 10
        : null,
      listenBooks: [...a.listenBooks],
    });
  }
  return out;
}

/** 활동 분석 요약(오늘/이번주/이번달 학습 인원·시간, 게임 정확도). */
export function computeUnifiedActivitySummary(rows, timezone = UNIFIED_TIMEZONE, now = new Date()) {
  const tz = getValidTimezone(timezone);
  const todayKey = toDateKey(now.toISOString(), tz);
  const weekStart = shiftDaysKey(todayKey, -6);
  const monthStart = shiftDaysKey(todayKey, -29);
  const todayMembers = new Set();
  const weekMembers = new Set();
  const monthMembers = new Set();
  let todaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let questions = 0;
  let correct = 0;

  for (const r of rows || []) {
    if (!r.dateKey) continue;
    if (r.dateKey === todayKey) {
      todaySeconds += r.seconds;
      if (r.ownerUserId) todayMembers.add(r.ownerUserId);
    }
    if (r.dateKey >= weekStart) {
      weekSeconds += r.seconds;
      if (r.ownerUserId) weekMembers.add(r.ownerUserId);
    }
    if (r.dateKey >= monthStart) {
      monthSeconds += r.seconds;
      if (r.ownerUserId) monthMembers.add(r.ownerUserId);
    }
    if (r.source === SOURCE_GAME) {
      questions += r.questions;
      correct += r.correct;
    }
  }

  return {
    todayStudents: todayMembers.size,
    weekStudents: weekMembers.size,
    monthStudents: monthMembers.size,
    todaySeconds,
    weekSeconds,
    monthSeconds,
    avgAccuracy: questions > 0 ? Math.round((correct / questions) * 100 * 10) / 10 : 0,
  };
}

/**
 * 기존 차트 컴포넌트(요일/시간대/일자)가 그대로 사용할 수 있도록
 * 통합 행을 세션 형태로 변환한다(active_duration_seconds만 채움).
 */
export function toChartSessions(rows) {
  return (rows || []).map((r) => ({
    id: r.id,
    key: r.key,
    source: r.source,
    created_by_id: r.ownerUserId,
    owner_user_id: r.ownerUserId,
    active_duration_seconds: r.seconds,
    started_at: r.startedAt || r.endedAt,
    ended_at: r.endedAt,
    created_date: r.endedAt,
    game_types: r.gameTypes,
    book_title: r.bookTitle,
    book_id: r.bookId,
    play_count: r.playCount,
    page_numbers: r.pageNumbers,
  }));
}