/**
 * adminUnifiedHistory.js — 📊 관리자 「전체 학생 통합 이력 (5대 앱 합산)」 순수 집계 모듈
 *
 * 읽기 전용 · ₩0 · 브라우저/Node 공용 (부수효과 없음 · 네트워크 없음)
 *   · student_history/{key} (playon-academy · 5대 앱 공용 문서) 를 학생 1명 = 한 줄로 합산
 *   · 5대 앱 미니 칸: 말문클릭(한글 소리 룰렛 포함) · 말문 3D · 배틀링고 · 읽기클릭 · 한영 입트임 (+ 기타 = 영고 등)
 *       → 학생용 「나의 향상 그래프」(kc2027Growth.appTileOfSession) 와 같은 분류 규칙을 그대로 쓴다.
 *   · 반 배정: 접수판(recruit_applications_2027) placement/class_id → student_history.placement.class_id
 *   · 레벨테스트: mergeLevelTests(app → history) · Pre→Mid4→Mid8→Post12 · 향상폭(computePrePostGain, 동일 난이도만)
 *   · 연구 동의: 접수판 또는 student_history 의 research_consent === true
 *   · 경고 단계: kct_penalties 이벤트를 시간순 재생(warning +1 · undo −1 · permanent · reinstate) — 못 읽으면 null
 *   · 테스트 키(c_lingolive* · c_test* · c_qa* · c_demo* · c_sample*)는 연구 엔진과 같은 규칙으로 제외하고 건수만 따로 센다.
 *   · 가짜 숫자를 만들지 않는다 — 기록이 없으면 0 / — 로 그대로 보여 준다.
 */
import { KC2027_STAGES, normalizeClassId } from "./kc2027LevelTest.js";
import {
  KC2027_APP_TILES,
  appTileOfSession,
  computePrePostGain,
  formatTestDate,
  mergeLevelTests,
  normalizeConsent,
  summarizeAppTiles,
  summarizeGrowth,
} from "./kc2027Growth.js";
import { SITE_META, emailToKey, gameLabelOf } from "./unifiedHistory.js";
import { cleanEmail } from "./recruit2027.js";
import { CLASS60_SKILLS, CLASS60_HOMEWORK_GAME_LABELS, snsConsentOf } from "./class60Flow.js";

/** 연구 엔진(generate_growth_report.py)과 같은 테스트 키 규칙 */
export const TEST_KEY_RE = /^c_(lingolive|test|qa|demo|sample)/i;

export function isTestKey(key) {
  return !!key && TEST_KEY_RE.test(String(key));
}

export const APP_TILE_LABEL = Object.fromEntries(KC2027_APP_TILES.map((t) => [t.id, t.ko]));
export const APP_TILE_META = Object.fromEntries(KC2027_APP_TILES.map((t) => [t.id, t]));
export const APP_TILE_SHORT = {
  malmun: "말문",
  malmun3d: "3D",
  battlelingo: "배틀",
  readclick: "읽기",
  drive_tikitaka: "입트임",
};

/** 세션 site → 사람이 읽는 앱 이름 (5대 앱 밖: younggo → 영고 등) */
export function siteLabelOf(site) {
  const s = String(site || "");
  if (s === "malmun") return "말문클릭";
  const meta = SITE_META[s];
  return meta ? meta.name : (s || "기타");
}

const CLASS_LABEL = { BEGINNER: "초급", INTERMEDIATE: "중급" };
export function classLabelOf(classId) {
  return CLASS_LABEL[classId] || "미배정";
}

const DAY_MS = 86400000;

/** KST 날짜 키(YYYY-MM-DD) → 그날 0시(UTC 기준일) ms */
function kstDayMs(dayStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dayStr || ""));
  if (!m) return NaN;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/** KST 기준 오늘 날짜 문자열 */
export function kstDayOf(ms = Date.now()) {
  const d = new Date(Number(ms) + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

/** ms → 두 날짜 사이 일수 (KST 달력일 기준, 과거면 양수) */
export function daysSinceKst(isoOrMs, nowMs = Date.now()) {
  const ms = typeof isoOrMs === "number" ? isoOrMs : Date.parse(isoOrMs || "");
  if (!Number.isFinite(ms)) return null;
  const a = kstDayMs(kstDayOf(ms));
  const b = kstDayMs(kstDayOf(nowMs));
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.round((b - a) / DAY_MS));
}

/** ISO → KST 표시 "12.28 21:05" */
export function formatKstDateTime(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "";
  const k = new Date(ms + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(k.getUTCMonth() + 1)}.${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())}`;
}

/** kct_penalties 이벤트(학생 1명 분)를 시간순으로 재생 → 경고 단계 */
export function summarizePenaltyEvents(events = []) {
  const list = (Array.isArray(events) ? events : [])
    .filter((p) => p && typeof p === "object")
    .slice()
    .sort((a, b) => (Number(a.created_ts) || Date.parse(a.created_at || "") || 0) - (Number(b.created_ts) || Date.parse(b.created_at || "") || 0));
  let warnings = 0;
  let permanent = false;
  for (const ev of list) {
    const kind = String(ev.kind || (Number(ev.delta) > 0 ? "warning" : "")).toLowerCase();
    if (kind === "warning") warnings += 1;
    else if (kind === "undo") warnings = Math.max(0, warnings - 1);
    else if (kind === "permanent") permanent = true;
    else if (kind === "reinstate") permanent = false;
  }
  const stageKey = permanent ? "EXPELLED" : warnings >= 3 ? "WARN3" : warnings === 2 ? "WARN2" : warnings === 1 ? "WARN1" : "NORMAL";
  const label = { NORMAL: "정상", WARN1: "경고 1", WARN2: "경고 2", WARN3: "경고 3", EXPELLED: "영구제적" }[stageKey];
  return { warnings, permanent, stageKey, label, count: list.length };
}

/** kct_penalties 문서 배열 → student_uid 별 단계 맵 */
export function buildPenaltyMap(penalties) {
  const map = new Map();
  if (!Array.isArray(penalties)) return map;
  const byUid = new Map();
  for (const p of penalties) {
    if (!p || typeof p !== "object") continue;
    const uid = String(p.student_uid || "").trim();
    if (!uid) continue;
    const arr = byUid.get(uid) || [];
    arr.push(p);
    byUid.set(uid, arr);
  }
  for (const [uid, arr] of byUid.entries()) map.set(uid, summarizePenaltyEvents(arr));
  return map;
}

/** hangul_stamps 맵 → 도장 개수 (0~140 · 잘못된 값은 0) */
export function countHangulStamps(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return 0;
  return Math.min(140, Object.keys(raw).length);
}

/** 같은 학생의 지원서 여러 개 중 하나 고르기 — 반려 아닌 것 우선, 그다음 최신 */
function pickApplication(list) {
  const arr = (list || []).slice().sort((a, b) => String(b.created_date || b.updated_at || "").localeCompare(String(a.created_date || a.updated_at || "")));
  return arr.find((a) => String(a.status || "") !== "rejected") || arr[0] || null;
}

/**
 * student_history · 접수판 · 사용자 · 승인 · 패널티 → 학생별 한 줄 요약
 * @param {object} src { historyDocs, applications, users, approvals, penalties, nowMs }
 * @returns {{rows: object[], meta: object}}
 */
export function buildStudentRows(src = {}) {
  const historyDocs = Array.isArray(src.historyDocs) ? src.historyDocs : [];
  const applications = Array.isArray(src.applications) ? src.applications : [];
  const users = Array.isArray(src.users) ? src.users : [];
  const approvals = Array.isArray(src.approvals) ? src.approvals : [];
  const penalties = Array.isArray(src.penalties) ? src.penalties : null;
  const sessionReviews = Array.isArray(src.sessionReviews) ? src.sessionReviews : [];
  const nowMs = Number.isFinite(Number(src.nowMs)) ? Number(src.nowMs) : Date.now();

  /* 1) student_history — 테스트 키는 빼고 키별로 */
  const histByKey = new Map();
  let testKeyCount = 0;
  for (const doc of historyDocs) {
    if (!doc || typeof doc !== "object") continue;
    const key = String(doc.key || doc.__id || "").trim();
    if (!key) continue;
    if (isTestKey(key)) { testKeyCount += 1; continue; }
    histByKey.set(key, doc);
  }

  /* 2) users (korean-click-flow) — uid → 이메일·이름, 이메일 키 → 이름 */
  const userByUid = new Map();
  const userByKey = new Map();
  for (const u of users) {
    if (!u || typeof u !== "object") continue;
    const uid = String(u.owner_user_id || u.id || u.uid || "").trim();
    const email = cleanEmail(u.email);
    const name = String(u.full_name || u.display_name || u.name || "").trim();
    if (uid) userByUid.set(uid, { uid, email, name });
    if (email) {
      const k = emailToKey(email);
      if (k && !userByKey.has(k)) userByKey.set(k, { uid, email, name });
    }
  }

  /* 3) 접수판 — 이메일 해시 키로 묶기 */
  const appsByKey = new Map();
  let rejectedAppCount = 0;
  for (const app of applications) {
    if (!app || typeof app !== "object") continue;
    const email = cleanEmail(app.owner_email || app.email);
    const key = email ? emailToKey(email) : "";
    if (String(app.status || "") === "rejected") rejectedAppCount += 1;
    if (!key) continue;
    const arr = appsByKey.get(key) || [];
    arr.push(app);
    appsByKey.set(key, arr);
  }

  /* 4) 정식 승인 (kcc_2027_approvals/{uid}) */
  const approvalByUid = new Map();
  for (const a of approvals) {
    if (!a || typeof a !== "object") continue;
    const uid = String(a.owner_user_id || a.uid || a.id || "").trim();
    if (uid) approvalByUid.set(uid, a);
  }

  /* 5) 패널티 (kct_penalties) — student_uid 별 단계 */
  const penaltyByUid = buildPenaltyMap(penalties);

  /* 6) 학생 집합 = student_history 실키 ∪ (반려 아닌) 2027 지원서 키 */
  const keys = new Set(histByKey.keys());
  for (const [key, list] of appsByKey.entries()) {
    const app = pickApplication(list);
    if (app && String(app.status || "") !== "rejected") keys.add(key);
  }

  const rows = [];
  for (const key of keys) {
    const hist = histByKey.get(key) || null;
    const app = pickApplication(appsByKey.get(key) || []) || null;
    const user = userByKey.get(key) || null;
    const uid = String((app && app.owner_user_id) || (user && user.uid) || "").trim();
    const approval = uid ? approvalByUid.get(uid) || null : null;

    const email = cleanEmail((app && (app.owner_email || app.email)) || (user && user.email) || "");
    let name = String((app && app.name) || (user && user.name) || "").trim();
    if (!name) {
      name = email ? email.split("@")[0] : (key.startsWith("c_") ? `코드 ${key.slice(2).toUpperCase()}` : `학생 ${key.slice(2, 8)}`);
    }

    const sessions = (hist && Array.isArray(hist.sessions) ? hist.sessions : []).filter((s) => s && typeof s === "object");
    const growth = summarizeGrowth(sessions);
    const appSum = summarizeAppTiles(sessions);

    // 가중 정확도(코호트 평균용) — summarizeGrowth 와 같은 가중치(max(1,total))
    let wAccSum = 0;
    let wSum = 0;
    for (const s of sessions) {
      const t = Math.max(0, Math.round(Number(s.total != null ? s.total : s.items) || 0));
      const w = Math.max(1, t);
      const acc = Math.max(0, Math.min(100, Number(s.acc != null ? s.acc : s.accuracy) || 0));
      wAccSum += acc * w;
      wSum += w;
    }

    const levelTests = mergeLevelTests(app && app.level_tests, hist && hist.level_tests);
    const gain = computePrePostGain(levelTests);

    const cons = normalizeConsent({
      research_consent: (app && app.research_consent === true) || (hist && hist.research_consent === true),
      research_consent_at: (hist && hist.research_consent_at) || (app && app.research_consent_at) || "",
      research_consent_version: (hist && hist.research_consent_version) || (app && app.research_consent_version) || "2027-v1",
    });

    const classId = normalizeClassId(
      (app && app.placement && app.placement.class_id) || (app && app.class_id) || (hist && hist.placement && hist.placement.class_id) || ""
    );

    const approved = (approval && approval.approved === true) || (app && String(app.status || "") === "assigned");
    const appStatus = app ? String(app.status || "received") : "";
    const isApplicant = !!app && appStatus !== "rejected";
    const is2027 = !!approved || isApplicant;
    const roleLabel = approved ? "정식" : isApplicant ? "지원자" : (appStatus === "rejected" ? "반려" : "");

    // 최근 학습
    let lastAt = "";
    for (const s of sessions) {
      const at = String(s.at || "");
      if (at && (!lastAt || Date.parse(at) > Date.parse(lastAt))) lastAt = at;
    }
    const lastDay = lastAt ? kstDayOf(Date.parse(lastAt)) : "";
    const daysSinceLast = lastAt ? daysSinceKst(lastAt, nowMs) : null;

    const penalty = uid ? penaltyByUid.get(uid) || null : null;

    const recentSessions = sessions
      .map((s) => {
        const tile = appTileOfSession(s);
        const site = String(s.site || "");
        return {
          id: String(s.id || `${site}:${s.at || ""}:${s.game || ""}`),
          at: String(s.at || ""),
          d: String(s.d || (s.at ? kstDayOf(Date.parse(s.at)) : "")),
          site,
          game: String(s.game || ""),
          appId: tile,
          appLabel: tile === "other" ? siteLabelOf(site) : (APP_TILE_LABEL[tile] || siteLabelOf(site)),
          gameLabel: gameLabelOf(s.game),
          score: Math.max(0, Math.round(Number(s.score) || 0)),
          total: Math.max(0, Math.round(Number(s.total) || 0)),
          acc: Math.max(0, Math.min(100, Math.round(Number(s.acc != null ? s.acc : s.accuracy) || 0))),
          min: Math.max(0, Math.round(Number(s.min != null ? s.min : s.minutes) || 0)),
        };
      })
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));

    rows.push({
      key,
      uid,
      name,
      email,
      roleLabel,
      approved: !!approved,
      is2027,
      appStatus,
      classId,
      classLabel: classLabelOf(classId),
      growth: {
        count: growth.count,
        items: growth.items,
        minutes: growth.minutes,
        avgAccuracy: growth.avgAccuracy,
        activeDays: growth.activeDays,
        activeWeeks: growth.activeWeeks,
      },
      accWeighted: wSum > 0 ? Math.round(wAccSum / wSum) : null,
      wAccSum,
      wSum,
      tiles: appSum.tiles,
      apps: appSum.five,
      other: appSum.other,
      hangulStamps: countHangulStamps(hist && hist.hangul_stamps),
      levelTests,
      gain,
      hasTests: KC2027_STAGES.some((st) => !!levelTests[st]),
      consent: cons,
      penalty,
      lastAt,
      lastDay,
      daysSinceLast,
      sessions: recentSessions,
    });
  }

  /* 7) 🎬 60분 수업 후기(kc2027_session_reviews) 를 학생 줄에 붙인다 — uid 우선, 없으면 이메일 */
  attachClass60ToRows(rows, sessionReviews, nowMs);

  for (const row of rows) {
    row.traffic = trafficLightOf(row);
  }

  rows.sort((a, b) => b.growth.items - a.growth.items || b.growth.count - a.growth.count || String(a.name).localeCompare(String(b.name), "ko"));

  return {
    rows,
    meta: {
      testKeyCount,
      historyRawCount: historyDocs.length,
      applicationCount: applications.length,
      rejectedAppCount,
      approvalCount: approvals.length,
      penaltiesReadable: penalties !== null,
      penaltyEvents: penalties ? penalties.length : 0,
      fetchedAt: nowMs,
    },
  };
}

/* ───────────────────────────── 필터 · 정렬 ───────────────────────────── */

export const FILTER_DEFS = [
  { id: "all", label: "전체" },
  { id: "2027", label: "2027 정식·지원자" },
  { id: "consent", label: "연구 동의자만" },
  { id: "beginner", label: "초급" },
  { id: "intermediate", label: "중급" },
  { id: "inactive3", label: "3일 이상 미접속" },
];

export const SORT_DEFS = [
  { id: "items", label: "열심히 한 순 (총 문항)" },
  { id: "accuracy", label: "정확도 높은 순" },
  { id: "recent", label: "최근 학습 순" },
  { id: "gain", label: "향상폭(Post−Pre) 순" },
];

/** 필터 — 단일 선택 + 검색어(이름·이메일·키) */
export function filterRows(rows = [], { filter = "all", q = "" } = {}) {
  const query = String(q || "").trim().toLowerCase();
  return (Array.isArray(rows) ? rows : []).filter((r) => {
    if (filter === "2027" && !r.is2027) return false;
    if (filter === "consent" && !(r.consent && r.consent.on)) return false;
    if (filter === "beginner" && r.classId !== "BEGINNER") return false;
    if (filter === "intermediate" && r.classId !== "INTERMEDIATE") return false;
    if (filter === "inactive3" && !(r.daysSinceLast == null || r.daysSinceLast >= 3)) return false;
    if (query) {
      const hay = `${r.name || ""} ${r.email || ""} ${r.key || ""}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

/** 정렬 — 4가지 */
export function sortRows(rows = [], sort = "items") {
  const list = (Array.isArray(rows) ? rows : []).slice();
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), "ko");
  if (sort === "accuracy") {
    return list.sort((a, b) => {
      const av = a.growth.count > 0 && a.accWeighted != null ? a.accWeighted : -1;
      const bv = b.growth.count > 0 && b.accWeighted != null ? b.accWeighted : -1;
      return bv - av || b.growth.items - a.growth.items || byName(a, b);
    });
  }
  if (sort === "recent") {
    return list.sort((a, b) => String(b.lastAt || "").localeCompare(String(a.lastAt || "")) || b.growth.items - a.growth.items || byName(a, b));
  }
  if (sort === "gain") {
    return list.sort((a, b) => {
      const av = a.gain ? a.gain.gainPp : -Infinity;
      const bv = b.gain ? b.gain.gainPp : -Infinity;
      if (av === bv) return b.growth.items - a.growth.items || byName(a, b);
      return bv - av;
    });
  }
  // items (열심히 한 순 · 총 문항)
  return list.sort((a, b) => b.growth.items - a.growth.items || b.growth.count - a.growth.count || byName(a, b));
}

/** 상단 요약 카드 5칸 + 코호트 합계 */
export function summarizeCohort(rows = [], meta = {}) {
  const list = Array.isArray(rows) ? rows : [];
  let plays = 0;
  let items = 0;
  let minutes = 0;
  let wAcc = 0;
  let wSum = 0;
  let consentStudents = 0;
  let activeStudents = 0;
  const appTotals = Object.fromEntries(KC2027_APP_TILES.map((t) => [t.id, 0]));
  appTotals.other = 0;
  for (const r of list) {
    plays += r.growth.count;
    items += r.growth.items;
    minutes += r.growth.minutes;
    wAcc += r.wAccSum || 0;
    wSum += r.wSum || 0;
    if (r.consent && r.consent.on) consentStudents += 1;
    if (r.growth.count > 0) activeStudents += 1;
    for (const t of r.tiles || []) appTotals[t.id] = (appTotals[t.id] || 0) + t.count;
    appTotals.other += (r.other && r.other.count) || 0;
  }
  return {
    students: list.length,
    activeStudents,
    plays,
    items,
    minutes,
    avgAccuracy: wSum > 0 ? Math.round(wAcc / wSum) : null,
    consentStudents,
    appTotals,
    testKeyCount: Number(meta.testKeyCount) || 0,
    applicationCount: Number(meta.applicationCount) || 0,
    rejectedAppCount: Number(meta.rejectedAppCount) || 0,
  };
}

/* ───────────────────────────── CSV (UTF-8 BOM · 엑셀 한글 깨짐 방지) ───────────────────────────── */

export function csvEscape(v) {
  const s = String(v == null ? "" : v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_COLUMNS = [
  "학생명",
  "이메일",
  "통합이력키",
  "2027구분",
  "반",
  "총판수",
  "총문항",
  "평균정확도(%)",
  "총학습분",
  "말문클릭(판)",
  "말문3D(판)",
  "배틀링고(판)",
  "읽기클릭(판)",
  "한영입트임(판)",
  "기타(판)",
  "한글소리룰렛도장(/140)",
  "Pre(%)",
  "Mid4(%)",
  "Mid8(%)",
  "Post12(%)",
  "향상폭(%p)",
  "연구동의",
  "경고단계",
  "최근학습일",
];

function tileCount(row, id) {
  const t = (row.tiles || []).find((x) => x.id === id);
  return t ? t.count : 0;
}

function testAcc(row, stage) {
  const t = row.levelTests && row.levelTests[stage];
  return t && t.accuracy != null ? t.accuracy : "";
}

/** 현재 필터 결과 전체 → CSV 문자열 (맨 앞 BOM 포함) */
export function buildCsv(rows = []) {
  const lines = [CSV_COLUMNS.map(csvEscape).join(",")];
  for (const r of Array.isArray(rows) ? rows : []) {
    lines.push([
      r.name,
      r.email,
      r.key,
      r.roleLabel,
      r.classLabel,
      r.growth.count,
      r.growth.items,
      r.growth.count > 0 ? r.growth.avgAccuracy : "",
      r.growth.minutes,
      tileCount(r, "malmun"),
      tileCount(r, "malmun3d"),
      tileCount(r, "battlelingo"),
      tileCount(r, "readclick"),
      tileCount(r, "drive_tikitaka"),
      (r.other && r.other.count) || 0,
      r.hangulStamps,
      testAcc(r, "pre"),
      testAcc(r, "mid4"),
      testAcc(r, "mid8"),
      testAcc(r, "post12"),
      r.gain ? r.gain.gainPp : "",
      r.consent && r.consent.on ? "동의" : "미동의",
      r.penalty ? r.penalty.label : "",
      r.lastDay || "",
    ].map(csvEscape).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** 테스트 표시용 날짜(YYYY.MM.DD) — 재수출 */
export { formatTestDate };

/* ═════════════════════════ 📊 관리자 분석 확장 (2026-12-29) ═════════════════════════
 *  · 5가지 핵심 실력 분포 · 12주 궤적(Pre→Mid 1→Mid 2→Post) · 신호등 필터 · 60분 수업 후기·영상 숙제
 *  · 모두 순수 함수 (브라우저/Node 공용) · 가짜 숫자 0 (기록이 없으면 null/0 + honest label)
 */

/** 5가지 핵심 실력 (관리자 화면 라벨) */
export const SKILL_DEFS = CLASS60_SKILLS.map((s, i) => ({
  id: s.id,
  emoji: s.emoji,
  label: ["발음", "읽기", "말하기", "어휘·타이핑", "문장나열·3D"][i] || s.id,
}));

const SKILL_GAME_SETS = {
  pronunciation: ["hangul_roulette", "pronunciation", "shadowing"],
  reading: ["reading", "listening", "listen_and_repeat", "listen_repeat", "listen_repeat_book", "listening_dictation", "dictation"],
  speaking: ["speaking", "tikitaka", "tikkitaka", "buddy_chat", "ai_tutor", "ko_en_speak"],
  vocab: ["lingo_match", "word_rain", "word_defense", "word_match", "word_puzzle", "word_rush", "spelling", "spelling-bee", "image_word_typing", "typing", "verb_typing", "vocab_match", "vocab-match", "synonym_hunt", "synonym-hunt", "context_vocab", "context-vocab", "initial_consonant_ai", "image-click"],
  sentence3d: ["fill_blank", "fill-blank", "sentence_order", "sentence-order", "sentence_transform", "wrong_sentence", "sentence_chain_ai", "escape", "escape_room", "scramble", "twentyq", "topik_exam", "mock_exam", "pattern", "pattern-training", "pattern_expansion", "pattern-expansion", "card_flip", "card-flip"],
};

/** 세션 1개 → 5가지 핵심 실력 중 하나 (이 Wheels 데이터는 근사 분류 · 모르면 null) */
export function skillOfSession(s) {
  if (!s || typeof s !== "object") return null;
  const site = String(s.site || "");
  const game = String(s.game || "").toLowerCase();
  for (const skill of Object.keys(SKILL_GAME_SETS)) {
    if (SKILL_GAME_SETS[skill].includes(game)) return skill;
  }
  if (site === "readclick") return "reading";
  if (site === "drive_tikitaka") return "speaking";
  if (site === "malmun3d" || site === "playon3d") return "sentence3d";
  if (site === "battlelingo") return "sentence3d";
  return null;
}

/** 세션 목록 → 5가지 실력별 판 수 */
export function skillBreakdownOfSessions(sessions = []) {
  const out = { pronunciation: 0, reading: 0, speaking: 0, vocab: 0, sentence3d: 0, unknown: 0 };
  for (const s of Array.isArray(sessions) ? sessions : []) {
    const k = skillOfSession(s);
    if (k) out[k] += 1;
    else out.unknown += 1;
  }
  out.total = out.pronunciation + out.reading + out.speaking + out.vocab + out.sentence3d;
  return out;
}

/** 전체 코호트 5가지 실력 활동 분포 (판 수 · 비율 %) */
export function computeSkillActivity(rows = []) {
  const counts = { pronunciation: 0, reading: 0, speaking: 0, vocab: 0, sentence3d: 0 };
  for (const r of Array.isArray(rows) ? rows : []) {
    for (const s of r.sessions || []) {
      const k = skillOfSession(s);
      if (k) counts[k] += 1;
    }
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return {
    counts,
    total,
    items: SKILL_DEFS.map((d) => ({
      ...d,
      count: counts[d.id],
      pct: total > 0 ? Math.round((counts[d.id] / total) * 100) : 0,
    })),
  };
}

/** 12주 궤적 단계 — Pre → Mid 1 → Mid 2 → Post */
export const TRAJECTORY_STAGES = [
  { id: "pre", label: "Pre" },
  { id: "mid4", label: "Mid 1" },
  { id: "mid8", label: "Mid 2" },
  { id: "post12", label: "Post" },
];

/** 코호트 레벨테스트 평균 궤적 — 전체 + 초급/중급 분리 · 응시 0명이면 waiting */
export function summarizeCohortTrajectory(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  const stat = (stage, where) => {
    let sum = 0;
    let n = 0;
    for (const r of list) {
      if (where && !where(r)) continue;
      const t = r && r.levelTests && r.levelTests[stage];
      const acc = t ? Number(t.accuracy) : NaN;
      if (Number.isFinite(acc)) {
        sum += acc;
        n += 1;
      }
    }
    return { avg: n > 0 ? Math.round((sum / n) * 10) / 10 : null, n };
  };
  const stages = TRAJECTORY_STAGES.map((st) => {
    const all = stat(st.id);
    const beg = stat(st.id, (r) => r.classId === "BEGINNER");
    const intl = stat(st.id, (r) => r.classId === "INTERMEDIATE");
    return {
      id: st.id,
      label: st.label,
      avg: all.avg,
      n: all.n,
      waiting: all.n === 0,
      byClass: { BEGINNER: beg, INTERMEDIATE: intl },
    };
  });
  return {
    stages,
    hasAny: stages.some((s) => s.n > 0),
    hasClassSplit: stages.some((s) => s.byClass.BEGINNER.n > 0 && s.byClass.INTERMEDIATE.n > 0),
  };
}

/** 🚦 신호등 — 한 번에 도움이 필요한 학생만 골라 보기 */
export const TRAFFIC_DEFS = [
  { id: "all", emoji: "🧭", label: "전체" },
  { id: "green", emoji: "🟢", label: "향상 중" },
  { id: "yellow", emoji: "🟡", label: "정체·활동 부족" },
  { id: "red", emoji: "🔴", label: "3일↑ 미접속·위험" },
];

/** 학생 1명의 신호등 — 🔴 3일↑(또는 기록 없음) → 🟢 향상폭>0 → 🟡 그 외 */
export function trafficLightOf(row = {}) {
  const days = row.daysSinceLast;
  if (days == null || days >= 3) return { id: "red", emoji: "🔴", label: "3일↑ 미접속·위험" };
  if (row.gain && Number(row.gain.gainPp) > 0) return { id: "green", emoji: "🟢", label: "향상 중" };
  return { id: "yellow", emoji: "🟡", label: "정체·활동 부족" };
}

/** 신호등 필터 (단일 선택 · all 은 전체) */
export function filterRowsByTraffic(rows = [], trafficId = "all") {
  const list = Array.isArray(rows) ? rows : [];
  if (!trafficId || trafficId === "all") return list;
  return list.filter((r) => (r.traffic ? r.traffic.id : trafficLightOf(r).id) === trafficId);
}

/** 60분 수업 후기 문서 정리 (관리자 화면 표시용) */
export function normalizeClass60ReviewDoc(r = {}) {
  const hasVideo = /^https:\/\//i.test(String(r.homeworkVideoUrl || "").trim());
  return {
    id: String(r.id || r.__id || ""),
    owner_user_id: String(r.owner_user_id || ""),
    email: cleanEmail(r.email || ""),
    name: String(r.display_name || r.email || "—"),
    classId: normalizeClassId(r.class_id) || "",
    day: [1, 2, 3].includes(Number(r.day)) ? Number(r.day) : 1,
    dayKey: String(r.day_key || ""),
    weekKey: String(r.week_key || ""),
    difficulty: Math.max(0, Math.min(5, Number(r.difficulty) || 0)),
    satisfaction: Math.max(0, Math.min(5, Number(r.satisfaction) || 0)),
    text: String(r.review_text || ""),
    shareConsent: r.share_consent === true,
    videoUrl: hasVideo ? String(r.homeworkVideoUrl).trim() : "",
    videoGameTag: Object.prototype.hasOwnProperty.call(CLASS60_HOMEWORK_GAME_LABELS, String(r.homeworkGameTag || "")) ? String(r.homeworkGameTag) : "",
    // 📢 SNS 홍보 활용 동의 — 새 snsConsent 우선, 옛 문서(videoConsent 만)도 같은 뜻으로 읽는다 · 기본 false
    snsConsent: snsConsentOf(r),
    snsConsentAt: String(r.snsConsentAt || r.videoConsentAt || ""),
    snsConsentVersion: String(r.snsConsentVersion || ""),
    videoConsent: snsConsentOf(r),
    videoConsentAt: String(r.snsConsentAt || r.videoConsentAt || ""),
    updatedAt: String(r.updated_at || ""),
  };
}

/** 🎬 숙제 영상 게임 태그 → 사람이 읽는 이름 */
export function homeworkGameLabelOf(tag) {
  return CLASS60_HOMEWORK_GAME_LABELS[String(tag || "")] || "";
}

/** 학생 줄(rows)에 60분 수업 후기(세션 수·영상 링크·후기 목록)를 붙이고 최근 활동일을 합친다 */
export function attachClass60ToRows(rows = [], sessionReviews = [], nowMs = Date.now()) {
  const reviews = (Array.isArray(sessionReviews) ? sessionReviews : []).map(normalizeClass60ReviewDoc);
  const byUid = new Map();
  const byEmail = new Map();
  const byKey = new Map();
  for (const r of reviews) {
    if (r.owner_user_id) {
      const arr = byUid.get(r.owner_user_id) || [];
      arr.push(r);
      byUid.set(r.owner_user_id, arr);
    }
    if (r.email) {
      const arr = byEmail.get(r.email) || [];
      arr.push(r);
      byEmail.set(r.email, arr);
      const k = emailToKey(r.email);
      if (k) {
        const kb = byKey.get(k) || [];
        kb.push(r);
        byKey.set(k, kb);
      }
    }
  }
  for (const row of Array.isArray(rows) ? rows : []) {
    let mine = row.uid ? byUid.get(String(row.uid)) : null;
    if (!mine && row.email) mine = byEmail.get(cleanEmail(row.email)) || null;
    if (!mine && row.key) mine = byKey.get(String(row.key)) || null;
    const list = (mine || []).slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    const sat = list.map((r) => r.satisfaction).filter((n) => n >= 1);
    const dif = list.map((r) => r.difficulty).filter((n) => n >= 1);
    const avg = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);
    const lastAt = list[0] ? list[0].updatedAt : "";
    row.class60 = {
      sessions: list.length,
      lastAt,
      lastDay: lastAt ? kstDayOf(Date.parse(lastAt)) : "",
      avgSatisfaction: avg(sat),
      avgDifficulty: avg(dif),
      videoLinks: list.filter((r) => !!r.videoUrl).length,
      videoConsent: list.filter((r) => !!r.videoUrl && r.videoConsent).length,
      snsConsent: list.filter((r) => !!r.videoUrl && r.snsConsent).length,
      videoPrivate: list.filter((r) => !!r.videoUrl && !r.snsConsent).length,
      reviews: list,
    };
    // 최근 활동일 = 게임 세션 ∪ 60분 수업 후기
    const prevMs = Date.parse(row.lastAt || "");
    const revMs = Date.parse(lastAt || "");
    if (Number.isFinite(revMs) && (!Number.isFinite(prevMs) || revMs > prevMs)) {
      row.lastAt = lastAt;
      row.lastDay = row.class60.lastDay;
      row.daysSinceLast = daysSinceKst(lastAt, nowMs);
    }
  }
  return rows;
}
