// 말문클릭 학습 성장 분석(Learning Growth Analytics) 공통 계산 모듈 V2.
// ── 데이터 원본 정책:
// (1) GameSession(completion_status='completed')만 성장 지표에 사용한다.
// (2) 소유 기준은 GameSession.created_by_id (시스템 필드).
// ── V2 신뢰도 강화 규칙:
// (A) Baseline/Current 완전 분리 — 동일 GameSession이 두 비교구간에 중복 포함되지 않는다.
//     - 그룹 세션 10회 이상: Baseline=최초 5회, Current=최근 5회 (5+5=10 ≤ n → 완전 분리)
//     - 그룹 세션 6~9회  : Baseline=최초 3회, Current=최근 3회 (3+3=6 ≤ n → 완전 분리)
//     - 그룹 세션 3~5회  : 정식 성장값을 만들지 않는다 → '성장 추세 관찰 중'(observing)
//     - 그룹 세션 1~2회  : '데이터 부족'(insufficient)
//     → 정식 성장값 생성에는 최소 6개의 비교 가능한 완료 세션이 필요하다.
// (B) 비교 단위는 '게임 종류 + 난이도'(game_type + difficulty) 그룹이다.
//     서로 다른 게임/난이도를 직접 비교하지 않는다. (릴레이 등 복수 게임 세션은
//     특정 그룹에 배정할 수 없어 그룹 통계에서 제외되며, 총 횟수/추이에는 포함된다.)
// (C) 학생 전체 성장값 = 비교 가능 그룹(정식 성장 보유) 성장값의 산술평균이다.
//     영역별 동등 가중이므로 특정 게임을 많이 했다고 전체 성장값을 지배하지 않는다.
// (D) 천장효과(Ceiling): Baseline 평균이 90점 이상이면 ceiling=true로 표시하여
//     "초기 고득점 · 상위 수준 유지" 보조 판정을 노출한다. 하락값 자체는 숨기지 않는다.
// (E) 가짜 데이터/임의 성장률 생성 금지 — 유효 비교 창이 없으면 값은 null.
// 판정 상수는 GROWTH_CONFIG에서 중앙 관리한다.

export const GROWTH_CONFIG = {
  COMPLETION_STATUS: "completed",
  TIMEZONE_OFFSET_HOURS: 9, // 서비스 기준 시간대(Asia/Seoul)
  WINDOWS: {
    // [10회 이상] 최초 5회 vs 최근 5회 — 완전 분리
    FULL: { baseline: 5, current: 5, minSessions: 10 },
    // [6~9회] 최초 3회 vs 최근 3회 — 완전 분리
    PARTIAL: { baseline: 3, current: 3, minSessions: 6 },
  },
  OBSERVING_MIN: 3, // 3~5회: 정식 성장 없이 '성장 추세 관찰 중'
  MIN_FORMAL_SESSIONS: 6, // 정식 성장값 생성 최소 그룹 세션 수
  CEILING_BASELINE: 90, // 초기 고득점(천장효과) 판정 기준
  STATUS_THRESHOLDS: {
    BIG_IMPROVED: 10, // 점수 변화 >= 10 → 크게 향상
    IMPROVED: 3, // >= 3 → 향상
    DECLINED: -3, // <= -3 → 하락 (사이는 유지)
  },
  IMPROVED_MIN_CHANGE: 3, // '향상 학습자' 판정 기준(점수 변화)
  PLAY_BIN_EDGES: [10, 20, 30],
  PLAY_BIN_LABELS: ["1~10회", "11~20회", "21~30회", "31회 이상"],
  SMALL_SAMPLE_N: 5, // 구간 표본수 N < 5 → '표본 부족' 표시
  WEEK_CAP: 12, // 주간 추세 마지막 버킷(이 이후는 'N주+'로 통합)
  TIMELINE_MAX_POINTS: 200,
  PAGE_SIZE: 500,
  MAX_PAGES: 60,
};

function round1(n) {
  return Math.round(n * 10) / 10;
}

function avg(nums) {
  const list = nums.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
  if (!list.length) return null;
  return list.reduce((a, b) => a + b, 0) / list.length;
}

export function sessionTimeMs(s) {
  const t = new Date(s?.started_at || s?.created_date || "").getTime();
  return Number.isFinite(t) ? t : 0;
}

// 서비스 시간대(Asia/Seoul) 기준 YYYY-MM-DD
export function localDateKey(iso) {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t) || !iso) return "";
  return new Date(t + GROWTH_CONFIG.TIMEZONE_OFFSET_HOURS * 3600 * 1000)
    .toISOString()
    .slice(0, 10);
}

export function isValidGrowthSession(s) {
  return (
    !!s &&
    s.completion_status === GROWTH_CONFIG.COMPLETION_STATUS &&
    Number.isFinite(Number(s.score_percent)) &&
    Number.isFinite(Number(s.accuracy_percent)) &&
    sessionTimeMs(s) > 0
  );
}

// 완료 세션만 시간 오름차순으로 정렬해 반환
export function selectValidGrowthSessions(rawSessions) {
  const list = Array.isArray(rawSessions) ? rawSessions : [];
  return list
    .filter(isValidGrowthSession)
    .sort((a, b) => sessionTimeMs(a) - sessionTimeMs(b));
}

function secPerQuestion(s) {
  const active = Number(s.active_duration_seconds);
  const answered = Number(s.answered_count);
  if (!Number.isFinite(active) || !Number.isFinite(answered) || answered <= 0) return null;
  return active / answered;
}

export function computeWindowStats(sessions) {
  const list = Array.isArray(sessions) ? sessions : [];
  return {
    count: list.length,
    avgScore: avg(list.map((s) => Number(s.score_percent))),
    avgAcc: avg(list.map((s) => Number(s.accuracy_percent))),
    avgSecPerQ: avg(list.map(secPerQuestion)),
  };
}

export function statusFromChange(change) {
  if (change === null || change === undefined || !Number.isFinite(change)) return "insufficient";
  const { BIG_IMPROVED, IMPROVED, DECLINED } = GROWTH_CONFIG.STATUS_THRESHOLDS;
  if (change >= BIG_IMPROVED) return "big_improved";
  if (change >= IMPROVED) return "improved";
  if (change > DECLINED) return "maintained";
  return "declined";
}

// 그룹 세션 수에 따른 비교 창 크기. 분리 불가능(중복 발생)하면 null을 반환한다.
// 10회 이상: 5+5 / 6~9회: 3+3 / 3~5회: null(관찰 중) / 1~2회: null(데이터 부족)
export function windowForGroupSize(n) {
  if (!Number.isFinite(n)) return null;
  if (n >= GROWTH_CONFIG.WINDOWS.FULL.minSessions) return GROWTH_CONFIG.WINDOWS.FULL;
  if (n >= GROWTH_CONFIG.WINDOWS.PARTIAL.minSessions) return GROWTH_CONFIG.WINDOWS.PARTIAL;
  return null;
}

function daysBetween(d1, d2) {
  if (!d1 || !d2) return null;
  const a = Date.parse(d1 + "T00:00:00Z");
  const b = Date.parse(d2 + "T00:00:00Z");
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round(Math.abs(b - a) / 86400000);
}

function emptyWindow() {
  return { count: 0, avgScore: null, avgAcc: null, avgSecPerQ: null };
}

export function insufficientGrowthResult() {
  return {
    totalPlays: 0,
    learningDays: 0,
    firstDate: null,
    lastDate: null,
    periodDays: null,
    baseline: emptyWindow(),
    current: emptyWindow(),
    scoreChange: null,
    accChange: null,
    secChange: null, // 양수 = 단축(초)
    confidence: "low",
    status: "insufficient",
    ceiling: false,
    comparableGroups: 0,
    groups: [],
    bestGroup: null,
  };
}

// 게임+난이도 그룹별 성장 (단일 게임 세션만 배정).
// Baseline/Current 세션 ID를 함께 반환하여 중복 포함 여부를 검증할 수 있다.
function computeGroupGrowth(key, game, difficulty, arr) {
  const n = arr.length;
  const win = windowForGroupSize(n);

  // 3~5회: 정식 성장값 없이 관찰 중 표시
  if (n >= GROWTH_CONFIG.OBSERVING_MIN && !win) {
    return {
      key,
      game,
      difficulty,
      sessions: n,
      windowSize: null,
      baselineIds: [],
      currentIds: [],
      baselineScore: null,
      currentScore: null,
      scoreChange: null,
      baselineAcc: null,
      currentAcc: null,
      accChange: null,
      baselineSecPerQ: null,
      currentSecPerQ: null,
      secChange: null,
      ceiling: false,
      status: "observing",
    };
  }

  // 1~2회: 데이터 부족
  if (!win) {
    return {
      key,
      game,
      difficulty,
      sessions: n,
      windowSize: null,
      baselineIds: [],
      currentIds: [],
      baselineScore: null,
      currentScore: null,
      scoreChange: null,
      baselineAcc: null,
      currentAcc: null,
      accChange: null,
      baselineSecPerQ: null,
      currentSecPerQ: null,
      secChange: null,
      ceiling: false,
      status: "insufficient",
    };
  }

  // 완전 분리 보장: baseline k회 + current k회 <= n (k는 3 또는 5)
  const baselineArr = arr.slice(0, win.baseline);
  const currentArr = arr.slice(n - win.current);
  const baseline = computeWindowStats(baselineArr);
  const current = computeWindowStats(currentArr);
  const scoreChange = round1(current.avgScore - baseline.avgScore);
  const accChange = round1(current.avgAcc - baseline.avgAcc);
  const secChange = baseline.avgSecPerQ !== null && current.avgSecPerQ !== null
    ? round1(baseline.avgSecPerQ - current.avgSecPerQ) // 양수 = 단축
    : null;

  return {
    key,
    game,
    difficulty,
    sessions: n,
    windowSize: win.baseline,
    baselineIds: baselineArr.map((s) => String(s.id)),
    currentIds: currentArr.map((s) => String(s.id)),
    baselineScore: baseline.avgScore,
    currentScore: current.avgScore,
    scoreChange,
    baselineAcc: baseline.avgAcc,
    currentAcc: current.avgAcc,
    accChange,
    baselineSecPerQ: baseline.avgSecPerQ,
    currentSecPerQ: current.avgSecPerQ,
    secChange,
    ceiling: baseline.avgScore !== null && baseline.avgScore >= GROWTH_CONFIG.CEILING_BASELINE,
    status: statusFromChange(scoreChange),
  };
}

function computeGroups(valid) {
  const map = new Map();
  for (const s of valid) {
    const games = Array.isArray(s.game_types) ? s.game_types : [];
    if (games.length !== 1) continue;
    const key = games[0] + "|" + (s.difficulty || "unknown");
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(s);
  }
  const groups = [];
  for (const [key, arr] of map.entries()) {
    const parts = key.split("|");
    groups.push(computeGroupGrowth(key, parts[0], parts[1], arr));
  }
  groups.sort((a, b) => b.sessions - a.sessions);
  return groups;
}

/**
 * 1명의 사용자 성장 결과 계산 (V2: 그룹 우선 → 영역별 동등 가중 통합).
 * rawSessions: 해당 사용자의 GameSession 원본 배열(완료 여부 무관 전달 가능).
 *
 * 계산 방식:
 * 1. 완료 세션을 '게임 종류 + 난이도' 그룹으로 나눈다.
 * 2. 각 그룹에서 Baseline(최초 k회)과 Current(최근 k회) 평균을 완전 분리된
 *    세션 집합으로 계산해 그룹 성장값을 구한다. (k: 10회 이상 5, 6~9회 3)
 * 3. 학생 전체 성장값은 정식 성장을 보유한 그룹의 성장값 산술평균이다.
 *    → 어떤 영역도 학습량 때문에 전체값을 지배하지 않는다.
 */
export function computeUserGrowth(rawSessions) {
  const valid = selectValidGrowthSessions(rawSessions);
  const totalPlays = valid.length;
  if (totalPlays === 0) return insufficientGrowthResult();

  const dateKeys = new Set(valid.map((s) => localDateKey(s.started_at)));
  const firstDate = localDateKey(valid[0].started_at);
  const lastDate = localDateKey(valid[valid.length - 1].started_at);

  const groups = computeGroups(valid);
  const comparable = groups.filter((g) => g.scoreChange !== null);

  let baseline = emptyWindow();
  let current = emptyWindow();
  let scoreChange = null;
  let accChange = null;
  let secChange = null;
  let status;
  let ceiling = false;

  if (comparable.length > 0) {
    // 영역별 동등 가중 통합: 그룹 성장값의 산술평균
    baseline = {
      count: comparable.length,
      avgScore: avg(comparable.map((g) => g.baselineScore)),
      avgAcc: avg(comparable.map((g) => g.baselineAcc)),
      avgSecPerQ: avg(comparable.map((g) => g.baselineSecPerQ)),
    };
    current = {
      count: comparable.length,
      avgScore: avg(comparable.map((g) => g.currentScore)),
      avgAcc: avg(comparable.map((g) => g.currentAcc)),
      avgSecPerQ: avg(comparable.map((g) => g.currentSecPerQ)),
    };
    scoreChange = round1(avg(comparable.map((g) => g.scoreChange)));
    accChange = round1(avg(comparable.map((g) => g.accChange)));
    secChange = round1(avg(comparable.map((g) => g.secChange)));
    status = statusFromChange(scoreChange);
    ceiling = baseline.avgScore !== null && baseline.avgScore >= GROWTH_CONFIG.CEILING_BASELINE;
  } else {
    // 비교 가능한 그룹이 없음: 3~5회는 관찰 중, 그 외는 데이터 부족
    status = totalPlays >= GROWTH_CONFIG.OBSERVING_MIN ? "observing" : "insufficient";
  }

  const maxGroupSessions = groups.reduce((m, g) => Math.max(m, g.sessions), 0);
  const confidence = maxGroupSessions >= GROWTH_CONFIG.WINDOWS.FULL.minSessions
    ? "high"
    : maxGroupSessions >= GROWTH_CONFIG.WINDOWS.PARTIAL.minSessions
      ? "medium"
      : "low";

  let bestGroup = null;
  for (const g of comparable) {
    if (!bestGroup || g.scoreChange > bestGroup.scoreChange) bestGroup = g;
  }

  return {
    totalPlays,
    learningDays: dateKeys.size,
    firstDate,
    lastDate,
    periodDays: daysBetween(firstDate, lastDate),
    baseline,
    current,
    scoreChange,
    accChange,
    secChange,
    confidence,
    status,
    ceiling,
    comparableGroups: comparable.length,
    groups,
    bestGroup,
  };
}

/**
 * 개인 성장 Line Chart용 시계열 포인트 (시간 오름차순, 최대 TIMELINE_MAX_POINTS).
 */
export function buildTimeline(rawSessions) {
  const valid = selectValidGrowthSessions(rawSessions);
  const points = valid.map((s) => ({
    date: localDateKey(s.started_at),
    startedAt: s.started_at,
    score: Number(s.score_percent),
    accuracy: Number(s.accuracy_percent),
    game: Array.isArray(s.game_types) && s.game_types.length === 1 ? s.game_types[0] : "mixed",
    difficulty: s.difficulty || "unknown",
  }));
  return points.slice(-GROWTH_CONFIG.TIMELINE_MAX_POINTS);
}

/**
 * 기간별 요약(최근 7일/30일/전체). 변화값은 전체 초기 기준(baseline) 대비.
 * 정식 성장값(비교 가능 그룹 존재)이 있을 때만 변화값을 계산한다.
 */
export function computePeriodSummaries(growth, rawSessions) {
  const valid = selectValidGrowthSessions(rawSessions);
  const now = Date.now();
  const baseScore = growth && growth.baseline ? growth.baseline.avgScore : null;
  const baseAcc = growth && growth.baseline ? growth.baseline.avgAcc : null;
  const computable = !!growth && growth.scoreChange !== null;
  const make = (days) => {
    const inWindow = days === null
      ? valid
      : valid.filter((s) => now - sessionTimeMs(s) <= days * 86400000);
    const stats = computeWindowStats(inWindow);
    return {
      plays: inWindow.length,
      avgScore: stats.avgScore,
      avgAcc: stats.avgAcc,
      scoreChangeVsBaseline:
        computable && baseScore !== null && stats.avgScore !== null
          ? round1(stats.avgScore - baseScore)
          : null,
      accChangeVsBaseline:
        computable && baseAcc !== null && stats.avgAcc !== null
          ? round1(stats.avgAcc - baseAcc)
          : null,
    };
  };
  return { d7: make(7), d30: make(30), all: make(null) };
}

/**
 * 전체 학습자 평균 성장 주간 추세.
 * validByUser: { [userId]: 완료 세션 배열(정렬 무관) }
 * 각 사용자의 첫 세션 시점을 0주차로 하여 주 단위 평균 점수/정확도를 계산한다.
 * 실제 데이터가 있는 주만 반환한다.
 */
export function buildWeeklySeries(validByUser) {
  const buckets = new Map();
  for (const uid of Object.keys(validByUser || {})) {
    const arr = validByUser[uid];
    if (!Array.isArray(arr) || !arr.length) continue;
    const sorted = [...arr].sort((a, b) => sessionTimeMs(a) - sessionTimeMs(b));
    const first = sessionTimeMs(sorted[0]);
    for (const s of sorted) {
      let week = Math.floor((sessionTimeMs(s) - first) / (7 * 86400000));
      if (week > GROWTH_CONFIG.WEEK_CAP) week = GROWTH_CONFIG.WEEK_CAP;
      if (!buckets.has(week)) {
        buckets.set(week, { scores: [], accs: [], students: new Set(), sessions: 0 });
      }
      const b = buckets.get(week);
      b.scores.push(Number(s.score_percent));
      b.accs.push(Number(s.accuracy_percent));
      b.students.add(uid);
      b.sessions += 1;
    }
  }
  const weeks = [...buckets.keys()].sort((a, b) => a - b);
  return weeks.map((w) => {
    const b = buckets.get(w);
    return {
      week: w,
      label: w === 0 ? "초기" : w >= GROWTH_CONFIG.WEEK_CAP ? GROWTH_CONFIG.WEEK_CAP + "주+" : w + "주차",
      avgScore: avg(b.scores) === null ? null : round1(avg(b.scores)),
      avgAcc: avg(b.accs) === null ? null : round1(avg(b.accs)),
      sessions: b.sessions,
      students: b.students.size,
    };
  });
}

/**
 * 관리자 최상단 전체 현황 집계 (V2 KPI 구조).
 * - formal: 정식 성장값 보유 학습자(비교 가능 그룹 존재) → 평균/비율 산출 대상
 * - observing: 3~5회 등 '성장 추세 관찰 중'
 * - insufficient: 1~2회 '데이터 부족'
 * 모든 평균은 formal(N) 기준이며, 표본수 N을 함께 반환한다.
 */
export function computeCohortOverview(userGrowths) {
  const all = Array.isArray(userGrowths) ? userGrowths : [];
  const formal = all.filter((g) => g.scoreChange !== null);
  const observing = all.filter((g) => g.status === "observing");
  const n = formal.length;
  const mean = (pick) => {
    const v = avg(formal.map(pick));
    return v === null ? null : round1(v);
  };
  const improved = formal.filter(
    (g) => g.scoreChange >= GROWTH_CONFIG.IMPROVED_MIN_CHANGE
  ).length;
  const declined = formal.filter(
    (g) => g.scoreChange <= GROWTH_CONFIG.STATUS_THRESHOLDS.DECLINED
  ).length;
  const maintained = n - improved - declined;
  const pct = (v) => (n > 0 ? Math.round((v / n) * 100) : null);
  return {
    totalLearners: all.length,
    analyzableCount: n,
    observingCount: observing.length,
    insufficientCount: all.length - n - observing.length,
    n, // 표본수: 평균값의 분석 대상 학습자 수
    avgBaselineScore: mean((g) => g.baseline.avgScore),
    avgCurrentScore: mean((g) => g.current.avgScore),
    avgScoreChange: mean((g) => g.scoreChange),
    avgBaselineAcc: mean((g) => g.baseline.avgAcc),
    avgCurrentAcc: mean((g) => g.current.avgAcc),
    avgAccChange: mean((g) => g.accChange),
    avgPlays: mean((g) => g.totalPlays),
    improvedPercent: pct(improved),
    maintainedPercent: pct(maintained),
    declinedPercent: pct(declined),
  };
}

/**
 * 학습 횟수 구간별 평균 수행점수 변화.
 * 정식 성장값 보유(formal) 학습자만 집계한다.
 * 각 구간의 표본수 N을 표시하며, N < SMALL_SAMPLE_N이면 smallSample=true로 표시한다.
 * 값은 임의로 제거하지 않는다.
 */
export function buildPlayBinStats(userGrowths) {
  const all = Array.isArray(userGrowths) ? userGrowths : [];
  const bins = GROWTH_CONFIG.PLAY_BIN_LABELS.map((label) => ({ label, students: 0, growths: [] }));
  for (const g of all) {
    if (g.scoreChange === null) continue;
    const p = g.totalPlays;
    let idx = GROWTH_CONFIG.PLAY_BIN_EDGES.findIndex((e) => p <= e);
    if (idx === -1) idx = GROWTH_CONFIG.PLAY_BIN_EDGES.length;
    bins[idx].students += 1;
    bins[idx].growths.push(g.scoreChange);
  }
  return bins.map((b) => {
    const v = avg(b.growths);
    return {
      label: b.label,
      students: b.students,
      avgGrowth: v === null ? null : round1(v),
      smallSample: b.students > 0 && b.students < GROWTH_CONFIG.SMALL_SAMPLE_N,
    };
  });
}