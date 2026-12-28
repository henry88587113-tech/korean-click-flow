/**
 * kc2027Growth.js — 📈 학생용 「나의 향상 그래프」 집계 (순수 모듈 · Node/browser 공용)
 *
 * · student_history/{key}.sessions (5대 앱 공용 통합 이력 · 최신순) → 주차별 정확도·풀이량 시리즈
 * · 5대 앱 합산: 말문클릭 · 말문 3D · 배틀링고 · 읽기클릭 · 한영 입트임
 *   (앱 코드: malmun · malmun+lingo_match|word_rain(3D) · battlelingo · readclick · drive_tikitaka)
 * · level_tests(pre/mid4/mid8/post12) 병합(접수판 미러 → student_history) · 동일 난이도 비교(gain %p)
 * · 가짜 숫자를 만들지 않는다 — 기록이 없으면 빈 시리즈를 그대로 돌려주고 화면은 정직한 안내를 띄운다.
 */
import { KC2027_STAGES, stageForNow } from "./kc2027LevelTest.js";

export const KC2027_APP_TILES = [
  { id: "malmun", emoji: "💬", color: "#d97706", ko: "말문클릭", en: "Malmun Click" },
  { id: "malmun3d", emoji: "🧊", color: "#0284c7", ko: "말문 3D", en: "Malmun 3D" },
  { id: "battlelingo", emoji: "⚔️", color: "#2563eb", ko: "배틀링고", en: "BattleLingo" },
  { id: "readclick", emoji: "📖", color: "#5b5bd6", ko: "읽기클릭", en: "ReadClick" },
  { id: "drive_tikitaka", emoji: "🎙️", color: "#e11d48", ko: "한영 입트임", en: "KO·EN Speak" },
];
export const KC2027_APP_TILE_IDS = KC2027_APP_TILES.map((t) => t.id);

function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
function round1(v) { return Math.round(v * 10) / 10; }
function round0(v) { return Math.round(v); }

/** 세션 1개 → 5대 앱 타일 키 (그 밖은 'other') */
export function appTileOfSession(s) {
  const site = String((s && s.site) || "");
  const game = String((s && s.game) || "");
  if (site === "malmun3d") return "malmun3d";
  if (site === "malmun") {
    if (game === "lingo_match" || game === "word_rain") return "malmun3d"; // 말문 3D(말문 월드) 게임
    return "malmun";
  }
  if (site === "battlelingo") return "battlelingo";
  if (site === "readclick") return "readclick";
  if (site === "drive_tikitaka") return "drive_tikitaka";
  return "other";
}

/** KST 날짜 문자열(YYYY-MM-DD) → 그 날이 속한 ISO 주차 키(예: 2027-W02) · 월요일 시작 */
export function isoWeekKeyOfDate(dayStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dayStr || ""));
  if (!m) return "";
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return "";
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow); // 목요일 기준 ISO 주
  const year = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** ISO 주차 키 → 그 주 월요일 날짜(YYYY-MM-DD) */
export function weekStartOfIsoWeek(weekKey) {
  const m = /^(\d{4})-W(\d{2})$/.exec(String(weekKey || ""));
  if (!m) return "";
  const year = Number(m[1]);
  const week = Number(m[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7;
  const mondayW1 = new Date(jan4.getTime() - (jan4Dow - 1) * 86400000);
  const monday = new Date(mondayW1.getTime() + (week - 1) * 7 * 86400000);
  const p = (n) => String(n).padStart(2, "0");
  return `${monday.getUTCFullYear()}-${p(monday.getUTCMonth() + 1)}-${p(monday.getUTCDate())}`;
}

function sessionDay(s) {
  const d = String((s && s.d) || "");
  if (/^\d{4}-\d{2}-\d{2}/.test(d)) return d.slice(0, 10);
  const at = Date.parse((s && s.at) || "");
  if (!Number.isFinite(at)) return "";
  const k = new Date(at + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())}`;
}

function sessionItems(s) { return Math.max(0, Math.round(num(s && (s.total != null ? s.total : s.items)))); }
function sessionMinutes(s) { const m = num(s && (s.min != null ? s.min : s.minutes)); return m > 720 ? 0 : Math.max(0, m); }
function sessionAcc(s) { return Math.max(0, Math.min(100, num(s && (s.acc != null ? s.acc : s.accuracy)))); }

/**
 * 주차별 시리즈 (오래된 주 → 최신 주)
 * @returns {{week:string, weekStart:string, weekLabel:string, count:number, items:number, minutes:number, accuracy:number}[]}
 */
export function buildWeeklySeries(sessions = []) {
  const map = new Map();
  for (const s of Array.isArray(sessions) ? sessions : []) {
    const day = sessionDay(s);
    if (!day) continue;
    const week = isoWeekKeyOfDate(day);
    if (!week) continue;
    const cur = map.get(week) || { week, count: 0, items: 0, minutes: 0, wAcc: 0, wSum: 0 };
    const total = sessionItems(s);
    const w = Math.max(1, total);
    cur.count += 1;
    cur.items += total;
    cur.minutes += sessionMinutes(s);
    cur.wAcc += sessionAcc(s) * w;
    cur.wSum += w;
    map.set(week, cur);
  }
  return Array.from(map.values())
    .sort((a, b) => String(a.week).localeCompare(String(b.week)))
    .map((c) => {
      const weekStart = weekStartOfIsoWeek(c.week);
      return {
        week: c.week,
        weekStart,
        weekLabel: weekStart ? `${weekStart.slice(5, 7)}/${weekStart.slice(8, 10)}` : c.week,
        count: c.count,
        items: c.items,
        minutes: c.minutes,
        accuracy: c.wSum > 0 ? round0(c.wAcc / c.wSum) : 0,
      };
    });
}

/** 전체 요약 — 기록 0이면 전부 0 / deltaPp null */
export function summarizeGrowth(sessions = []) {
  const list = Array.isArray(sessions) ? sessions : [];
  const series = buildWeeklySeries(list);
  let items = 0; let minutes = 0; let wAcc = 0; let wSum = 0;
  const days = new Set();
  for (const s of list) {
    const total = sessionItems(s);
    const w = Math.max(1, total);
    items += total;
    minutes += sessionMinutes(s);
    wAcc += sessionAcc(s) * w;
    wSum += w;
    const day = sessionDay(s);
    if (day) days.add(day);
  }
  const avgAccuracy = wSum > 0 ? round0(wAcc / wSum) : 0;
  const firstAcc = series.length ? series[0].accuracy : null;
  const lastAcc = series.length ? series[series.length - 1].accuracy : null;
  const deltaPp = series.length >= 2 ? lastAcc - firstAcc : null;
  return {
    count: list.length,
    items,
    minutes,
    avgAccuracy,
    activeDays: days.size,
    activeWeeks: series.length,
    firstAcc,
    lastAcc,
    deltaPp,
    series,
  };
}

/** 5대 앱별 타일 합계 (+ 기타) */
export function summarizeAppTiles(sessions = []) {
  const acc = {};
  for (const id of KC2027_APP_TILE_IDS) acc[id] = { id, count: 0, items: 0, minutes: 0, wAcc: 0, wSum: 0 };
  const other = { id: "other", count: 0, items: 0, minutes: 0 };
  for (const s of Array.isArray(sessions) ? sessions : []) {
    const id = appTileOfSession(s);
    const total = sessionItems(s);
    const w = Math.max(1, total);
    if (id === "other") {
      other.count += 1; other.items += total; other.minutes += sessionMinutes(s);
      continue;
    }
    const t = acc[id];
    t.count += 1; t.items += total; t.minutes += sessionMinutes(s);
    t.wAcc += sessionAcc(s) * w; t.wSum += w;
  }
  const tiles = KC2027_APP_TILES.map((meta) => {
    const t = acc[meta.id];
    return { ...meta, count: t.count, items: t.items, minutes: t.minutes, accuracy: t.wSum > 0 ? round0(t.wAcc / t.wSum) : null };
  });
  let count = 0; let items = 0; let minutes = 0; let wAcc = 0; let wSum = 0;
  for (const id of KC2027_APP_TILE_IDS) {
    const t = acc[id];
    count += t.count; items += t.items; minutes += t.minutes; wAcc += t.wAcc; wSum += t.wSum;
  }
  return {
    tiles,
    five: { count, items, minutes, accuracy: wSum > 0 ? round0(wAcc / wSum) : null },
    other: { ...other, accuracy: null },
  };
}

/* ───────────── 레벨테스트(pre/mid4/mid8/post12) 병합 · 비교 ───────────── */

function normalizeTestRecord(raw, stage) {
  if (!raw || typeof raw !== "object") return null;
  const score = num(raw.score);
  const total = num(raw.total);
  if (!total && !num(raw.accuracy)) return null;
  const accuracy = raw.accuracy != null && raw.accuracy !== ""
    ? round1(Math.max(0, Math.min(100, num(raw.accuracy))))
    : round1(total > 0 ? (score / total) * 100 : 0);
  return {
    stage: String(stage || raw.stage || ""),
    score,
    total,
    accuracy,
    form_id: String(raw.form_id || "").trim(),
    difficulty: String(raw.difficulty || "").trim().toLowerCase(),
    taken_at: String(raw.taken_at || ""),
    exam_id: String(raw.exam_id || ""),
  };
}

/**
 * 여러 출처(접수판 미러 → student_history)의 level_tests 를 단계별 병합 — 앞 출처 우선.
 * (research-engine `merge_tests(app, history)` 와 같은 순서)
 */
export function mergeLevelTests(...sources) {
  const out = {};
  for (const stage of KC2027_STAGES) {
    out[stage] = null;
    for (const src of sources) {
      if (out[stage]) break;
      if (!src || typeof src !== "object") continue;
      const rec = normalizeTestRecord(src[stage], stage);
      if (rec) out[stage] = rec;
    }
  }
  return out;
}

/**
 * 동일 난이도 비교 가능 여부 (research-engine `comparable` 와 같은 규칙)
 * form_id 둘 다 있으면 같아야 · 없으면 difficulty 둘 다 있고 같아야 · 둘 다 없으면 비교 안 함
 */
export function isComparableTest(a, b) {
  if (!a || !b) return false;
  if (a.form_id && b.form_id) return a.form_id === b.form_id;
  if (a.difficulty && b.difficulty) return a.difficulty === b.difficulty;
  return false;
}

/** Pre 대비 비교 가능한 가장 늦은 단계(post12 → mid8 → mid4)의 향상 %p. 없으면 null */
export function computePrePostGain(tests) {
  const pre = tests && tests.pre;
  if (!pre) return null;
  for (const stage of ["post12", "mid8", "mid4"]) {
    const t = tests && tests[stage];
    if (t && isComparableTest(pre, t)) {
      return {
        stage,
        preAccuracy: pre.accuracy,
        toAccuracy: t.accuracy,
        gainPp: round1(t.accuracy - pre.accuracy),
      };
    }
  }
  return null;
}

/**
 * 단계별 상태판 — 지금 단계(current) · 완료(record 있음) · 예정
 * @returns {{current:string, daysSincePre:number|null, daysToNextStage:number|null, nextStage:string,
 *            stages:{id:string, has:boolean, record:object|null, state:'done'|'current'|'upcoming'}[]}}
 */
export function buildStagePlan(tests, nowMs = Date.now()) {
  const t = tests || {};
  const preTaken = t.pre && t.pre.taken_at ? t.pre.taken_at : "";
  const s = stageForNow(preTaken, nowMs);
  const stages = KC2027_STAGES.map((id) => {
    const record = t[id] || null;
    let state = "upcoming";
    if (id === s.stage) state = record ? "done" : "current";
    else if (record) state = "done";
    else if (preTaken && KC2027_STAGES.indexOf(id) < KC2027_STAGES.indexOf(s.stage)) state = "missed";
    return { id, has: !!record, record, state };
  });
  return { current: s.stage, daysSincePre: s.daysSincePre, daysToNextStage: s.daysToNextStage, nextStage: s.nextStage, stages };
}

/** 연구 동의 상태 정규화 (동의 = true 만) */
export function normalizeConsent(flags = {}) {
  const on = flags.research_consent === true || flags.consent === true;
  return { on, at: String(flags.research_consent_at || flags.at || ""), version: String(flags.research_consent_version || flags.version || "2027-v1") };
}

/** 날짜 문자열(KST ISO) → 짧은 표시 (2027.01.05) — 화면용 */
export function formatTestDate(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "";
  const k = new Date(ms + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${k.getUTCFullYear()}.${p(k.getUTCMonth() + 1)}.${p(k.getUTCDate())}`;
}
