#!/usr/bin/env node
/**
 * sync-battlelingo-ehudt9-1218.mjs — 배틀링고 이식판(EHUDT9) 방탈출 실전 기록을
 * 말문클릭(korean-click-flow) Firestore `escape_play_logs` 로 옮긴다(멱등).
 *
 *  · 원본: battlelingo-app-gh `_rt` `arenaV5/escape/rooms/EHUDT9/players/*` (하위 노드가 최신값)
 *          + battlelingo-app-gh `EscapeRecord` (완주 기록, record_code === 'EHUDT9')
 *  · 대상: korean-click-flow `escape_play_logs/ehudt9_<playerId>` (같은 ID 로 덮어쓰므로 중복 없음)
 *  · 이메일은 저장하지 않는다(escape_play_logs 는 공개 읽기 컬렉션).
 *  · 0문 진행(Eva Mronge, 헨리)은 제외.
 *
 * 실행: KCF_API_KEY=… KCF_EMAIL=… KCF_PASSWORD=… BL_API_KEY=… node scripts/sync-battlelingo-ehudt9-1218.mjs
 * 비밀값은 공개 레포에 두지 않고 실행 시 환경변수로만 받는다.
 */
const KCF_PROJECT = 'korean-click-flow';
const KCF_API_KEY = process.env.KCF_API_KEY || '';
const KCF_EMAIL = process.env.KCF_EMAIL || '';
const KCF_PASSWORD = process.env.KCF_PASSWORD || '';
const KCF_DB = `https://firestore.googleapis.com/v1/projects/${KCF_PROJECT}/databases/(default)/documents`;

const BL_PROJECT = 'battlelingo-app-gh';
const BL_KEY = process.env.BL_API_KEY || '';
const BL_DB = `https://firestore.googleapis.com/v1/projects/${BL_PROJECT}/databases/(default)/documents`;

const REQUIRED_ENV = { KCF_API_KEY, KCF_EMAIL, KCF_PASSWORD, BL_API_KEY };
const missingEnv = Object.keys(REQUIRED_ENV).filter((k) => !REQUIRED_ENV[k]);
if (missingEnv.length) {
  console.error(`환경변수가 필요합니다: ${missingEnv.join(', ')}`);
  process.exit(1);
}

const ROOM_CODE = 'EHUDT9';
const ROOM_PREFIX = `arenaV5/escape/rooms/${ROOM_CODE}`;

function blVal(v) {
  if (!v) return null;
  if (v.stringValue !== undefined) return v.stringValue;
  if (v.integerValue !== undefined) return Number(v.integerValue);
  if (v.doubleValue !== undefined) return Number(v.doubleValue);
  if (v.booleanValue !== undefined) return v.booleanValue;
  if (v.nullValue !== undefined) return null;
  if (v.mapValue) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, blVal(x)]));
  if (v.arrayValue) return (v.arrayValue.values || []).map(blVal);
  return v;
}

function fsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(fsValue) } };
  if (typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fsValue(x)])) } };
  return { stringValue: String(v) };
}

async function loadBattlelingoRoom() {
  const rows = [];
  let pt = '';
  do {
    const url = `${BL_DB}/_rt?key=${BL_KEY}&pageSize=300${pt ? `&pageToken=${pt}` : ''}`;
    const res = await fetch(url);
    const data = await res.json();
    for (const doc of data.documents || []) {
      const f = doc.fields || {};
      const path = blVal(f.path) || '';
      if (path.startsWith(ROOM_PREFIX)) rows.push({ path, v: blVal(f.v) });
    }
    pt = data.nextPageToken || '';
  } while (pt);
  const byPath = new Map(rows.map((r) => [r.path, r.v]));
  const room = byPath.get(ROOM_PREFIX) || {};
  const playerIds = [...new Set(rows
    .map((r) => r.path.slice(`${ROOM_PREFIX}/players/`.length).split('/')[0])
    .filter((id) => id && r0(rows, id)))];
  const players = playerIds.map((id) => {
    const base = `${ROOM_PREFIX}/players/${id}`;
    const top = byPath.get(base) || {};
    const sub = (k, fallback) => (byPath.has(`${base}/${k}`) ? byPath.get(`${base}/${k}`) : fallback);
    const opened = sub('opened', top.opened || []);
    return {
      id,
      name: sub('name', top.name || ''),
      doors: Number(sub('doors', top.doors || 0)) || 0,
      opened: Array.isArray(opened) ? opened.length : 0,
      penalties: Number(sub('penalties', top.penalties || 0)) || 0,
      escapedMs: sub('escapedMs', top.escapedMs ?? null),
      score: Number(sub('score', top.score || 0)) || 0,
      joinedAt: Number(sub('joinedAt', top.joinedAt || 0)) || 0,
      finishedAt: Number(sub('finishedAt', top.finishedAt || 0)) || 0,
      lastDoorAt: Number(sub('lastDoorAt', top.lastDoorAt || 0)) || 0,
      updatedAt: Number(sub('updatedAt', top.updatedAt || 0)) || 0,
    };
  });
  return { room, players, startedAt: Number(byPath.get(`${ROOM_PREFIX}/startedAt`) || 0) };
}

function r0(rows, id) {
  return rows.some((r) => r.path.startsWith(`${ROOM_PREFIX}/players/${id}`));
}

async function loadEscapeRecords() {
  const url = `${BL_DB}/EscapeRecord?pageSize=100&key=${BL_KEY}`;
  const res = await fetch(url);
  const data = await res.json();
  const out = new Map();
  for (const doc of data.documents || []) {
    const v = Object.fromEntries(Object.entries(doc.fields || {}).map(([k, x]) => [k, blVal(x)]));
    if (String(v.record_code || '') !== ROOM_CODE) continue;
    out.set(String(v.user_id || ''), { id: doc.name.split('/').pop(), ...v });
  }
  return out;
}

async function signInAdmin() {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${KCF_API_KEY}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: 'https://henry88587113-tech.github.io/',
      Origin: 'https://henry88587113-tech.github.io',
    },
    body: JSON.stringify({ email: KCF_EMAIL, password: KCF_PASSWORD, returnSecureToken: true }),
  });
  const body = await res.json();
  if (!res.ok || !body.idToken) throw new Error(`admin sign-in failed: ${JSON.stringify(body).slice(0, 300)}`);
  return body.idToken;
}

async function putLog(token, docId, data) {
  const mask = Object.keys(data).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const url = `${KCF_DB}/escape_play_logs/${encodeURIComponent(docId)}?${mask}`;
  const fields = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, fsValue(v)]));
  const res = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields }),
  });
  if (!res.ok) throw new Error(`${docId} write failed ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

const { room, players, startedAt } = await loadBattlelingoRoom();
const records = await loadEscapeRecords();
const tierCounts = room.tierCounts || null;
const totalDoors = Array.isArray(room.questionSet) && room.questionSet.length ? room.questionSet.length : 25;
const roomStartedAt = startedAt || Number(room.createdAt) || 0;
const joinedCount = players.filter((p) => p.joinedAt > 0).length;

const toWrite = [];
for (const p of players) {
  if (!p.name) continue;
  if (p.doors === 0 && p.opened === 0 && !p.escapedMs) continue; // 0문 진행(Eva Mronge, 헨리) 제외
  const rec = p.id ? records.get(p.id) : null;
  const escaped = !!(p.finishedAt > 0 && Number(p.escapedMs) > 0);
  const playedAtMs = escaped
    ? (rec?.created_date ? Date.parse(rec.created_date) : Number(p.finishedAt))
    : (p.lastDoorAt || p.updatedAt || p.joinedAt || roomStartedAt);
  const durationMs = escaped
    ? Math.round(Number(rec?.escaped_ms ?? p.escapedMs))
    : Math.max(0, playedAtMs - roomStartedAt);
  const docId = `ehudt9_${p.id}`;
  const data = {
    owner_user_id: p.id,
    player_name: p.name,
    course: '배틀링고',
    mode: 'solo',
    escaped,
    score: Number(rec?.score ?? p.score ?? 0) || 0,
    doors_opened: p.opened || p.doors,
    total_doors: totalDoors,
    penalties: Number(rec?.penalties ?? p.penalties ?? 0) || 0,
    duration_ms: durationMs,
    room_code: ROOM_CODE,
    players_count: joinedCount,
    played_at: new Date(playedAtMs).toISOString(),
    language: 'ko',
    source: 'battlelingo',
    source_record_id: rec?.id || '',
    source_run_key: rec?.run_key || '',
    tier_counts: tierCounts,
    created_date: new Date(playedAtMs).toISOString(),
    updated_date: new Date().toISOString(),
  };
  toWrite.push({ docId, data });
}

console.log(`EHUDT9: 시작 ${new Date(roomStartedAt).toISOString()} · 접속 ${joinedCount}명 · 기록 대상 ${toWrite.length}명`);
for (const { docId, data } of toWrite) {
  console.log(`  · ${docId}  ${data.player_name}  ${data.escaped ? '완주' : '미완주'}  ${data.doors_opened}/${data.total_doors}문  ${data.duration_ms}ms  오답 ${data.penalties}회  score ${data.score}  played_at ${data.played_at}`);
}

const token = await signInAdmin();
for (const { docId, data } of toWrite) await putLog(token, docId, data);
console.log(`✅ escape_play_logs 에 ${toWrite.length}건 기록(멱등 ID ehudt9_*) 완료`);
