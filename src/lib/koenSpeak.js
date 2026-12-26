/**
 * 한영 입트임(KO·EN Speak · drive-tikitaka) 이력 — 말문클릭 관리자 화면용 순수 로직 + Firestore REST 읽기.
 *
 * · 기기(drive-tikitaka)가 korean-click-flow 프로젝트의 전용 컬렉션에 「텍스트만」 저장한다:
 *     ko_en_speak_users/{uid}   → 이름·소속·이메일 (owner_user_id = uid)
 *     ko_en_speak_logs/{autoId} → 날짜·언어 모드·원문·교정문·diffParts·hasError·팁 (owner_user_id = uid)
 * · 기존 Firestore 규칙(읽기 공개 · 로그인 사용자 본인 쓰기) 안에서 그대로 동작한다(규칙 변경 없음 · ₩0).
 * · 관리자 화면은 읽기 전용 — 새로고침 버튼을 누를 때만 2번 GET (실시간 구독 없음 → 읽기 요금 억제).
 */

export const KOEN_PROJECT = 'korean-click-flow';
export const KOEN_API_KEY = 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ';
export const KOEN_USERS_LIMIT = 300;
export const KOEN_LOGS_LIMIT = 500;

/** Firestore REST 값 → 일반 JS 값 */
export function firestoreValue(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return !!v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) {
    const arr = (v.arrayValue && v.arrayValue.values) || [];
    return arr.map(firestoreValue);
  }
  if ('mapValue' in v) {
    const out = {};
    const f = (v.mapValue && v.mapValue.fields) || {};
    Object.keys(f).forEach((k) => { out[k] = firestoreValue(f[k]); });
    return out;
  }
  return null;
}

/** Firestore REST 문서 1개 → { _id, ...fields } */
export function parseKoenDoc(doc) {
  if (!doc || typeof doc !== 'object') return null;
  const fields = doc.fields || {};
  const out = { _id: String(doc.name || '').split('/').pop() || '' };
  Object.keys(fields).forEach((k) => { out[k] = firestoreValue(fields[k]); });
  return out;
}

/** Firestore REST 컬렉션 응답 → 배열 */
export function parseKoenCollection(json) {
  if (!json || !Array.isArray(json.documents)) return [];
  return json.documents.map(parseKoenDoc).filter(Boolean);
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** 한국 시간(Asia/Seoul) 기준 날짜/시각 표기 */
export function formatKoenDateTime(ts) {
  const n = Number(ts);
  if (!Number.isFinite(n) || n <= 0) return '—';
  const d = new Date(n + 9 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function koenModeLabel(mode) {
  if (mode === 'en') return 'EN';
  if (mode === 'ko') return 'KO';
  if (mode === 'mixed') return '한+영';
  return String(mode || '—').toUpperCase();
}

/**
 * 오답률 변화 — 이전 절반 vs 최근 절반 (기록 4건 이상일 때).
 * error rate 가 내려가면 향상(↑), 올라가면 보완 필요(↓).
 */
export function computeKoenTrend(logs) {
  const arr = (Array.isArray(logs) ? logs.slice() : []).sort((a, b) => num(a.ts) - num(b.ts));
  const total = arr.length;
  const errors = arr.filter((l) => l && l.hasError).length;
  const rate = total ? Math.round((errors / total) * 100) : 0;
  const result = {
    total,
    errors,
    rate,
    prevRate: null,
    recentRate: null,
    delta: null,
    dir: 'none',        // better | worse | same | none
    label: '기록 부족',
    detail: '',
  };
  if (total < 4) return result;
  const half = Math.floor(total / 2);
  const prev = arr.slice(0, half);
  const recent = arr.slice(total - half);
  const prevRate = Math.round((prev.filter((l) => l && l.hasError).length / prev.length) * 100);
  const recentRate = Math.round((recent.filter((l) => l && l.hasError).length / recent.length) * 100);
  const delta = recentRate - prevRate;
  const dir = delta <= -5 ? 'better' : delta >= 5 ? 'worse' : 'same';
  result.prevRate = prevRate;
  result.recentRate = recentRate;
  result.delta = delta;
  result.dir = dir;
  result.label = dir === 'better' ? '↑ 향상' : dir === 'worse' ? '↓ 보완 필요' : '→ 유지';
  result.detail = `이전 ${prevRate}% → 최근 ${recentRate}% (${delta > 0 ? '+' : ''}${delta}%p)`;
  return result;
}

/** 사용자 문서 + 기록 문서 → 학생별 행 */
export function groupKoenStudents(users, logs) {
  const map = new Map();
  (Array.isArray(users) ? users : []).forEach((u) => {
    const uid = String((u && (u.owner_user_id || u._id)) || '');
    if (!uid) return;
    map.set(uid, {
      uid,
      name: String((u && u.name) || '').trim() || '(이름 없음)',
      org: String((u && u.org) || '').trim() || '미입력',
      email: String((u && u.email) || '').trim(),
      updatedAt: num(u && u.updated_at),
      createdAt: num(u && u.created_at),
      logs: [],
    });
  });
  (Array.isArray(logs) ? logs : []).forEach((l) => {
    const uid = String((l && l.owner_user_id) || '');
    if (!uid) return;
    let row = map.get(uid);
    if (!row) {
      row = { uid, name: '(이름 없음)', org: '미입력', email: '', updatedAt: 0, createdAt: 0, logs: [] };
      map.set(uid, row);
    }
    row.logs.push(l);
  });
  const rows = Array.from(map.values()).map((row) => {
    row.logs.sort((a, b) => num(a.ts) - num(b.ts));
    const trend = computeKoenTrend(row.logs);
    const lastTs = row.logs.length ? num(row.logs[row.logs.length - 1].ts) : (row.updatedAt || row.createdAt);
    return Object.assign({}, row, {
      total: row.logs.length,
      errorCount: trend.errors,
      lastPracticeAt: lastTs,
      trend,
    });
  });
  rows.sort((a, b) => (b.lastPracticeAt || 0) - (a.lastPracticeAt || 0));
  return rows;
}

/** 소속 필터 · 이름/이메일 검색 */
export function filterKoenStudents(rows, { org = '전체', q = '' } = {}) {
  const query = String(q || '').trim().toLowerCase();
  return (Array.isArray(rows) ? rows : []).filter((r) => {
    if (org && org !== '전체' && r.org !== org) return false;
    if (!query) return true;
    return [r.name, r.email, r.org, r.uid].some((v) => String(v || '').toLowerCase().includes(query));
  });
}

export function koenOrgOptions(rows) {
  const set = new Set();
  (Array.isArray(rows) ? rows : []).forEach((r) => { if (r && r.org) set.add(r.org); });
  return ['전체', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'ko'))];
}

/* ── 교정 전/후 표시용 낱말 diff (기기에 저장된 diffParts 가 없거나 깨졌을 때의 안전 장치) ── */
function normTok(w) {
  return String(w || '').toLowerCase().replace(/^[^0-9a-z\uac00-\ud7a3]+|[^0-9a-z\uac00-\ud7a3]+$/g, '');
}

export function diffKoenOriginal(original, corrected) {
  const orig = String(original || '').trim();
  const corr = String(corrected || '').trim();
  if (!orig) return [{ text: String(original || ''), err: false }];
  const chunks = orig.match(/\S+\s*/g) || [orig];
  const a = chunks.map((c) => normTok(c.trim()));
  const b = (corr.match(/\S+/g) || []).map(normTok);
  const n = a.length;
  const m = b.length;
  if (!n || !m) return [{ text: orig, err: false }];
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = (a[i] && a[i] === b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const keep = new Array(n).fill(false);
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] && a[i] === b[j]) { keep[i] = true; i += 1; j += 1; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) i += 1;
    else j += 1;
  }
  const err = a.map((w, k) => !!w && !keep[k]);
  const keptCount = keep.filter(Boolean).length;
  if (m > keptCount) {
    let cj = 0;
    let lastKept = -1;
    for (let k = 0; k < n; k += 1) {
      if (!keep[k]) continue;
      let pos = cj;
      while (pos < m && !(a[k] && a[k] === b[pos])) pos += 1;
      if (pos > cj && lastKept === k - 1) {
        if (lastKept >= 0) err[lastKept] = true;
        else err[k] = true;
      }
      cj = pos + 1;
      lastKept = k;
    }
    if (cj < m && lastKept === n - 1) err[lastKept] = true;
  }
  if (!err.some(Boolean)) return [{ text: orig, err: false }];
  const parts = [];
  let buf = '';
  let bufErr = null;
  for (let k = 0; k < n; k += 1) {
    if (bufErr === null) bufErr = err[k];
    if (err[k] === bufErr) buf += chunks[k];
    else { parts.push({ text: buf, err: bufErr }); buf = chunks[k]; bufErr = err[k]; }
  }
  if (buf) parts.push({ text: buf, err: bufErr });
  return tidyKoenDiffParts(parts);
}

/** 빨간(틀린) 조각 앞뒤 공백은 빨간 표시 밖으로 뺀다 */
export function tidyKoenDiffParts(parts) {
  const out = [];
  (Array.isArray(parts) ? parts : []).forEach((p) => {
    if (!p || typeof p.text !== 'string' || !p.text) return;
    if (!p.err) { out.push({ text: p.text, err: false }); return; }
    const m = p.text.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (m[1]) out.push({ text: m[1], err: false });
    if (m[2]) out.push({ text: m[2], err: true });
    if (m[3]) out.push({ text: m[3], err: false });
  });
  const merged = [];
  out.forEach((p) => {
    const last = merged[merged.length - 1];
    if (last && last.err === p.err) last.text += p.text;
    else merged.push({ text: p.text, err: p.err });
  });
  return merged;
}

/** 기록 1건의 교정 전 diffParts (저장값 검증 → 안 되면 다시 계산) */
export function koenLogDiffParts(log) {
  const original = String((log && log.original) || '');
  const corrected = String((log && log.corrected) || '');
  const parts = log && Array.isArray(log.diffParts) ? log.diffParts : null;
  if (parts && parts.length) {
    let s = '';
    let ok = true;
    const clean = [];
    for (let k = 0; k < parts.length; k += 1) {
      const p = parts[k];
      if (!p || typeof p !== 'object' || typeof p.text !== 'string') { ok = false; break; }
      s += p.text;
      clean.push({ text: p.text, err: !!p.err });
    }
    if (ok && s.trim() === original.trim() && clean.some((p) => p.err)) return tidyKoenDiffParts(clean);
  }
  return diffKoenOriginal(original, corrected);
}

/** 관리자 화면용 읽기 — 새로고침할 때만 2번 GET (공개 읽기 · ₩0) */
export async function loadKoenSpeakAdminData(fetchImpl) {
  const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!f) throw new Error('fetch_unavailable');
  const base = `https://firestore.googleapis.com/v1/projects/${KOEN_PROJECT}/databases/(default)/documents`;
  const usersUrl = `${base}/ko_en_speak_users?pageSize=${KOEN_USERS_LIMIT}&key=${KOEN_API_KEY}`;
  const logsUrl = `${base}/ko_en_speak_logs?pageSize=${KOEN_LOGS_LIMIT}&key=${KOEN_API_KEY}`;
  const [uRes, lRes] = await Promise.all([f(usersUrl), f(logsUrl)]);
  if (!uRes || !uRes.ok) throw new Error('users_http_' + (uRes ? uRes.status : '0'));
  if (!lRes || !lRes.ok) throw new Error('logs_http_' + (lRes ? lRes.status : '0'));
  const [uJson, lJson] = await Promise.all([uRes.json(), lRes.json()]);
  const users = parseKoenCollection(uJson);
  const logs = parseKoenCollection(lJson);
  return { users, logs, userCount: users.length, logCount: logs.length };
}
