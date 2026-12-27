/**
 * rewards.js — 🏆 말문클릭 학습 보상 엔진 (₩0 · localStorage · 비환전 · 서버 유료 API 0건)
 *
 * 2026-12-28 신규 — 초1·70대도 3초에 이해하는 「학습 보상」의 순수 로직.
 *
 *   ① 연속 출석 불꽃(스트릭) & 달력 스탬프 — 하루 1회 학습/퀴즈/게임/출석 완료 시 불꽃 +1일
 *      · 3·7·14·30일 마일스톤 배지(+별 보너스)
 *   ② 비환전 학습 별(★) & 꾸미기 상점 — 칭호 · 배지 · 프로필 테두리 · 테마 색상
 *      · 환전·양도·현금/기프티콘/상품권 교환 · 랜덤 뽑기(가챠) 없음 — 앱 안 꾸미기 전용
 *   ③ 주간 학습 리그 (브론즈~마스터 5티어) — 이번 주(월~일 KST) 누적 XP 기준
 *      · 서버 조회 없이도 이 기기 기록으로 안전하게 동작(비로그인 OK)
 *      · 다른 사람 순위를 지어내지 않는다 — 내 기록 + 티어 기준선만 정직하게 표시
 *   ④ 30일 완주 목표 안내판 — 수료증·장학 심사 / 기부 캠페인은 "준비 중·예정" 안내만(현금 지급·결제 없음)
 *
 * 이 파일은 Firestore·React·브라우저에 의존하지 않는 순수 로직이다
 * (localStorage 접근은 아래 load/save/record* 함수에만 있다 → qa-gate 테스트에서 그대로 import).
 */

export const REWARDS_STORAGE_KEY = "kcf.rewards.v1";
export const REWARDS_TUTORIAL_KEY = "kcf.rewards.tutorial.v1";
export const REWARDS_EVENT = "kcf-rewards-changed";
export const REWARDS_VERSION = 1;

export const REWARDS_RULES = Object.freeze({
  attendanceXp: 10, // 오늘의 도장
  attendanceStars: 5,
  gameXp: 15, // 게임·퀴즈 1판 완료
  gameBonusXp: 5, // 정확도 80% 이상 보너스
  gameBonusAccuracy: 80,
  gameStars: 3,
  gameDailyXpCap: 60, // 하루 게임 XP 상한 (반복 파밍 방지)
  gameDailyStarsCap: 15,
  reviewXp: 8, // 오답노트 복습 1문항
  reviewStars: 2,
  reviewDailyXpCap: 24,
  reviewDailyStarsCap: 6,
  weeklyGoalXp: 300, // 이번 주 개인 목표 (골드 티어 기준선)
  challengeDays: 30, // 30일 완주 목표
  dedupeMs: 30000, // 같은 완료 신호가 짧은 사이 두 번 들어오면 한 번만 (React 재실행 방지)
  keepDays: 70, // 일별 기록 보관 일수
  historyMax: 20,
});

/** 스트릭 마일스톤 배지 — 처음 도달할 때 한 번만 별 보너스 */
export const MILESTONES = Object.freeze([
  { id: "m3", days: 3, stars: 10, emoji: "🌱", nameKey: "p22.rewards.milestone3" },
  { id: "m7", days: 7, stars: 20, emoji: "🔥", nameKey: "p22.rewards.milestone7" },
  { id: "m14", days: 14, stars: 30, emoji: "⭐", nameKey: "p22.rewards.milestone14" },
  { id: "m30", days: 30, stars: 50, emoji: "🎓", nameKey: "p22.rewards.milestone30" },
]);

/** 주간 학습 리그 — 브론즈~마스터 5티어 (이번 주 누적 XP 기준선) */
export const LEAGUE_TIERS = Object.freeze([
  { id: "bronze", minXp: 0, emoji: "🥉", nameKey: "p22.rewards.tierBronze", color: "#b45309", soft: "#fef3c7" },
  { id: "silver", minXp: 100, emoji: "🥈", nameKey: "p22.rewards.tierSilver", color: "#475569", soft: "#e2e8f0" },
  { id: "gold", minXp: 300, emoji: "🥇", nameKey: "p22.rewards.tierGold", color: "#b45309", soft: "#fde68a" },
  { id: "platinum", minXp: 600, emoji: "💎", nameKey: "p22.rewards.tierPlatinum", color: "#0369a1", soft: "#bae6fd" },
  { id: "master", minXp: 1000, emoji: "👑", nameKey: "p22.rewards.tierMaster", color: "#6d28d9", soft: "#ddd6fe" },
]);

export const SHOP_SLOTS = Object.freeze(["title", "badge", "frame", "theme"]);

/**
 * 꾸미기 상점 — 전부 "앱 안 꾸미기" 아이템(비환전·비양도).
 *   cost 0 인 아이템은 처음부터 가지고 있다. 해제하면 바로 적용된다.
 *   ⚠️ 현금·기프티콘·상품권·랜덤 뽑기 아이템은 절대 넣지 않는다.
 */
export const SHOP_ITEMS = Object.freeze([
  // ── 칭호 (title) ──
  { id: "title_seed", slot: "title", cost: 0, emoji: "🌱", nameKey: "p22.rewards.itemTitleSeed" },
  { id: "title_fire", slot: "title", cost: 30, emoji: "🔥", nameKey: "p22.rewards.itemTitleFire" },
  { id: "title_star", slot: "title", cost: 60, emoji: "⭐", nameKey: "p22.rewards.itemTitleStar" },
  { id: "title_master", slot: "title", cost: 120, emoji: "🏆", nameKey: "p22.rewards.itemTitleMaster" },
  { id: "title_ace", slot: "title", cost: 200, emoji: "🏅", nameKey: "p22.rewards.itemTitleAce" },
  // ── 배지 (badge) ──
  { id: "badge_sprout", slot: "badge", cost: 0, emoji: "🌱", nameKey: "p22.rewards.itemBadgeSprout" },
  { id: "badge_fire", slot: "badge", cost: 40, emoji: "🔥", nameKey: "p22.rewards.itemBadgeFire" },
  { id: "badge_star", slot: "badge", cost: 80, emoji: "⭐", nameKey: "p22.rewards.itemBadgeStar" },
  { id: "badge_crown", slot: "badge", cost: 150, emoji: "👑", nameKey: "p22.rewards.itemBadgeCrown" },
  // ── 프로필 테두리 (frame) ──
  { id: "frame_basic", slot: "frame", cost: 0, emoji: "⬜", nameKey: "p22.rewards.itemFrameBasic", frame: { border: "2px solid #e2e8f0", glow: "none" } },
  { id: "frame_gold", slot: "frame", cost: 40, emoji: "🟨", nameKey: "p22.rewards.itemFrameGold", frame: { border: "4px solid #f59e0b", glow: "0 0 20px rgba(245,158,11,0.55)" } },
  { id: "frame_neon", slot: "frame", cost: 80, emoji: "🟪", nameKey: "p22.rewards.itemFrameNeon", frame: { border: "4px solid #d946ef", glow: "0 0 20px rgba(217,70,239,0.6)" } },
  { id: "frame_rainbow", slot: "frame", cost: 150, emoji: "🌈", nameKey: "p22.rewards.itemFrameRainbow", frame: { border: "4px solid #ffffff", glow: "0 0 22px rgba(59,130,246,0.55)", gradient: "linear-gradient(135deg,#ec4899,#f59e0b,#10b981,#3b82f6)" } },
  // ── 테마 색상 (theme) ──
  { id: "theme_default", slot: "theme", cost: 0, emoji: "⚪", nameKey: "p22.rewards.itemThemeDefault", theme: { accent: "#2563eb", soft: "#dbeafe", card: "#eff6ff", ink: "#1e3a8a" } },
  { id: "theme_ocean", slot: "theme", cost: 30, emoji: "🌊", nameKey: "p22.rewards.itemThemeOcean", theme: { accent: "#0284c7", soft: "#bae6fd", card: "#e0f2fe", ink: "#075985" } },
  { id: "theme_sunset", slot: "theme", cost: 50, emoji: "🌅", nameKey: "p22.rewards.itemThemeSunset", theme: { accent: "#ea580c", soft: "#fed7aa", card: "#fff7ed", ink: "#9a3412" } },
  { id: "theme_forest", slot: "theme", cost: 60, emoji: "🌲", nameKey: "p22.rewards.itemThemeForest", theme: { accent: "#16a34a", soft: "#bbf7d0", card: "#f0fdf4", ink: "#166534" } },
  { id: "theme_candy", slot: "theme", cost: 90, emoji: "🍬", nameKey: "p22.rewards.itemThemeCandy", theme: { accent: "#db2777", soft: "#fbcfe8", card: "#fdf2f8", ink: "#9d174d" } },
]);

export const DEFAULT_EQUIPPED = Object.freeze({
  title: "title_seed",
  badge: "badge_sprout",
  frame: "frame_basic",
  theme: "theme_default",
});

/* ───────────────────────── KST 날짜 유틸 ───────────────────────── */

const pad2 = (n) => (n < 10 ? "0" : "") + n;
const KST_OFFSET_MS = 9 * 3600 * 1000;

/** 한국 날짜 YYYY-MM-DD (KST) */
export function kstDayKey(nowMs = Date.now()) {
  const d = new Date(Number(nowMs) + KST_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function dayKeyToUtcMs(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** YYYY-MM-DD 에서 n일 뒤(음수 가능) 날짜 키 */
export function addDaysKey(key, n) {
  const ms = dayKeyToUtcMs(key);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms + Number(n) * 86400000);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** 이번 주 월요일(KST) 날짜 키 — 한 주는 월~일 */
export function weekStartKey(nowMs = Date.now()) {
  const today = kstDayKey(nowMs);
  const dow = new Date(dayKeyToUtcMs(today)).getUTCDay(); // 0=일 … 6=토
  return addDaysKey(today, -((dow + 6) % 7));
}

/** 이번 주 월~일 7일 날짜 키 (월요일부터) */
export function weekDayKeys(nowMs = Date.now()) {
  const start = weekStartKey(nowMs);
  return Array.from({ length: 7 }, (_, i) => addDaysKey(start, i));
}

/* ───────────────────────── 상태 모양 ───────────────────────── */

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function isPlainObject(v) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

const FREE_ITEM_IDS = SHOP_ITEMS.filter((i) => i.cost === 0).map((i) => i.id);
const ITEM_BY_ID = Object.fromEntries(SHOP_ITEMS.map((i) => [i.id, i]));
const MILESTONE_IDS = MILESTONES.map((m) => m.id);

export function findShopItem(id) {
  return ITEM_BY_ID[id] || null;
}

export function getEquippedItem(state, slot) {
  const st = normalizeRewards(state);
  const id = st.equipped[slot] || DEFAULT_EQUIPPED[slot];
  return findShopItem(id) || findShopItem(DEFAULT_EQUIPPED[slot]) || null;
}

export function emptyRewards() {
  return {
    v: REWARDS_VERSION,
    stars: 0,
    totalStarsEarned: 0,
    xp: 0,
    streak: 0,
    bestStreak: 0,
    lastStudyDay: "",
    studyDays: {},
    daily: {},
    unlocked: [...FREE_ITEM_IDS],
    equipped: { ...DEFAULT_EQUIPPED },
    milestones: [],
    history: [],
  };
}

function cleanDailyRow(raw) {
  const row = isPlainObject(raw) ? raw : {};
  const clean = {
    xp: Math.max(0, Math.round(num(row.xp))),
    stars: Math.max(0, Math.round(num(row.stars))),
    games: Math.max(0, Math.round(num(row.games))),
    gameXp: Math.max(0, Math.round(num(row.gameXp))),
    gameStars: Math.max(0, Math.round(num(row.gameStars))),
    reviews: Math.max(0, Math.round(num(row.reviews))),
    reviewXp: Math.max(0, Math.round(num(row.reviewXp))),
    reviewStars: Math.max(0, Math.round(num(row.reviewStars))),
    attendance: row.attendance ? 1 : 0,
  };
  return clean;
}

/** 저장값이 깨져 있어도 절대 throw 하지 않고 항상 안전한 모양으로 돌려준다 */
export function normalizeRewards(raw) {
  const base = emptyRewards();
  if (!isPlainObject(raw)) return base;
  const st = base;

  st.stars = Math.max(0, Math.round(num(raw.stars)));
  st.totalStarsEarned = Math.max(st.stars, Math.round(num(raw.totalStarsEarned)));
  st.xp = Math.max(0, Math.round(num(raw.xp)));
  st.streak = Math.max(0, Math.round(num(raw.streak)));
  st.bestStreak = Math.max(st.streak, Math.round(num(raw.bestStreak)));
  st.lastStudyDay = DAY_RE.test(String(raw.lastStudyDay || "")) ? String(raw.lastStudyDay) : "";

  if (isPlainObject(raw.studyDays)) {
    for (const [k, v] of Object.entries(raw.studyDays)) {
      if (DAY_RE.test(k) && v) st.studyDays[k] = 1;
    }
  }
  if (isPlainObject(raw.daily)) {
    for (const [k, v] of Object.entries(raw.daily)) {
      if (DAY_RE.test(k) && isPlainObject(v)) st.daily[k] = cleanDailyRow(v);
    }
  }

  const unlocked = new Set(FREE_ITEM_IDS);
  if (Array.isArray(raw.unlocked)) {
    for (const id of raw.unlocked) if (ITEM_BY_ID[id]) unlocked.add(id);
  }
  st.unlocked = Array.from(unlocked);

  st.equipped = { ...DEFAULT_EQUIPPED };
  if (isPlainObject(raw.equipped)) {
    for (const slot of SHOP_SLOTS) {
      const item = ITEM_BY_ID[raw.equipped[slot]];
      if (item && item.slot === slot && st.unlocked.includes(item.id)) st.equipped[slot] = item.id;
    }
  }

  if (Array.isArray(raw.milestones)) {
    st.milestones = Array.from(new Set(raw.milestones.filter((id) => MILESTONE_IDS.includes(id))));
  }

  if (Array.isArray(raw.history)) {
    st.history = raw.history
      .filter((h) => isPlainObject(h))
      .map((h) => ({
        ts: Math.max(0, Math.round(num(h.ts))),
        kind: ["attendance", "game", "review"].includes(h.kind) ? h.kind : "game",
        xp: Math.max(0, Math.round(num(h.xp))),
        stars: Math.max(0, Math.round(num(h.stars))),
        ref: String(h.ref || "").slice(0, 40),
      }))
      .slice(-REWARDS_RULES.historyMax);
  }

  return st;
}

function pruneOldDays(st, nowMs) {
  const cutoff = addDaysKey(kstDayKey(nowMs), -REWARDS_RULES.keepDays);
  if (!DAY_RE.test(cutoff)) return st;
  for (const k of Object.keys(st.studyDays)) if (k < cutoff) delete st.studyDays[k];
  for (const k of Object.keys(st.daily)) if (k < cutoff) delete st.daily[k];
  if (st.history.length > REWARDS_RULES.historyMax) st.history = st.history.slice(-REWARDS_RULES.historyMax);
  return st;
}

function ensureDay(st, day) {
  if (!st.daily[day]) {
    st.daily[day] = { xp: 0, stars: 0, games: 0, gameXp: 0, gameStars: 0, reviews: 0, reviewXp: 0, reviewStars: 0, attendance: 0 };
  }
  return st.daily[day];
}

/** 오늘 처음 공부(도장·게임·복습)했으면 불꽃을 이어 준다 — 하루에 몇 번을 해도 +1일은 한 번 */
function touchStudyDay(st, day) {
  const prev = st.lastStudyDay;
  st.studyDays[day] = 1;
  if (prev === day) return { isNewDay: false, streakIncreased: false };
  const yesterday = addDaysKey(day, -1);
  st.streak = prev && prev === yesterday ? st.streak + 1 : 1;
  st.lastStudyDay = day;
  if (st.streak > st.bestStreak) st.bestStreak = st.streak;
  return { isNewDay: true, streakIncreased: true };
}

/** 연속 일수 마일스톤 — 처음 도달할 때 한 번만 별 보너스 */
function grantMilestones(st) {
  const earned = [];
  for (const m of MILESTONES) {
    if (st.streak >= m.days && !st.milestones.includes(m.id)) {
      st.milestones.push(m.id);
      st.stars += m.stars;
      st.totalStarsEarned += m.stars;
      earned.push(m);
    }
  }
  return earned;
}

function pushHistory(st, entry) {
  st.history.push(entry);
  if (st.history.length > REWARDS_RULES.historyMax) st.history = st.history.slice(-REWARDS_RULES.historyMax);
}

/* ───────────────────────── 보상 적립 (순수 함수) ───────────────────────── */

/** ① 오늘의 출석 도장 — 하루 1번 +10 XP · +5 ★ */
export function applyAttendance(state, nowMs = Date.now()) {
  const st = normalizeRewards(state);
  const day = kstDayKey(nowMs);
  pruneOldDays(st, nowMs);
  if (st.daily[day] && st.daily[day].attendance) {
    return { ok: false, already: true, state: st, event: null };
  }
  const d = ensureDay(st, day);
  d.attendance = 1;
  d.xp += REWARDS_RULES.attendanceXp;
  d.stars += REWARDS_RULES.attendanceStars;
  st.xp += REWARDS_RULES.attendanceXp;
  st.stars += REWARDS_RULES.attendanceStars;
  st.totalStarsEarned += REWARDS_RULES.attendanceStars;

  const touch = touchStudyDay(st, day);
  const milestones = grantMilestones(st);
  const bonusStars = milestones.reduce((s, m) => s + m.stars, 0);
  const event = {
    kind: "attendance",
    xp: REWARDS_RULES.attendanceXp,
    stars: REWARDS_RULES.attendanceStars,
    bonusStars,
    streak: st.streak,
    streakIncreased: touch.streakIncreased,
    milestones: milestones.map((m) => m.id),
  };
  pushHistory(st, { ts: nowMs, kind: "attendance", xp: event.xp, stars: event.stars + bonusStars, ref: day });
  pruneOldDays(st, nowMs);
  return { ok: true, already: false, state: st, event };
}

/** ② 게임·퀴즈 1판 완료 — +15 XP (정확도 80%↑ +5) · +3 ★ · 하루 상한 있음 */
export function applyGameComplete(state, info = {}, nowMs = Date.now()) {
  const st = normalizeRewards(state);
  const day = kstDayKey(nowMs);
  pruneOldDays(st, nowMs);
  const ref = String((info && info.gameType) || "game").slice(0, 40) || "game";
  const accuracy = Math.max(0, Math.min(100, Math.round(num(info && info.accuracy))));

  // 같은 완료 신호가 짧은 사이 두 번 들어오면(React 효과 재실행 등) 한 번만 센다
  const last = st.history[st.history.length - 1];
  if (last && last.kind === "game" && last.ref === ref && last.ts <= nowMs && nowMs - last.ts < REWARDS_RULES.dedupeMs) {
    return { ok: false, duplicate: true, state: st, event: null };
  }

  const d = ensureDay(st, day);
  let xpGain = 0;
  const xpRoom = Math.max(0, REWARDS_RULES.gameDailyXpCap - d.gameXp);
  if (xpRoom > 0) {
    xpGain = Math.min(REWARDS_RULES.gameXp, xpRoom);
    if (accuracy >= REWARDS_RULES.gameBonusAccuracy) {
      xpGain += Math.min(REWARDS_RULES.gameBonusXp, Math.max(0, REWARDS_RULES.gameDailyXpCap - d.gameXp - xpGain));
    }
  }
  const starGain = Math.min(REWARDS_RULES.gameStars, Math.max(0, REWARDS_RULES.gameDailyStarsCap - d.gameStars));

  d.games += 1;
  d.gameXp += xpGain;
  d.xp += xpGain;
  d.gameStars += starGain;
  d.stars += starGain;
  st.xp += xpGain;
  st.stars += starGain;
  st.totalStarsEarned += starGain;

  const touch = touchStudyDay(st, day);
  const milestones = grantMilestones(st);
  const bonusStars = milestones.reduce((s, m) => s + m.stars, 0);
  const event = {
    kind: "game",
    xp: xpGain,
    stars: starGain,
    bonusStars,
    streak: st.streak,
    streakIncreased: touch.streakIncreased,
    milestoneDays: milestones.map((m) => m.days),
    milestones: milestones.map((m) => m.id),
    capped: xpGain === 0 && starGain === 0,
  };
  pushHistory(st, { ts: nowMs, kind: "game", xp: xpGain, stars: starGain + bonusStars, ref });
  pruneOldDays(st, nowMs);
  return { ok: true, duplicate: false, state: st, event };
}

/** ③ 오답노트 복습 완료 — +8 XP · +2 ★ · 하루 상한 있음 */
export function applyReviewComplete(state, nowMs = Date.now()) {
  const st = normalizeRewards(state);
  const day = kstDayKey(nowMs);
  pruneOldDays(st, nowMs);
  const d = ensureDay(st, day);
  const xpGain = Math.min(REWARDS_RULES.reviewXp, Math.max(0, REWARDS_RULES.reviewDailyXpCap - d.reviewXp));
  const starGain = Math.min(REWARDS_RULES.reviewStars, Math.max(0, REWARDS_RULES.reviewDailyStarsCap - d.reviewStars));

  d.reviews += 1;
  d.reviewXp += xpGain;
  d.xp += xpGain;
  d.reviewStars += starGain;
  d.stars += starGain;
  st.xp += xpGain;
  st.stars += starGain;
  st.totalStarsEarned += starGain;

  const touch = touchStudyDay(st, day);
  const milestones = grantMilestones(st);
  const bonusStars = milestones.reduce((s, m) => s + m.stars, 0);
  const event = {
    kind: "review",
    xp: xpGain,
    stars: starGain,
    bonusStars,
    streak: st.streak,
    streakIncreased: touch.streakIncreased,
    milestones: milestones.map((m) => m.id),
    capped: xpGain === 0 && starGain === 0,
  };
  pushHistory(st, { ts: nowMs, kind: "review", xp: xpGain, stars: starGain + bonusStars, ref: day });
  pruneOldDays(st, nowMs);
  return { ok: true, state: st, event };
}

/* ───────────────────────── 꾸미기 상점 (비환전) ───────────────────────── */

/** 별로 해제 — 해제하면 바로 적용된다. 별이 모자라면 실패(need = 부족한 별) */
export function applyBuyItem(state, itemId) {
  const st = normalizeRewards(state);
  const item = findShopItem(itemId);
  if (!item) return { ok: false, reason: "not_found", state: st };
  if (st.unlocked.includes(item.id)) return { ok: false, reason: "owned", state: st, item };
  if (st.stars < item.cost) {
    return { ok: false, reason: "stars", need: item.cost - st.stars, state: st, item };
  }
  st.stars -= item.cost;
  st.unlocked.push(item.id);
  st.equipped[item.slot] = item.id;
  return { ok: true, state: st, item };
}

/** 가지고 있는 아이템 적용(칭호·배지·테두리·테마 각 1개씩) */
export function applyEquipItem(state, itemId) {
  const st = normalizeRewards(state);
  const item = findShopItem(itemId);
  if (!item) return { ok: false, reason: "not_found", state: st };
  if (!st.unlocked.includes(item.id)) return { ok: false, reason: "locked", state: st, item };
  st.equipped[item.slot] = item.id;
  return { ok: true, state: st, item };
}

/* ───────────────────────── 주간 리그 · 30일 완주 ───────────────────────── */

/** 이번 주(월~일 KST) 모은 XP */
export function getWeeklyXp(state, nowMs = Date.now()) {
  const st = normalizeRewards(state);
  return weekDayKeys(nowMs).reduce((sum, k) => sum + (st.daily[k] ? st.daily[k].xp : 0), 0);
}

/** 이번 주 누적 XP → 티어 */
export function getTier(weeklyXp) {
  const xp = Math.max(0, num(weeklyXp));
  let tier = LEAGUE_TIERS[0];
  for (const t of LEAGUE_TIERS) if (xp >= t.minXp) tier = t;
  return tier;
}

/** 현재 티어 · 다음 티어까지 남은 XP · 진행률 */
export function getTierProgress(weeklyXp) {
  const xp = Math.max(0, num(weeklyXp));
  let idx = 0;
  for (let i = 0; i < LEAGUE_TIERS.length; i += 1) if (xp >= LEAGUE_TIERS[i].minXp) idx = i;
  const tier = LEAGUE_TIERS[idx];
  const next = LEAGUE_TIERS[idx + 1] || null;
  const span = next ? next.minXp - tier.minXp : 0;
  const xpInto = xp - tier.minXp;
  const percent = next ? Math.max(0, Math.min(100, Math.round((xpInto / span) * 100))) : 100;
  return {
    tier,
    next,
    xp,
    xpInto,
    xpNeed: next ? Math.max(0, next.minXp - xp) : 0,
    span,
    percent,
  };
}

/** 이번 주 개인 목표(300 XP) 게이지 */
export function getWeeklyGoal(weeklyXp) {
  const xp = Math.max(0, num(weeklyXp));
  const goal = REWARDS_RULES.weeklyGoalXp;
  return {
    xp,
    goal,
    percent: Math.max(0, Math.min(100, Math.round((xp / goal) * 100))),
    done: xp >= goal,
    remaining: Math.max(0, goal - xp),
  };
}

/** 30일 완주 목표 — 지금 연속 일수 기준 */
export function getChallengeProgress(state) {
  const st = normalizeRewards(state);
  const total = REWARDS_RULES.challengeDays;
  const days = Math.max(0, Math.min(total, st.streak));
  return { days, total, percent: Math.round((days / total) * 100), done: days >= total };
}

/** 이번 주 월~일 도장 현황 (월요일부터) */
export function getWeekStamps(state, nowMs = Date.now()) {
  const st = normalizeRewards(state);
  const today = kstDayKey(nowMs);
  return weekDayKeys(nowMs).map((key) => ({
    key,
    stamped: !!st.studyDays[key],
    stampedByAttendance: !!(st.daily[key] && st.daily[key].attendance),
    isToday: key === today,
    isFuture: key > today,
  }));
}

export function isStampedToday(state, nowMs = Date.now()) {
  const st = normalizeRewards(state);
  const d = st.daily[kstDayKey(nowMs)];
  return !!(d && d.attendance);
}

export function hasStudiedToday(state, nowMs = Date.now()) {
  return !!normalizeRewards(state).studyDays[kstDayKey(nowMs)];
}

/** 마일스톤 배지 현황 */
export function getMilestones(state) {
  const st = normalizeRewards(state);
  return MILESTONES.map((m) => ({
    ...m,
    earned: st.milestones.includes(m.id),
    achieved: st.streak >= m.days,
  }));
}

/** 상점 현황 — 슬롯별 아이템 + 보유/적용 여부 */
export function getShopView(state) {
  const st = normalizeRewards(state);
  const bySlot = {};
  for (const slot of SHOP_SLOTS) {
    bySlot[slot] = SHOP_ITEMS.filter((i) => i.slot === slot).map((i) => ({
      ...i,
      owned: st.unlocked.includes(i.id),
      equipped: st.equipped[slot] === i.id,
      affordable: st.stars >= i.cost,
      need: Math.max(0, i.cost - st.stars),
    }));
  }
  return { stars: st.stars, unlockedCount: st.unlocked.length, totalCount: SHOP_ITEMS.length, bySlot };
}

/* ───────────────────────── 브라우저 저장소 (localStorage 전용) ───────────────────────── */

function hasStorage() {
  try {
    return typeof localStorage !== "undefined" && localStorage !== null;
  } catch (e) {
    return false;
  }
}

function readStored() {
  if (!hasStorage()) return null;
  try {
    const raw = localStorage.getItem(REWARDS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

export function loadRewards() {
  return normalizeRewards(readStored());
}

export function saveRewards(state) {
  const st = normalizeRewards(state);
  if (hasStorage()) {
    try {
      localStorage.setItem(REWARDS_STORAGE_KEY, JSON.stringify(st));
    } catch (e) {
      /* 저장 실패(용량·프라이빗 모드) — 화면은 그대로 동작 */
    }
  }
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent(REWARDS_EVENT));
    }
  } catch (e) {
    /* 알림 실패는 무시 */
  }
  return st;
}

/** 오늘의 도장 찍기 (버튼) */
export function recordAttendance(nowMs = Date.now()) {
  const res = applyAttendance(loadRewards(), nowMs);
  if (res.ok) saveRewards(res.state);
  return res;
}

/** 게임·퀴즈 완료 — 어디서 불려도 절대 throw 하지 않는다 */
export function recordGameComplete(info = {}, nowMs = Date.now()) {
  try {
    const res = applyGameComplete(loadRewards(), info, nowMs);
    if (res.ok) saveRewards(res.state);
    return res;
  } catch (e) {
    return { ok: false, state: loadRewards(), event: null };
  }
}

/** 오답노트 복습 완료 — 절대 throw 하지 않는다 */
export function recordReviewComplete(nowMs = Date.now()) {
  try {
    const res = applyReviewComplete(loadRewards(), nowMs);
    if (res.ok) saveRewards(res.state);
    return res;
  } catch (e) {
    return { ok: false, state: loadRewards(), event: null };
  }
}

export function buyShopItem(itemId) {
  const res = applyBuyItem(loadRewards(), itemId);
  if (res.ok) saveRewards(res.state);
  return res;
}

export function equipShopItem(itemId) {
  const res = applyEquipItem(loadRewards(), itemId);
  if (res.ok) saveRewards(res.state);
  return res;
}

/** 처음 진입 3단계 안내 — 한 번 확인하면 다시 자동으로 뜨지 않는다 */
export function isRewardsTutorialDone() {
  if (!hasStorage()) return false;
  try {
    return localStorage.getItem(REWARDS_TUTORIAL_KEY) === "1";
  } catch (e) {
    return false;
  }
}

export function markRewardsTutorialDone() {
  if (!hasStorage()) return;
  try {
    localStorage.setItem(REWARDS_TUTORIAL_KEY, "1");
  } catch (e) {
    /* 무시 */
  }
}

export function subscribeRewards(fn) {
  if (typeof window === "undefined" || typeof window.addEventListener !== "function") return () => {};
  const handler = () => {
    try {
      fn(loadRewards());
    } catch (e) {
      /* 무시 */
    }
  };
  window.addEventListener(REWARDS_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(REWARDS_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}

/** 테스트 전용 — 저장소 초기화 (앱 코드에서는 부르지 않는다) */
export function resetRewardsForTests() {
  if (!hasStorage()) return;
  try {
    localStorage.removeItem(REWARDS_STORAGE_KEY);
    localStorage.removeItem(REWARDS_TUTORIAL_KEY);
  } catch (e) {
    /* 무시 */
  }
}
