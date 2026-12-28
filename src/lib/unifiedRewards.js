/**
 * unifiedRewards.js — 🏆 통합 학습 보상 합계 (말문클릭 · 영고 · 읽기클릭 … · ₩0)
 *
 * playon-academy Firestore `unified_rewards/{emailKey}` 문서 하나를 각 사이트가 함께 쓴다.
 *   · 각 사이트는 자기 칸(sites.malmun / sites.younggo / sites.readclick …)만 바꾼다
 *     → 중첩 필드 마스크(sites.<site>)라 다른 앱 칸을 덮어쓰지 않는다.
 *   · emailKey = unifiedHistory.js 의 emailToKey(email) 와 같은 값
 *     ('e_' + sha256('unified-history-v1:' + email).slice(0, 32)) — 이메일 원문은 저장하지 않는다.
 *   · 읽기는 공개(GET/batchGet), 쓰기는 playon-academy 익명 세션 토큰(₩0).
 *   · 실패해도 앱은 이 브라우저 localStorage 기록만으로 그대로 동작한다(throw 금지).
 *
 *  사이트의 localStorage 보상(rewards.js 상태) → buildSiteSnapshot() → syncSiteRewards()
 *  다른 앱들이 쓴 합계 읽기 → readUnifiedRewards() → mergeUnifiedRewards() 로 합산 표시.
 */
import { emailToKey, kstDay } from "./unifiedHistory";
import { kstDayKey, addDaysKey, weekDayKeys } from "./rewards";

const FB = { projectId: "playon-academy", apiKey: "AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ" };
const COLLECTION = "unified_rewards";
const TOKEN_KEY = "bmn_install_token_v1"; // playon-academy 익명 세션 토큰(다른 비콘과 같은 키)
const BASE = `projects/${FB.projectId}/databases/(default)/documents`;

/** 앱 표시 이름 (브랜드명 — 모든 언어 공통) */
export const UNIFIED_SITE_LABEL = {
  readclick: "📖 ReadClick",
  malmun: "👆 Malmun Click",
  younggo: "🎓 YoungGo",
  battlelingo: "⚔️ BattleLingo",
  playon3d: "🎮 PLAY ON 3D",
  animalhunter: "🐾 Animal Hunter",
};
export function unifiedSiteLabel(site) {
  return UNIFIED_SITE_LABEL[site] || String(site || "");
}

/* ───────────────────────── Firestore 값 변환 ───────────────────────── */
function toFs(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } };
  if (typeof v === "object") {
    const fields = {};
    for (const k of Object.keys(v)) {
      if (k.indexOf("__") === 0 || v[k] === undefined) continue;
      fields[k] = toFs(v[k]);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}
function fromFs(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return !!v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromFs);
  if ("mapValue" in v) {
    const out = {};
    const f = v.mapValue.fields || {};
    for (const k of Object.keys(f)) out[k] = fromFs(f[k]);
    return out;
  }
  return null;
}

/* ───────────────────────── 익명 세션 토큰 (₩0) ───────────────────────── */
let tokenCache = "";
let tokenExpiry = 0;
let tokenPromise = null;
function getIdToken() {
  if (tokenCache && Date.now() < tokenExpiry) return Promise.resolve(tokenCache);
  if (tokenPromise) return tokenPromise;
  tokenPromise = (async () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || "null");
      if (saved && saved.token && Date.now() < saved.exp) {
        tokenCache = saved.token;
        tokenExpiry = saved.exp;
        return tokenCache;
      }
    } catch (e) { /* 무시 */ }
    try {
      const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FB.apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnSecureToken: true }),
      });
      if (!res.ok) return "";
      const json = await res.json().catch(() => ({}));
      const token = json.idToken || "";
      if (token) {
        tokenCache = token;
        tokenExpiry = Date.now() + 50 * 60 * 1000;
        try { sessionStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: tokenExpiry })); } catch (e) { /* 무시 */ }
      }
      return token;
    } catch (e) { return ""; }
  })().then((t) => { tokenPromise = null; return t; }, () => { tokenPromise = null; return ""; });
  return tokenPromise;
}

async function fsBatchGetOne(path) {
  try {
    const full = `${BASE}/${path}`;
    const res = await fetch(`https://firestore.googleapis.com/v1/${BASE}:batchGet?key=${FB.apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documents: [full] }),
    });
    if (!res.ok) return { err: true, doc: null };
    const arr = await res.json().catch(() => null);
    if (!Array.isArray(arr)) return { err: true, doc: null };
    const hit = arr.find((row) => row && row.found && row.found.name === full);
    return { err: false, doc: hit ? hit.found : null };
  } catch (e) {
    return { err: true, doc: null };
  }
}
async function fsCommit(writes) {
  const token = await getIdToken();
  if (!token) return { ok: false, status: 0 };
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/${BASE}:commit?key=${FB.apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ writes }),
      keepalive: true,
    });
    if (res.ok) return { ok: true, status: 200 };
    if (res.status === 401 || res.status === 403) {
      tokenCache = "";
      tokenExpiry = 0;
      try { sessionStorage.removeItem(TOKEN_KEY); } catch (e) { /* 무시 */ }
    }
    return { ok: false, status: res.status };
  } catch (e) {
    return { ok: false, status: 0 };
  }
}

/* ───────────────────────── 사이트 스냅샷 · 병합 ───────────────────────── */
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
function n0(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : 0; }

/** 이 사이트의 localStorage 보상 상태 → 통합 보상 칸 모양 */
export function buildSiteSnapshot(rewards, site) {
  const st = rewards && typeof rewards === "object" ? rewards : {};
  const days = {};
  const daily = st.daily && typeof st.daily === "object" ? st.daily : {};
  let plays = 0;
  for (const d of Object.keys(daily).sort().slice(-90)) {
    if (!DAY_RE.test(d)) continue;
    const row = daily[d] || {};
    days[d] = { xp: n0(row.xp), stars: n0(row.stars) };
    plays += n0(row.games);
  }
  const sd = st.studyDays && typeof st.studyDays === "object" ? st.studyDays : {};
  for (const d of Object.keys(sd).sort().slice(-90)) {
    if (DAY_RE.test(d) && !days[d]) days[d] = { xp: 0, stars: 0 };
  }
  return {
    site: String(site || ""),
    stars: n0(st.stars),
    xp: n0(st.xp),
    streak: n0(st.streak),
    bestStreak: n0(st.bestStreak),
    lastDay: DAY_RE.test(String(st.lastStudyDay || "")) ? String(st.lastStudyDay) : "",
    plays,
    days,
    updated_at: new Date().toISOString(),
  };
}

/** 같은 계정 여러 기기·다른 앱 기록은 '더 큰 값'으로 합친다(중복 계산 0). */
export function mergeSiteSnapshot(prev, next) {
  const p = prev && typeof prev === "object" ? prev : {};
  const out = {
    site: next.site,
    stars: Math.max(n0(p.stars), n0(next.stars)),
    xp: Math.max(n0(p.xp), n0(next.xp)),
    streak: Math.max(n0(p.streak), n0(next.streak)),
    bestStreak: Math.max(n0(p.bestStreak), n0(next.bestStreak)),
    lastDay: String(p.lastDay || "") > String(next.lastDay || "") ? String(p.lastDay) : String(next.lastDay || ""),
    plays: Math.max(n0(p.plays), n0(next.plays)),
    days: {},
    updated_at: next.updated_at || new Date().toISOString(),
  };
  const pd = p.days && typeof p.days === "object" ? p.days : {};
  const keys = Array.from(new Set(Object.keys(pd).concat(Object.keys(next.days || {})))).sort().slice(-90);
  for (const d of keys) {
    if (!DAY_RE.test(d)) continue;
    const a = pd[d] || {};
    const b = (next.days && next.days[d]) || {};
    out.days[d] = { xp: Math.max(n0(a.xp), n0(b.xp)), stars: Math.max(n0(a.stars), n0(b.stars)) };
  }
  return out;
}

/** 내 기록을 통합 보상 문서의 내 칸(sites.<site>)에 올린다 (best-effort) */
export async function syncSiteRewards(site, email, rewards) {
  try {
    const key = emailToKey(email);
    if (!site || !key) return { ok: false };
    const snap = buildSiteSnapshot(rewards, site);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const got = await fsBatchGetOne(`${COLLECTION}/${key}`);
      if (got.err) continue;
      const cur = got.doc;
      let prev = null;
      try {
        prev = cur ? fromFs(cur.fields && cur.fields.sites && cur.fields.sites.mapValue && cur.fields.sites.mapValue.fields && cur.fields.sites.mapValue.fields[site]) : null;
      } catch (e) { prev = null; }
      const merged = mergeSiteSnapshot(prev, snap);
      const docName = `${BASE}/${COLLECTION}/${key}`;
      const fields = {
        key: { stringValue: key },
        v: { integerValue: "1" },
        sites: { mapValue: { fields: { [site]: toFs(merged) } } },
        updated_at: { stringValue: merged.updated_at },
      };
      const write = {
        update: { name: docName, fields },
        updateMask: { fieldPaths: ["key", "v", `sites.${site}`, "updated_at"] },
        currentDocument: cur && cur.updateTime ? { updateTime: cur.updateTime } : { exists: false },
      };
      const res = await fsCommit([write]);
      if (res.ok) return { ok: true, key };
      if ([409, 400, 401, 403].includes(res.status)) continue;
      return { ok: false, status: res.status };
    }
    return { ok: false };
  } catch (e) {
    return { ok: false };
  }
}

/** 통합 보상 문서 읽기(공개 읽기) → { ok, key, sites, exists } */
export async function readUnifiedRewards(email) {
  try {
    const key = emailToKey(email);
    if (!key) return { ok: false };
    const got = await fsBatchGetOne(`${COLLECTION}/${key}`);
    if (got.err) return { ok: false, key };
    if (!got.doc) return { ok: true, key, sites: {}, exists: false };
    const sites = fromFs(got.doc.fields && got.doc.fields.sites) || {};
    return { ok: true, key, sites: sites && typeof sites === "object" ? sites : {}, exists: true };
  } catch (e) {
    return { ok: false };
  }
}

/** 날짜 키 집합의 '오늘/어제까지 이어진' 연속 일수 */
export function computeUnionStreak(daySet, nowMs = Date.now()) {
  const today = kstDayKey(nowMs);
  const yest = addDaysKey(today, -1);
  let cur = daySet.has(today) ? today : (daySet.has(yest) ? yest : "");
  if (!cur) return 0;
  let n = 0;
  while (cur && daySet.has(cur)) {
    n += 1;
    cur = addDaysKey(cur, -1);
  }
  return n;
}

/**
 * 내 앱(localSite) 기록 + 다른 앱들의 클라우드 기록을 합쳐서 보여 줄 숫자를 계산한다.
 *   · totalStars / totalXp = 내 기록 + 다른 앱 기록
 *   · streakAll = 모든 앱의 학습일을 합집합으로 이은 연속 일수(오늘/어제까지 이어진 것)
 *   · otherWeeklyXp = 다른 앱들의 이번 주(월~일 KST) XP 합계
 */
export function mergeUnifiedRewards(localSite, localRewards, cloudSites, nowMs = Date.now()) {
  const sites = cloudSites && typeof cloudSites === "object" ? cloudSites : {};
  const localSnap = buildSiteSnapshot(localRewards, localSite);
  const others = Object.keys(sites).filter((k) => k && k !== localSite && sites[k] && typeof sites[k] === "object");

  const studyDays = (localRewards && localRewards.studyDays && typeof localRewards.studyDays === "object") ? Object.keys(localRewards.studyDays) : [];
  const daySet = new Set();
  studyDays.forEach((d) => { if (DAY_RE.test(d)) daySet.add(d); });
  Object.keys(localSnap.days).forEach((d) => daySet.add(d));
  if (localSnap.lastDay) daySet.add(localSnap.lastDay);

  const weekKeys = new Set(weekDayKeys(nowMs));
  const rows = [];
  let otherStars = 0;
  let otherXp = 0;
  let otherWeeklyXp = 0;
  for (const k of others) {
    const s = sites[k] || {};
    const days = s.days && typeof s.days === "object" ? s.days : {};
    Object.keys(days).forEach((d) => { if (DAY_RE.test(d)) daySet.add(d); });
    if (DAY_RE.test(String(s.lastDay || ""))) daySet.add(String(s.lastDay));
    let wxp = 0;
    for (const d of Object.keys(days)) {
      if (weekKeys.has(d)) wxp += n0(days[d] && days[d].xp);
    }
    const stars = n0(s.stars);
    const xp = n0(s.xp);
    otherStars += stars;
    otherXp += xp;
    otherWeeklyXp += wxp;
    rows.push({
      site: k,
      stars,
      xp,
      streak: n0(s.streak),
      plays: n0(s.plays),
      weeklyXp: wxp,
      lastDay: String(s.lastDay || ""),
    });
  }
  rows.sort((a, b) => (b.xp + b.stars) - (a.xp + a.stars));
  const streakAll = computeUnionStreak(daySet, nowMs);
  return {
    hasOther: rows.length > 0,
    rows,
    otherStars,
    otherXp,
    otherWeeklyXp,
    totalStars: localSnap.stars + otherStars,
    totalXp: localSnap.xp + otherXp,
    streakAll: Math.max(streakAll, n0(localSnap.streak)),
    localStreak: n0(localSnap.streak),
    totalDays: daySet.size,
  };
}

/** 테스트용 내부 상수 */
export const __unifiedRewardsInternals = { BASE, COLLECTION, kstDay };
