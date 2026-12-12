/**
 * 학습 활동 시각화용 순수 집계 유틸 (Phase 1, 클라이언트 전용).
 *
 * 원칙:
 * - React/DOM/Base44 SDK에 의존하지 않는 순수 함수.
 * - 기존 LearningSession 데이터만 사용 (Entity/Backend 미변경).
 * - 시간 필드: active_duration_seconds (실제 학습 활동 시간, 기존 "총 학습 시간"과 동일 기준).
 * - 시간대: Asia/Seoul(또는 전달된 timezone) 기준. toDateKey(Intl)로 날짜·요일·시간 추출.
 * - 중복 제거: dedupeSessions(client_learning_session_id) 재사용 → 릴레이 최종 1건만 집계.
 * - 비정상 시간 제외: 0초 이하, null, 상한(4시간) 초과 제외.
 * - 그래프와 카드가 동일한 정규화(getValidDurationSeconds)를 사용.
 *
 * timezone-aware 도구(toDateKey, dedupeSessions, computeLearningDays, resolveGameType,
 * getValidTimezone, DEFAULT_TIMEZONE)는 base44/shared/achievementStats 단일 원본을 재사용.
 */
import {
  toDateKey,
  getValidTimezone,
  dedupeSessions,
  computeLearningDays,
  resolveGameType,
  DEFAULT_TIMEZONE,
} from "@/lib/achievementStats";
import { GAME_OVERVIEW_LABELS, normalizeGameType } from "@/lib/learningStatsUtils";
import { effectiveOwnerId } from "@/lib/ownerId";

export { DEFAULT_TIMEZONE };

/** 비정상 장시간 세션 제외 상한 (4시간). */
export const MAX_VALID_DURATION_SECONDS = 14400;

/** 요일 라벨 (0=일 ~ 6=토). */
export const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];

/** 학생 활동 섹션 기간 필터 옵션. */
export const RANGE_OPTIONS = [
  { value: 7, label: "최근 7일" },
  { value: 30, label: "최근 30일" },
  { value: 90, label: "최근 90일" },
  { value: "all", label: "전체" },
];

/** 진행 방식 옵션. */
export const MODE_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "single", label: "단판" },
  { value: "relay", label: "릴레이" },
];

/** 관리자 난이도 옵션. */
export const DIFFICULTY_OPTIONS = [
  { value: "all", label: "전체 난이도" },
  { value: "beginner", label: "초급" },
  { value: "intermediate", label: "중급" },
  { value: "advanced", label: "고급" },
  { value: "intermediate_advanced", label: "중·고급" },
  { value: "mixed", label: "혼합" },
];

/** 시간(초)을 사람이 읽기 쉬운 문자열로. */
export function formatDurationShort(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (s < 60) return `${s}초`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m < 60) return r > 0 ? `${m}분 ${r}초` : `${m}분`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}시간 ${rm}분` : `${h}시간`;
}

/** 유효 학습 시간(초) 판정. 0초 이하/NaN/상한 초과 → null. */
export function getValidDurationSeconds(session) {
  if (!session) return null;
  const v = Number(session.active_duration_seconds);
  if (!Number.isFinite(v) || v <= 0 || v > MAX_VALID_DURATION_SECONDS) return null;
  return v;
}

/** dateKey(YYYY-MM-DD) → ms (UTC 자정). */
export function dateKeyToMs(key) {
  if (!key) return NaN;
  const d = new Date(key + "T00:00:00Z");
  return d.getTime();
}

/** dateKey에 일수 더/빼기 → dateKey. */
export function shiftDaysKey(key, deltaDays) {
  const ms = dateKeyToMs(key);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms + deltaDays * 24 * 60 * 60 * 1000);
  return toDateKey(d.toISOString(), "UTC");
}

/** dateKey의 요일(0=일 ~ 6=토). */
export function getWeekdayFromDateKey(key) {
  const ms = dateKeyToMs(key);
  if (!Number.isFinite(ms)) return -1;
  return new Date(ms).getUTCDay();
}

/** ISO → timezone 기준 시간(0~23). */
export function getHourFromIso(iso, timezone) {
  const tz = getValidTimezone(timezone);
  const d = new Date(iso);
  if (isNaN(d.getTime())) return -1;
  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      hour12: false,
    });
    let h = parseInt(fmt.format(d), 10);
    if (h === 24) h = 0;
    return Number.isFinite(h) ? h : -1;
  } catch {
    return -1;
  }
}

/** 오늘(Seoul) dateKey. */
export function getTodayKey(timezone, now = new Date()) {
  return toDateKey(now.toISOString(), timezone);
}

/** 현재 주(월~일) dateKey 범위. */
export function getWeekRangeKeys(timezone, now = new Date()) {
  const todayKey = getTodayKey(timezone, now);
  const wd = getWeekdayFromDateKey(todayKey);
  const mondayDelta = wd === 0 ? -6 : 1 - wd;
  const mondayKey = shiftDaysKey(todayKey, mondayDelta);
  const sundayKey = shiftDaysKey(mondayKey, 6);
  return { start: mondayKey, end: sundayKey };
}

/** 현재 달(Seoul) dateKey 범위. */
export function getMonthRangeKeys(timezone, now = new Date()) {
  const tz = getValidTimezone(timezone);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
  }).format(now);
  const [y, m] = parts.split("-");
  const startKey = `${y}-${m}-01`;
  const lastDay = new Date(Date.UTC(Number(y), Number(m), 0)).getUTCDate();
  const endKey = `${y}-${m}-${String(lastDay).padStart(2, "0")}`;
  return { start: startKey, end: endKey };
}

/** 세션의 대표 dateKey (ended_at 우선). */
export function sessionDateKey(session, timezone) {
  return toDateKey(
    session?.ended_at || session?.started_at || session?.created_date || "",
    timezone
  );
}

/** 정규화: dedup + 완료 필터. 시간 검증은 각 집계 내에서 수행. */
export function normalizeCompletedSessions(rawSessions) {
  const deduped = dedupeSessions(rawSessions || []);
  return deduped.filter((s) => s && s.completion_status === "completed");
}

/** 학생 활동 필터 적용 (mode, gameType, range). completed 기반 입력. */
export function applyActivityFilters(sessions, filters, timezone) {
  const tz = getValidTimezone(timezone);
  let result = sessions || [];
  const f = filters || {};
  if (f.mode && f.mode !== "all") {
    result = result.filter((s) => s.session_mode === f.mode);
  }
  if (f.gameType && f.gameType !== "all") {
    const g = f.gameType;
    result = result.filter(
      (s) =>
        Array.isArray(s.game_types) &&
        s.game_types.some((x) => normalizeGameType(x) === g)
    );
  }
  if (f.range && f.range !== "all") {
    const todayKey = getTodayKey(tz);
    const cutoffKey = shiftDaysKey(todayKey, -(Number(f.range) - 1));
    result = result.filter((s) => {
      const k = sessionDateKey(s, tz);
      return !!k && k >= cutoffKey;
    });
  }
  return result;
}

/** 존재하는 게임 옵션. */
export function buildGameTypeOptions(sessions) {
  const set = new Set();
  for (const s of sessions || []) {
    if (Array.isArray(s.game_types)) {
      for (const g of s.game_types) {
        const n = normalizeGameType(g);
        if (n) set.add(n);
      }
    }
  }
  return [...set].map((g) => ({ value: g, label: GAME_OVERVIEW_LABELS[g] || g }));
}

/** 요일별 집계 (월~일 순서). */
export function aggregateByWeekday(sessions, timezone) {
  const tz = getValidTimezone(timezone);
  const totals = [0, 0, 0, 0, 0, 0, 0];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  const students = [0, 0, 0, 0, 0, 0, 0].map(() => new Set());
  for (const s of sessions || []) {
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    const wd = getWeekdayFromDateKey(sessionDateKey(s, tz));
    if (wd < 0) continue;
    totals[wd] += dur;
    counts[wd] += 1;
    const wdOwner = effectiveOwnerId(s);
    if (wdOwner) students[wd].add(wdOwner);
  }
  const order = [1, 2, 3, 4, 5, 6, 0];
  return order.map((wd) => ({
    weekday: wd,
    label: WEEKDAY_LABELS[wd],
    totalSeconds: totals[wd],
    sessionCount: counts[wd],
    uniqueStudents: students[wd].size,
  }));
}

/** 시간대별 집계 (0~23시). */
export function aggregateByHour(sessions, timezone) {
  const tz = getValidTimezone(timezone);
  const totals = new Array(24).fill(0);
  const counts = new Array(24).fill(0);
  const students = Array.from({ length: 24 }, () => new Set());
  for (const s of sessions || []) {
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    const h = getHourFromIso(
      s.started_at || s.ended_at || s.created_date || "",
      tz
    );
    if (h < 0 || h > 23) continue;
    totals[h] += dur;
    counts[h] += 1;
    const hOwner = effectiveOwnerId(s);
    if (hOwner) students[h].add(hOwner);
  }
  return totals.map((t, h) => ({
    hour: h,
    label: `${h}시`,
    totalSeconds: t,
    sessionCount: counts[h],
    uniqueStudents: students[h].size,
  }));
}

/** 최근 N일 분포 (오름차순, 오늘 포함). */
export function buildDailyBuckets(sessions, days, timezone, now = new Date()) {
  const tz = getValidTimezone(timezone);
  const todayKey = getTodayKey(tz, now);
  const buckets = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = shiftDaysKey(todayKey, -i);
    buckets.push({
      dateKey: key,
      totalSeconds: 0,
      sessionCount: 0,
      weekday: getWeekdayFromDateKey(key),
    });
  }
  const map = new Map(buckets.map((b) => [b.dateKey, b]));
  for (const s of sessions || []) {
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    const b = map.get(sessionDateKey(s, tz));
    if (b) {
      b.totalSeconds += dur;
      b.sessionCount += 1;
    }
  }
  return buckets;
}

/** 게임별 시간 분포. 단판→해당 게임, 릴레이(2+)→"릴레이(복합)", 미상→"기타". */
export function buildGameTimeDistribution(sessions) {
  const map = new Map();
  let total = 0;
  for (const s of sessions || []) {
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    total += dur;
    const gt = resolveGameType(s);
    let key;
    if (gt === "ambiguous") key = "__relay__";
    else if (gt === "unknown") key = "__unknown__";
    else key = normalizeGameType(gt);
    map.set(key, (map.get(key) || 0) + dur);
  }
  const labelOf = (k) =>
    k === "__relay__"
      ? "릴레이(복합)"
      : k === "__unknown__"
      ? "기타"
      : GAME_OVERVIEW_LABELS[k] || k;
  const items = [...map.entries()]
    .map(([k, sec]) => ({
      key: k,
      label: labelOf(k),
      totalSeconds: sec,
      percent: total > 0 ? (sec / total) * 100 : 0,
    }))
    .sort((a, b) => b.totalSeconds - a.totalSeconds);
  return { items, total };
}

/** 정확도 추이 (최근 N회, 오름차순). */
export function buildAccuracyTrend(sessions, limit = 10) {
  const sorted = [...(sessions || [])].sort((a, b) => {
    const aT = new Date(a.ended_at || a.created_date || 0).getTime();
    const bT = new Date(b.ended_at || b.created_date || 0).getTime();
    return aT - bT;
  });
  return sorted.slice(-limit).map((s, i) => ({
    index: i + 1,
    label: `${i + 1}`,
    accuracy: Math.round(Number(s.accuracy_percent) || 0),
    date: s.ended_at || s.created_date || "",
    gameType: Array.isArray(s.game_types) ? s.game_types[0] : "",
    sessionMode: s.session_mode || "",
  }));
}

/** 학생 요약 카드용 집계 (고정 시간창: 오늘/이번주/이번달 + 가장 활발 요일/시간 + 연속일 + 주간 증감). */
export function computeActivitySummary(sessions, timezone, now = new Date()) {
  const tz = getValidTimezone(timezone);
  const todayKey = getTodayKey(tz, now);
  const week = getWeekRangeKeys(tz, now);
  const month = getMonthRangeKeys(tz, now);
  const lastWeekStart = shiftDaysKey(week.start, -7);
  const lastWeekEnd = shiftDaysKey(week.end, -7);

  let today = 0,
    thisWeek = 0,
    thisMonth = 0,
    lastWeek = 0;
  const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
  const hourTotals = new Array(24).fill(0);

  for (const s of sessions || []) {
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    const key = sessionDateKey(s, tz);
    if (!key) continue;
    if (key === todayKey) today += dur;
    if (key >= week.start && key <= week.end) thisWeek += dur;
    if (key >= month.start && key <= month.end) thisMonth += dur;
    if (key >= lastWeekStart && key <= lastWeekEnd) lastWeek += dur;
    const wd = getWeekdayFromDateKey(key);
    if (wd >= 0) weekdayTotals[wd] += dur;
    const h = getHourFromIso(
      s.started_at || s.ended_at || s.created_date || "",
      tz
    );
    if (h >= 0 && h <= 23) hourTotals[h] += dur;
  }

  let bestWd = -1,
    bestWdVal = -1;
  weekdayTotals.forEach((v, i) => {
    if (v > bestWdVal) {
      bestWdVal = v;
      bestWd = i;
    }
  });
  let bestHour = -1,
    bestHourVal = -1;
  hourTotals.forEach((v, i) => {
    if (v > bestHourVal) {
      bestHourVal = v;
      bestHour = i;
    }
  });

  const { currentStreak } = computeLearningDays(sessions || [], tz);
  let weeklyChange = null;
  if (lastWeek > 0) weeklyChange = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);

  return {
    todaySeconds: today,
    thisWeekSeconds: thisWeek,
    thisMonthSeconds: thisMonth,
    lastWeekSeconds: lastWeek,
    bestWeekday: bestWd,
    bestWeekdayLabel: bestWd >= 0 ? WEEKDAY_LABELS[bestWd] : "기록 없음",
    bestHour,
    bestHourLabel: bestHour >= 0 ? `${bestHour}시` : "기록 없음",
    currentStreak,
    weeklyChangePercent: weeklyChange,
  };
}

/** 관리자 요약. */
export function computeAdminSummary(sessions, timezone, now = new Date()) {
  const tz = getValidTimezone(timezone);
  const todayKey = getTodayKey(tz, now);
  const week = getWeekRangeKeys(tz, now);
  const month = getMonthRangeKeys(tz, now);
  const todayStudents = new Set();
  const weekStudents = new Set();
  const monthStudents = new Set();
  let todayTime = 0,
    weekTime = 0,
    monthTime = 0,
    totalQuestions = 0,
    totalCorrect = 0;
  for (const s of sessions || []) {
    const dur = getValidDurationSeconds(s);
    if (dur == null) continue;
    const key = sessionDateKey(s, tz);
    if (!key) continue;
    if (key === todayKey) {
      todayStudents.add(effectiveOwnerId(s));
      todayTime += dur;
    }
    if (key >= week.start && key <= week.end) {
      weekStudents.add(effectiveOwnerId(s));
      weekTime += dur;
    }
    if (key >= month.start && key <= month.end) {
      monthStudents.add(effectiveOwnerId(s));
      monthTime += dur;
    }
    totalQuestions += Number(s.total_questions) || 0;
    totalCorrect += Number(s.correct_count) || 0;
  }
  const avgAccuracy =
    totalQuestions > 0
      ? Math.round((totalCorrect / totalQuestions) * 100 * 10) / 10
      : 0;
  return {
    todayStudents: todayStudents.size,
    weekStudents: weekStudents.size,
    monthStudents: monthStudents.size,
    todaySeconds: todayTime,
    weekSeconds: weekTime,
    monthSeconds: monthTime,
    avgAccuracy,
  };
}

/** 관리자: 학생별 집계 행. */
export function computeStudentActivityRows(sessions, timezone, userInfoMap = {}) {
  const tz = getValidTimezone(timezone);
  const todayKey = getTodayKey(tz);
  const cutoff7 = shiftDaysKey(todayKey, -6);
  const cutoff30 = shiftDaysKey(todayKey, -29);
  const byUser = new Map();
  for (const s of sessions || []) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(s);
  }
  const rows = [];
  for (const [uid, userSessions] of byUser) {
    const deduped = dedupeSessions(userSessions);
    let totalTime = 0,
      totalQuestions = 0,
      totalCorrect = 0,
      singleCount = 0,
      relayCount = 0,
      sessionCount = 0;
    let lastKey = "";
    let lastEndedMs = 0;
    const gameCounts = new Map();
    let time7 = 0,
      time30 = 0;
    for (const s of deduped) {
      sessionCount += 1;
      const dur = getValidDurationSeconds(s);
      if (dur == null) continue;
      totalTime += dur;
      totalQuestions += Number(s.total_questions) || 0;
      totalCorrect += Number(s.correct_count) || 0;
      if (s.session_mode === "single") singleCount += 1;
      else if (s.session_mode === "relay") relayCount += 1;
      const key = sessionDateKey(s, tz);
      if (key) {
        if (!lastKey || key > lastKey) lastKey = key;
        const endedMs = new Date(s.ended_at || s.created_date || 0).getTime();
        if (!isNaN(endedMs) && endedMs > lastEndedMs) lastEndedMs = endedMs;
        if (key >= cutoff7) time7 += dur;
        if (key >= cutoff30) time30 += dur;
      }
      const gt = resolveGameType(s);
      if (gt !== "ambiguous" && gt !== "unknown") {
        const n = normalizeGameType(gt);
        gameCounts.set(n, (gameCounts.get(n) || 0) + 1);
      }
    }
    let topGame = "";
    let topGameCount = 0;
    for (const [g, c] of gameCounts) {
      if (c > topGameCount) {
        topGameCount = c;
        topGame = g;
      }
    }
    const avgAccuracy =
      totalQuestions > 0
        ? Math.round((totalCorrect / totalQuestions) * 100 * 10) / 10
        : 0;
    const info = userInfoMap[uid] || {};
    rows.push({
      userId: uid,
      nickname: info.nickname || info.full_name || "(닉네임 없음)",
      email: info.email || "",
      country_code: info.country_code || "",
      recentLearningKey: lastKey,
      recentLearningAt: lastEndedMs
        ? new Date(lastEndedMs).toISOString()
        : null,
      sessionCount,
      totalQuestions,
      totalSeconds: totalTime,
      avgAccuracy,
      singleCount,
      relayCount,
      topGame,
      topGameLabel: topGame
        ? GAME_OVERVIEW_LABELS[topGame] || topGame
        : "기록 없음",
      time7Seconds: time7,
      time30Seconds: time30,
    });
  }
  return rows;
}

/** 관리자 필터 적용 (세션 단위: mode/difficulty/game/country/date). */
export function applyAdminFilters(sessions, filters, timezone, userInfoMap = {}) {
  const tz = getValidTimezone(timezone);
  let result = sessions || [];
  const f = filters || {};
  if (f.mode && f.mode !== "all") {
    result = result.filter((s) => s.session_mode === f.mode);
  }
  if (f.difficulty && f.difficulty !== "all") {
    result = result.filter((s) => s.difficulty === f.difficulty);
  }
  if (f.gameType && f.gameType !== "all") {
    const g = f.gameType;
    result = result.filter(
      (s) =>
        Array.isArray(s.game_types) &&
        s.game_types.some((x) => normalizeGameType(x) === g)
    );
  }
  if (f.country && f.country !== "all") {
    result = result.filter((s) => {
      const info = userInfoMap[effectiveOwnerId(s)];
      return info && (info.country_code || "") === f.country;
    });
  }
  if (f.dateFrom) {
    result = result.filter((s) => {
      const k = sessionDateKey(s, tz);
      return !!k && k >= f.dateFrom;
    });
  }
  if (f.dateTo) {
    result = result.filter((s) => {
      const k = sessionDateKey(s, tz);
      return !!k && k <= f.dateTo;
    });
  }
  return result;
}

/** 학생 행 검색(닉네임/이메일). */
export function filterStudentRows(rows, query) {
  if (!query) return rows;
  const q = String(query).trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (r) =>
      (r.nickname || "").toLowerCase().includes(q) ||
      (r.email || "").toLowerCase().includes(q)
  );
}

/** 학생 행 정렬. */
export function sortStudentRows(rows, sortKey) {
  const arr = [...rows];
  switch (sortKey) {
    case "time":
      arr.sort((a, b) => b.totalSeconds - a.totalSeconds);
      break;
    case "recent":
      arr.sort((a, b) =>
        (b.recentLearningKey || "").localeCompare(a.recentLearningKey || "")
      );
      break;
    case "accuracy":
      arr.sort((a, b) => b.avgAccuracy - a.avgAccuracy);
      break;
    case "count":
      arr.sort((a, b) => b.sessionCount - a.sessionCount);
      break;
    default:
      break;
  }
  return arr;
}

/** 국가 옵션. */
export function buildCountryOptions(userInfoMap = {}) {
  const set = new Set();
  for (const uid of Object.keys(userInfoMap)) {
    const c = userInfoMap[uid]?.country_code;
    if (c) set.add(c);
  }
  return [...set].sort().map((c) => ({ value: c, label: c }));
}