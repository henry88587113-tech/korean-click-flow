/**
 * unifiedRewards.js — 🏆 통합 학습 보상 합계 (말문클릭 · 영고 · 읽기클릭 … · ₩0)
 *
 * 사이트마다 자기 Firebase 프로젝트에만 쓸 수 있다(무료 Spark · 공개 API 키의 도메인 제한 때문):
 *   · 읽기클릭(github.io)  → playon-academy  `unified_rewards/{emailKey}`.sites.readclick  (읽기 공개 · 익명 세션 쓰기)
 *   · 말문클릭(malmoonclick.com) → korean-click-flow `unified_rewards/{emailKey}`          (읽기 공개 · 로그인 사용자 본인 쓰기)
 *   · 영고(younggo.kr)     → speak-young-go-live `unified_rewards/{emailKey}`              (로그인(익명) 세션 읽기·쓰기)
 *
 * 그래서 '읽기'는 세 프로젝트를 모두 모아 합치고, '쓰기'는 내 사이트 프로젝트에만 한다.
 *   · emailKey = unifiedHistory.js 의 emailToKey(email) 와 같은 값
 *     ('e_' + sha256('unified-history-v1:' + email).slice(0, 32)) — 이메일 원문은 저장하지 않는다.
 *   · 다른 앱 기록이 안 읽히면(도메인 제한·권한) 조용히 건너뛰고 있는 것만 정직하게 표시한다(throw 금지).
 *
 *  이 사이트의 localStorage 보상(rewards.js 상태) → buildSiteSnapshot() → syncSiteRewards(site, email, rewards, opts)
 *  합계 읽기 → readUnifiedRewards(email) → mergeUnifiedRewards(localSite, localRewards, sites)
 */
import { emailToKey, kstDay } from "./unifiedHistory";
import { kstDayKey, addDaysKey, weekDayKeys } from "./rewards";

const PROJECTS = {
  playon: { pid: "playon-academy", key: "AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ" },
  kcf: { pid: "korean-click-flow", key: "AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ" },
  syg: { pid: "speak-young-go-live", key: "AIzaSyBUDg34BilICTAVUHBr4NTVMwHUXSP9mRI" },
};
const COLLECTION = "unified_rewards";
const SYG_COLLECTION = "records"; // 영고는 records/{__entity}:{id} 형식 + 익명 로그인 규칙(다른 컬렉션은 거부)
const SYG_ENTITY = "UnifiedRewards";
const SYG_TOKEN_KEY = "bmn_syg_anon_token_v1";
function siteDocPath(site, key) {
  return site === "younggo" ? `${SYG_COLLECTION}/${SYG_ENTITY}:${key}` : `${COLLECTION}/${key}`;
}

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
      if ((k.indexOf("__") === 0 && k !== "__entity" && k !== "__updated") || v[k] === undefined) continue;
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

/** Firestore 문서(found/update 응답) → 일반 객체 (문서의 필드 맵을 mapValue 처럼 펼친다) */
function docToObj(doc) {
  if (!doc || !doc.fields) return null;
  return fromFs({ mapValue: { fields: doc.fields } });
}

/* ───────────────────────── 공용 Firestore REST (₩0 · throw 금지) ───────────────────────── */
function base(project) { return `projects/${project.pid}/databases/(default)/documents`; }

async function fsBatchGetOne(project, path) {
  try {
    const full = `${base(project)}/${path}`;
    const res = await fetch(`https://firestore.googleapis.com/v1/${base(project)}:batchGet?key=${project.key}`, {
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
async function fsCommit(project, writes, token) {
  try {
    const res = await fetch(`https://firestore.googleapis.com/v1/${base(project)}:commit?key=${project.key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ writes }),
      keepalive: true,
    });
    return { ok: res.ok, status: res.status };
  } catch (e) {
    return { ok: false, status: 0 };
  }
}

let sygToken = "";
let sygTokenExp = 0;
let sygTokenPromise = null;
/** speak-young-go-live API 키는 younggo.kr · github.io 도메인에서만 허용된다 — 다른 도메인에서는 요청조차 보내지 않는다(콘솔 403 방지) */
function sygDomainAllowed() {
  try {
    const h = String(location.hostname || "");
    return /(^|\.)younggo\.kr$/.test(h) || /\.github\.io$/.test(h);
  } catch (e) { return false; }
}

/** speak-young-go-live 익명 세션 토큰 (younggo.kr · github.io 도메인에서 허용) */
function getSygToken() {
  if (!sygDomainAllowed()) return Promise.resolve("");
  if (sygToken && Date.now() < sygTokenExp) return Promise.resolve(sygToken);
  if (sygTokenPromise) return sygTokenPromise;
  sygTokenPromise = (async () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SYG_TOKEN_KEY) || "null");
      if (saved && saved.token && Date.now() < saved.exp) {
        sygToken = saved.token;
        sygTokenExp = saved.exp;
        return sygToken;
      }
    } catch (e) { /* 무시 */ }
    try {
      const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${PROJECTS.syg.key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ returnSecureToken: true }),
      });
      if (!res.ok) return "";
      const json = await res.json().catch(() => ({}));
      const token = json.idToken || "";
      if (token) {
        sygToken = token;
        sygTokenExp = Date.now() + 50 * 60 * 1000;
        try { sessionStorage.setItem(SYG_TOKEN_KEY, JSON.stringify({ token, exp: sygTokenExp })); } catch (e) { /* 무시 */ }
      }
      return token;
    } catch (e) { return ""; }
  })().then((t) => { sygTokenPromise = null; return t; }, () => { sygTokenPromise = null; return ""; });
  return sygTokenPromise;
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

/**
 * 내 기록을 내 사이트의 Firebase 프로젝트 `unified_rewards/{emailKey}` 에 올린다 (best-effort).
 *   · malmun: opts.accessToken(말문클릭 로그인 Firebase idToken) + opts.uid 필요 (규칙: owner_user_id 본인)
 *   · younggo: 익명 세션 토큰 자동 발급 (younggo.kr 도메인)
 *   · 그 밖: playon-academy 익명 세션 토큰 (읽기클릭이 쓰는 곳)
 */
export async function syncSiteRewards(site, email, rewards, opts = {}) {
  try {
    const key = emailToKey(email);
    if (!site || !key) return { ok: false, code: "no-key" };
    const snap = buildSiteSnapshot(rewards, site);
    const target = site === "malmun" ? PROJECTS.kcf : site === "younggo" ? PROJECTS.syg : PROJECTS.playon;
    let token = "";
    if (site === "malmun") {
      token = opts.accessToken || "";
      if (!token) return { ok: false, code: "no-token" };
    } else if (site === "younggo") {
      token = await getSygToken();
      if (!token) return { ok: false, code: "no-token" };
    } else {
      return { ok: false, code: "unsupported-site" };
    }
    const path = siteDocPath(site, key);
    const prevGot = await fsBatchGetOne(target, path);
    const prev = prevGot.doc ? docToObj(prevGot.doc) : null;
    const merged = mergeSiteSnapshot(prev || {}, snap);
    const fields = { ...merged, key, v: 1 };
    if (site === "malmun" && opts.uid) fields.owner_user_id = String(opts.uid);
    if (site === "younggo") { fields.__entity = SYG_ENTITY; fields.__updated = Date.now(); }
    const docName = `${base(target)}/${path}`;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const got = attempt === 0 ? prevGot : await fsBatchGetOne(target, path);
      if (got.err) continue;
      const cur = got.doc;
      const write = {
        update: { name: docName, fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, toFs(v)])) },
        currentDocument: cur && cur.updateTime ? { updateTime: cur.updateTime } : { exists: false },
      };
      const res = await fsCommit(target, [write], token);
      if (res.ok) return { ok: true, key };
      if ([409, 400, 401, 403].includes(res.status)) continue;
      return { ok: false, status: res.status };
    }
    return { ok: false };
  } catch (e) {
    return { ok: false };
  }
}

/**
 * 통합 보상 읽기 — 세 프로젝트를 모두 모아 사이트별 칸으로 돌려준다.
 *   · playon: `unified_rewards/{emailKey}` → .sites (읽기클릭 + 그 밖)
 *   · kcf:    `unified_rewards/{emailKey}` → sites.malmun (읽기 공개)
 *   · syg:    `unified_rewards/{emailKey}` → sites.younggo (익명 세션 토큰 필요 — 도메인 제한으로 실패하면 건너뜀)
 */
export async function readUnifiedRewards(email) {
  const key = emailToKey(email);
  if (!key) return { ok: false };
  const sites = {};
  const sources = { playon: false, kcf: false, syg: false };
  try {
    const g = await fsBatchGetOne(PROJECTS.playon, `${COLLECTION}/${key}`);
    if (!g.err && g.doc) {
      const obj = docToObj(g.doc) || {};
      const s = obj.sites && typeof obj.sites === "object" ? obj.sites : {};
      for (const k of Object.keys(s)) if (s[k] && typeof s[k] === "object") { sites[k] = { ...(sites[k] || {}), ...s[k] }; sources.playon = true; }
    } else if (!g.err) { sources.playon = true; }
  } catch (e) { /* 무시 */ }
  try {
    const g = await fsBatchGetOne(PROJECTS.kcf, `${COLLECTION}/${key}`);
    if (!g.err && g.doc) {
      const obj = docToObj(g.doc) || {};
      if (obj && (obj.stars !== undefined || obj.xp !== undefined)) {
        sites.malmun = { ...(sites.malmun || {}), ...obj, site: "malmun" };
        sources.kcf = true;
      }
    } else if (!g.err) { sources.kcf = true; }
  } catch (e) { /* 무시 */ }
  try {
    const t = await getSygToken();
    if (t) {
      const full = `${base(PROJECTS.syg)}/${siteDocPath("younggo", key)}`;
      const res = await fetch(`https://firestore.googleapis.com/v1/${base(PROJECTS.syg)}:batchGet?key=${PROJECTS.syg.key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` },
        body: JSON.stringify({ documents: [full] }),
      });
      if (res.ok) {
        sources.syg = true;
        const arr = await res.json().catch(() => null);
        const hit = Array.isArray(arr) ? arr.find((row) => row && row.found && row.found.name === full) : null;
        if (hit) {
          const obj = docToObj(hit.found) || {};
          if (obj && (obj.stars !== undefined || obj.xp !== undefined)) sites.younggo = { ...(sites.younggo || {}), ...obj, site: "younggo" };
        }
      }
    }
  } catch (e) { /* 무시 */ }
  return { ok: true, key, sites, exists: Object.keys(sites).length > 0, sources };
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
export const __unifiedRewardsInternals = { PROJECTS, COLLECTION, kstDay };
