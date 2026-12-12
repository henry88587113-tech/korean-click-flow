/**
 * 관리자 학습 분석 순수 집계 유틸 (읽기 전용).
 *
 * 원칙:
 * - React/DOM/SDK 의존 없는 순수 함수.
 * - LearningSession 원본만 사용 (Entity/Backend 미변경).
 * - 가짜 데이터 금지: 모든 수치는 실제 LearningSession 필드에서 계산.
 * - 중복 제거: dedupeSessions(client_learning_session_id) → 릴레이 최종 1건만 집계.
 * - 인정 세션: completed + active_duration 0<초<=14400 + total_questions>0 + correct+wrong===total.
 * - 시간대: Asia/Seoul 기준. toDateKey(Intl)로 일자 계산.
 * - 비교 기간: 선택 기간 직전 동일 길이.
 */
import {
  toDateKey,
  getValidTimezone,
  dedupeSessions,
  DEFAULT_TIMEZONE,
} from "@/lib/achievementStats";
import {
  sessionDateKey,
  shiftDaysKey,
  getTodayKey,
  dateKeyToMs,
  formatDurationShort,
} from "@/lib/learningActivityStats";
import { normalizeGameType, GAME_OVERVIEW_LABELS } from "@/lib/learningStatsUtils";
import { effectiveOwnerId } from "@/lib/ownerId";

export { DEFAULT_TIMEZONE, formatDurationShort };

/** 비정상 장시간 세션 제외 상한 (4시간). */
export const MAX_VALID_DURATION_SECONDS = 14400;

export const PERIOD_PRESETS = [
  { value: 7, label: "최근 7일" },
  { value: 30, label: "최근 30일" },
  { value: 90, label: "최근 90일" },
  { value: "custom", label: "사용자 지정" },
];

export const MODE_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "single", label: "단판" },
  { value: "relay", label: "릴레이" },
];

export const SCORE_DIFFICULTY_OPTIONS = [
  { value: "all", label: "전체 난이도" },
  { value: "beginner", label: "초급" },
  { value: "intermediate", label: "중급" },
  { value: "advanced", label: "고급" },
];

export const MIN_INCREASE_SECONDS = 1800;
export const MIN_DECREASE_SECONDS = 1800;
export const INCREASE_THRESHOLD = 0.3;
export const DECREASE_THRESHOLD = 0.3;
export const SCORE_UP_MIN_SESSIONS = 5;
export const SCORE_UP_MIN_DIFF = 5;
export const SCORE_UP_WINDOW = 10;
export const INACTIVE_CAUTION_DAYS = 7;
export const INACTIVE_WARN_DAYS = 14;
export const INACTIVE_LONG_DAYS = 30;

/** 기간 범위 계산(현재 + 비교). 실패 시 null. */
export function computePeriodRange(periodKey, customFrom, customTo, timezone = DEFAULT_TIMEZONE, now = new Date()) {
  const tz = getValidTimezone(timezone);
  if (periodKey === "custom") {
    const from = customFrom || "";
    const to = customTo || "";
    if (!from || !to) return null;
    const days = Math.round((dateKeyToMs(to) - dateKeyToMs(from)) / 86400000) + 1;
    if (days <= 0) return null;
    const prevEnd = shiftDaysKey(from, -1);
    const prevStart = shiftDaysKey(prevEnd, -(days - 1));
    return { currentStart: from, currentEnd: to, prevStart, prevEnd, days };
  }
  const n = Number(periodKey);
  if (!Number.isFinite(n) || n <= 0) return null;
  const todayKey = getTodayKey(tz, now);
  const currentStart = shiftDaysKey(todayKey, -(n - 1));
  const currentEnd = todayKey;
  const prevEnd = shiftDaysKey(currentStart, -1);
  const prevStart = shiftDaysKey(prevEnd, -(n - 1));
  return { currentStart, currentEnd, prevStart, prevEnd, days: n };
}

/** 인정 세션 판정. */
export function isCountedSession(s) {
  if (!s || s.completion_status !== "completed") return false;
  const dur = Number(s.active_duration_seconds);
  if (!Number.isFinite(dur) || dur <= 0 || dur > MAX_VALID_DURATION_SECONDS) return false;
  const tq = Number(s.total_questions) || 0;
  if (tq <= 0) return false;
  const c = Number(s.correct_count) || 0;
  const w = Number(s.wrong_count) || 0;
  if (c + w !== tq) return false;
  return true;
}

/** dedup + 인정 필터. */
export function normalizeCountedSessions(raw) {
  return dedupeSessions(raw || []).filter(isCountedSession);
}

/** 세션 단위 필터(mode, gameType). */
export function filterCountedSessions(sessions, filters) {
  const f = filters || {};
  let r = sessions || [];
  if (f.mode && f.mode !== "all") r = r.filter((s) => s.session_mode === f.mode);
  if (f.gameType && f.gameType !== "all") {
    const g = f.gameType;
    r = r.filter(
      (s) => Array.isArray(s.game_types) && s.game_types.some((x) => normalizeGameType(x) === g)
    );
  }
  return r;
}

/** 사용자 단위 필터(국가/레벨/프리미엄/무료교육/검색/관리자제외) → 대상 userId Set. */
export function getUserEligibleIds(users, userInfoMap, accountStatusMap, filters) {
  const f = filters || {};
  const q = (f.studentQuery || "").trim().toLowerCase();
  const ids = [];
  for (const u of users || []) {
    const uid = u.id;
    if (!uid) continue;
    if (f.excludeAdmins && u.role === "admin") continue;
    const info = userInfoMap[uid] || {};
    if (q) {
      const hay = `${info.nickname || ""} ${info.full_name || ""} ${info.email || ""}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    if (f.country && f.country !== "all" && (info.country_code || "") !== f.country) continue;
    const st = accountStatusMap[uid];
    if (f.level && f.level !== "all") {
      if (!st || st.current_level !== f.level) continue;
    }
    if (f.premium && f.premium !== "all") {
      if ((st?.premium_status || "free") !== f.premium) continue;
    }
    if (f.freeEducation && f.freeEducation !== "all") {
      const fe = !!(st && st.free_education_student);
      if (fe !== (f.freeEducation === "yes")) continue;
    }
    ids.push(uid);
  }
  return new Set(ids);
}

/** 학생별 현재/비교 기간 집계. */
export function aggregateStudentPeriods(countedSessions, period, timezone, eligibleIds) {
  const tz = getValidTimezone(timezone);
  const map = new Map();
  const ensure = (uid) => {
    if (!map.has(uid))
      map.set(uid, {
        userId: uid,
        currentSeconds: 0,
        prevSeconds: 0,
        currentSessions: 0,
        prevSessions: 0,
        currentQuestions: 0,
        prevQuestions: 0,
        lastKey: "",
        lastEndedMs: 0,
        sessions: [],
      });
    return map.get(uid);
  };
  for (const s of countedSessions || []) {
    const uid = effectiveOwnerId(s);
    if (!uid || (eligibleIds && !eligibleIds.has(uid))) continue;
    const a = ensure(uid);
    a.sessions.push(s);
    const key = sessionDateKey(s, tz);
    if (!key) continue;
    if (key > a.lastKey) a.lastKey = key;
    const em = s.ended_at ? new Date(s.ended_at).getTime() : 0;
    if (em && em > a.lastEndedMs) a.lastEndedMs = em;
    const dur = Number(s.active_duration_seconds) || 0;
    const tq = Number(s.total_questions) || 0;
    if (key >= period.currentStart && key <= period.currentEnd) {
      a.currentSeconds += dur;
      a.currentSessions += 1;
      a.currentQuestions += tq;
    } else if (key >= period.prevStart && key <= period.prevEnd) {
      a.prevSeconds += dur;
      a.prevSessions += 1;
      a.prevQuestions += tq;
    }
  }
  for (const a of map.values()) {
    a.sessions.sort(
      (x, y) =>
        new Date(x.ended_at || x.created_date || 0).getTime() -
        new Date(y.ended_at || y.created_date || 0).getTime()
    );
    a.lastLearningAt = a.lastEndedMs ? new Date(a.lastEndedMs).toISOString() : null;
    a.totalSeconds = a.sessions.reduce(
      (sum, s) => sum + (Number(s.active_duration_seconds) || 0),
      0
    );
  }
  return map;
}

function dayDiff(todayKey, key) {
  const a = dateKeyToMs(todayKey);
  const b = dateKeyToMs(key);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((a - b) / 86400000);
}

function accuracyOf(list) {
  let sum = 0;
  let n = 0;
  for (const s of list || []) {
    const v = Number(s.accuracy_percent);
    if (Number.isFinite(v)) {
      sum += v;
      n += 1;
    }
  }
  return n ? sum / n : null;
}

/** 학습 증가 학생. */
export function computeIncreaseStudents(aggMap, userInfoMap) {
  const rows = [];
  for (const a of aggMap.values()) {
    if (a.currentSeconds < MIN_INCREASE_SECONDS) continue;
    const isNew = a.prevSeconds === 0;
    const rate = isNew ? Infinity : (a.currentSeconds - a.prevSeconds) / a.prevSeconds;
    if (!isNew && rate < INCREASE_THRESHOLD) continue;
    rows.push({
      userId: a.userId,
      nickname: userInfoMap[a.userId]?.nickname || "(닉네임 없음)",
      country: userInfoMap[a.userId]?.country_code || "",
      currentSeconds: a.currentSeconds,
      prevSeconds: a.prevSeconds,
      rate,
      isNew,
      currentSessions: a.currentSessions,
      currentQuestions: a.currentQuestions,
      recentKey: a.lastKey,
      recentAt: a.lastLearningAt,
    });
  }
  rows.sort((x, y) => {
    if (x.isNew !== y.isNew) return x.isNew ? -1 : 1;
    if (x.rate !== y.rate) return y.rate - x.rate;
    return (
      y.currentSeconds - y.prevSeconds - (x.currentSeconds - x.prevSeconds)
    );
  });
  return rows;
}

/** 학습 감소 학생. */
export function computeDecreaseStudents(aggMap, userInfoMap, accountStatusMap) {
  const rows = [];
  for (const a of aggMap.values()) {
    if (a.prevSeconds < MIN_DECREASE_SECONDS) continue;
    if (a.currentSeconds >= a.prevSeconds * (1 - DECREASE_THRESHOLD)) continue;
    const rate = (a.prevSeconds - a.currentSeconds) / a.prevSeconds;
    let badge = "주의";
    if (rate >= 0.8) badge = "위험";
    else if (rate >= 0.5) badge = "경고";
    const recent = a.sessions.slice(-SCORE_UP_WINDOW);
    const prev = a.sessions.slice(-(SCORE_UP_WINDOW * 2), -SCORE_UP_WINDOW);
    rows.push({
      userId: a.userId,
      nickname: userInfoMap[a.userId]?.nickname || "(닉네임 없음)",
      currentSeconds: a.currentSeconds,
      prevSeconds: a.prevSeconds,
      rate,
      badge,
      recentKey: a.lastKey,
      recentAt: a.lastLearningAt,
      recentAccuracy: accuracyOf(recent),
      prevAccuracy: accuracyOf(prev),
      level: accountStatusMap[a.userId]?.current_level || "",
    });
  }
  rows.sort((x, y) => y.rate - x.rate);
  return rows;
}

/** 점수(정확도) 상승 학생. */
export function computeScoreUpStudents(aggMap, userInfoMap, accountStatusMap, filters) {
  const diffFilter = filters?.scoreDifficulty || "all";
  const rows = [];
  for (const a of aggMap.values()) {
    let sessions = a.sessions;
    if (diffFilter !== "all") sessions = sessions.filter((s) => s.difficulty === diffFilter);
    const recent = sessions.slice(-SCORE_UP_WINDOW);
    const prev = sessions.slice(-(SCORE_UP_WINDOW * 2), -SCORE_UP_WINDOW);
    if (recent.length < SCORE_UP_MIN_SESSIONS || prev.length < SCORE_UP_MIN_SESSIONS) continue;
    const recentAvg = accuracyOf(recent);
    const prevAvg = accuracyOf(prev);
    if (recentAvg == null || prevAvg == null) continue;
    const diff = recentAvg - prevAvg;
    if (diff < SCORE_UP_MIN_DIFF) continue;
    const recentGames = new Set();
    let recentQuestions = 0;
    for (const s of recent) {
      recentQuestions += Number(s.total_questions) || 0;
      if (Array.isArray(s.game_types))
        for (const g of s.game_types) {
          const n = normalizeGameType(g);
          if (n) recentGames.add(n);
        }
    }
    rows.push({
      userId: a.userId,
      nickname: userInfoMap[a.userId]?.nickname || "(닉네임 없음)",
      prevAvg: Math.round(prevAvg * 10) / 10,
      recentAvg: Math.round(recentAvg * 10) / 10,
      diff: Math.round(diff * 10) / 10,
      recentQuestions,
      recentGames: [...recentGames].map((g) => GAME_OVERVIEW_LABELS[g] || g),
      level: accountStatusMap[a.userId]?.current_level || "",
    });
  }
  rows.sort((x, y) => y.diff - x.diff);
  return rows;
}

/**
 * 장기 미접속 학생(학습 기록 없음 포함).
 * - allTimeMap(선택): { [uid]: { seconds, sessions, lastAt } } — 기간 조회 창 밖의 과거 기록을
 *   aggregate로 보완해 "마지막 학습일/누적 시간"이 창(window)에 갇히지 않도록 한다.
 *   전달하지 않으면 기존과 완전히 동일하게 동작한다.
 */
export function computeInactiveStudents(users, eligibleIds, aggMap, userInfoMap, accountStatusMap, timezone, now = new Date(), allTimeMap = null) {
  const tz = getValidTimezone(timezone);
  const todayKey = getTodayKey(tz, now);
  const rows = [];
  const allTimeKeyOf = (uid) => {
    const v = allTimeMap?.[uid];
    return v?.lastAt ? toDateKey(v.lastAt, tz) : "";
  };
  for (const u of users || []) {
    const uid = u.id;
    if (!uid) continue;
    if (eligibleIds && !eligibleIds.has(uid)) continue;
    const a = aggMap.get(uid);
    const info = userInfoMap[uid] || {};
    const st = accountStatusMap[uid];
    const historicKey = allTimeKeyOf(uid);
    if (!a || a.sessions.length === 0) {
      // 창 밖(과거)에 학습 기록이 있으면 "학습 이력 있음"으로 판정한다.
      if (historicKey) {
        rows.push({
          userId: uid,
          nickname: info.nickname || u.full_name || "(닉네임 없음)",
          email: info.email || "",
          country: info.country_code || "",
          lastKey: historicKey,
          lastAt: allTimeMap[uid].lastAt,
          inactiveDays: dayDiff(todayKey, historicKey),
          neverLearned: false,
          totalSeconds: Number(allTimeMap[uid].seconds) || 0,
          completedGames: Number(allTimeMap[uid].sessions) || 0,
          premium: st?.premium_status || "free",
          freeEducation: !!(st && st.free_education_student),
        });
        continue;
      }
      const signupKey = toDateKey(u.created_date || "", tz);
      rows.push({
        userId: uid,
        nickname: info.nickname || u.full_name || "(닉네임 없음)",
        email: info.email || "",
        country: info.country_code || "",
        lastKey: "",
        lastAt: null,
        inactiveDays: dayDiff(todayKey, signupKey),
        neverLearned: true,
        totalSeconds: 0,
        completedGames: 0,
        premium: st?.premium_status || "free",
        freeEducation: !!(st && st.free_education_student),
      });
      continue;
    }
    rows.push({
      userId: uid,
      nickname: info.nickname || u.full_name || "(닉네임 없음)",
      email: info.email || "",
      country: info.country_code || "",
      lastKey: a.lastKey,
      lastAt: a.lastLearningAt,
      inactiveDays: dayDiff(todayKey, a.lastKey),
      neverLearned: false,
      totalSeconds: a.totalSeconds,
      completedGames: a.sessions.length,
      premium: st?.premium_status || "free",
      freeEducation: !!(st && st.free_education_student),
    });
  }
  for (const r of rows) {
    if (r.neverLearned) {
      r.status = "none";
      r.sortDays = r.inactiveDays ?? 0;
    } else {
      const d = r.inactiveDays ?? 0;
      r.sortDays = d;
      if (d >= INACTIVE_LONG_DAYS) r.status = "long";
      else if (d >= INACTIVE_WARN_DAYS) r.status = "warn";
      else if (d >= INACTIVE_CAUTION_DAYS) r.status = "caution";
      else r.status = "ok";
    }
  }
  rows.sort((x, y) => y.sortDays - x.sortDays);
  return rows;
}

function parseRelayGameDurations(s) {
  if (!s.result_summary) return null;
  try {
    const obj =
      typeof s.result_summary === "string"
        ? JSON.parse(s.result_summary)
        : s.result_summary;
    const arr = obj?.game_results;
    if (!Array.isArray(arr)) return null;
    const map = {};
    for (const g of arr) {
      const gt = normalizeGameType(g.game_type || g.gameType);
      if (gt && Number.isFinite(Number(g.duration_seconds)))
        map[gt] = Number(g.duration_seconds);
    }
    return map;
  } catch {
    return null;
  }
}

function emptyGameAgg() {
  return {
    totalSeconds: 0,
    totalQuestions: 0,
    students: new Set(),
    singleSessions: 0,
    relayIncluded: 0,
    singleCorrect: 0,
    singleQuestions: 0,
  };
}

function distributeByGame(sessions) {
  const byGame = new Map();
  let overall = 0;
  let distributed = 0;
  for (const s of sessions || []) {
    const dur = Number(s.active_duration_seconds) || 0;
    const tq = Number(s.total_questions) || 0;
    const correct = Number(s.correct_count) || 0;
    const games = Array.isArray(s.game_types)
      ? s.game_types.map(normalizeGameType).filter(Boolean)
      : [];
    if (games.length === 0) continue;
    overall += dur;
    const uid = effectiveOwnerId(s);
    if (games.length === 1) {
      const g = games[0];
      const a = byGame.get(g) || emptyGameAgg();
      a.totalSeconds += dur;
      a.totalQuestions += tq;
      a.singleSessions += 1;
      a.singleCorrect += correct;
      a.singleQuestions += tq;
      if (uid) a.students.add(uid);
      byGame.set(g, a);
      distributed += dur;
    } else {
      const gdur = parseRelayGameDurations(s);
      const share = dur / games.length;
      const qshare = tq / games.length;
      for (const g of games) {
        const a = byGame.get(g) || emptyGameAgg();
        const d = gdur && Number.isFinite(gdur[g]) ? gdur[g] : share;
        a.totalSeconds += d;
        a.totalQuestions += qshare;
        a.relayIncluded += 1;
        if (uid) a.students.add(uid);
        byGame.set(g, a);
        distributed += d;
      }
    }
  }
  return { byGame, overall, distributed };
}

function filterByPeriod(sessions, period, timezone, which) {
  const tz = getValidTimezone(timezone);
  const start = which === "current" ? period.currentStart : period.prevStart;
  const end = which === "current" ? period.currentEnd : period.prevEnd;
  return (sessions || []).filter((s) => {
    const k = sessionDateKey(s, tz);
    return !!k && k >= start && k <= end;
  });
}

/** 게임별 학습 현황(현재 vs 비교). */
export function computeGameTypeAnalytics(countedSessions, period, timezone) {
  const cur = distributeByGame(filterByPeriod(countedSessions, period, timezone, "current"));
  const prev = distributeByGame(filterByPeriod(countedSessions, period, timezone, "previous"));
  const keys = new Set([...cur.byGame.keys(), ...prev.byGame.keys()]);
  const items = [];
  for (const k of keys) {
    const c = cur.byGame.get(k) || emptyGameAgg();
    const p = prev.byGame.get(k) || emptyGameAgg();
    const change = p.totalSeconds > 0 ? (c.totalSeconds - p.totalSeconds) / p.totalSeconds : null;
    items.push({
      game: k,
      label: GAME_OVERVIEW_LABELS[k] || k,
      sessions: c.singleSessions,
      uniqueStudents: c.students.size,
      totalSeconds: c.totalSeconds,
      totalQuestions: Math.round(c.totalQuestions),
      avgAccuracy:
        c.singleQuestions > 0 ? Math.round((c.singleCorrect / c.singleQuestions) * 100 * 10) / 10 : null,
      singleSessions: c.singleSessions,
      relayIncluded: c.relayIncluded,
      prevSeconds: p.totalSeconds,
      change,
    });
  }
  items.sort((a, b) => b.totalSeconds - a.totalSeconds);
  return {
    items,
    totalSecondsOverall: cur.overall,
    distributedTotal: Math.round(cur.distributed),
  };
}

/** 특정 게임 학생 목록(현재 기간). */
export function computeGameStudentRows(countedSessions, period, timezone, game) {
  const tz = getValidTimezone(timezone);
  const cur = (countedSessions || []).filter((s) => {
    const k = sessionDateKey(s, tz);
    return (
      !!k &&
      k >= period.currentStart &&
      k <= period.currentEnd &&
      Array.isArray(s.game_types) &&
      s.game_types.some((x) => normalizeGameType(x) === game)
    );
  });
  const map = new Map();
  for (const s of cur) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    const games = s.game_types.map(normalizeGameType);
    const durShare =
      games.length === 1
        ? Number(s.active_duration_seconds) || 0
        : (Number(s.active_duration_seconds) || 0) / games.length;
    const a =
      map.get(uid) || { userId: uid, seconds: 0, sessions: 0, lastKey: "", lastAt: 0 };
    a.seconds += durShare;
    a.sessions += 1;
    const k = sessionDateKey(s, tz);
    if (k && k > a.lastKey) a.lastKey = k;
    const em = s.ended_at ? new Date(s.ended_at).getTime() : 0;
    if (em > a.lastAt) a.lastAt = em;
    map.set(uid, a);
  }
  return [...map.values()]
    .map((a) => ({ ...a, lastAt: a.lastAt ? new Date(a.lastAt).toISOString() : null }))
    .sort((x, y) => y.seconds - x.seconds);
}

/** 특정 게임 최근 세션 정확도 추세(현재 기간, 최근 limit개). */
export function computeGameTrend(countedSessions, period, timezone, game, limit = 10) {
  const tz = getValidTimezone(timezone);
  const cur = (countedSessions || [])
    .filter((s) => {
      const k = sessionDateKey(s, tz);
      return (
        !!k &&
        k >= period.currentStart &&
        k <= period.currentEnd &&
        Array.isArray(s.game_types) &&
        s.game_types.some((x) => normalizeGameType(x) === game)
      );
    })
    .sort(
      (a, b) =>
        new Date(a.ended_at || a.created_date || 0).getTime() -
        new Date(b.ended_at || b.created_date || 0).getTime()
    );
  return cur.slice(-limit).map((s, i) => ({
    index: i + 1,
    accuracy: Math.round(Number(s.accuracy_percent) || 0),
    date: s.ended_at || s.created_date || "",
  }));
}

/** MemberDetailSheet 재사용용 멤버 객체 생성(실데이터만 사용). */
export function buildMemberForSheet(userId, users, profilesMap, accountStatusMap, allSessions) {
  const user = (users || []).find((u) => u.id === userId);
  if (!user) return null;
  const profile = profilesMap?.[userId] || null;
  const status = accountStatusMap?.[userId] || null;
  const userSessions = (allSessions || []).filter((s) => effectiveOwnerId(s) === userId);
  const sorted = [...userSessions].sort(
    (a, b) =>
      new Date(b.ended_at || b.created_date || 0).getTime() -
      new Date(a.ended_at || a.created_date || 0).getTime()
  );
  const completed = userSessions.filter((s) => s.completion_status === "completed");
  const recentSession = sorted[0] || null;
  const totalDuration = userSessions.reduce(
    (sum, s) => sum + (Number(s.active_duration_seconds) || 0),
    0
  );
  const avgScore = completed.length
    ? completed.reduce((sum, s) => sum + (Number(s.score_percent) || 0), 0) / completed.length
    : null;
  return {
    user,
    profile,
    status,
    statusCount: status ? 1 : 0,
    sessions: sorted,
    recentSession,
    totalDuration,
    avgScore,
    completedCount: completed.length,
  };
}

export function formatPercent(rate) {
  if (rate == null) return "—";
  if (!Number.isFinite(rate)) return "신규";
  const v = Math.round(rate * 100);
  return `${v > 0 ? "+" : ""}${v}%`;
}