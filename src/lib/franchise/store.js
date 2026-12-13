/**
 * store.js — 말문클릭 가맹점(프랜차이즈) 데이터 저장소
 *
 * 구조: 본사(HQ) → 가맹점(Academy) → 학생·출석·숙제·학습기록·정산
 *
 * 저장 방식(이중화)
 *  1) Firestore: 로그인한 사용자·관리자는 그대로 서버에 저장된다.
 *     (Firestore 규칙상 비회원 쓰기는 막혀 있어, 본사 PIN만으로 들어온 경우에는 서버 저장이 거부된다.)
 *  2) localStorage: 서버 쓰기가 거부되거나 네트워크가 없으면 이 브라우저에 먼저 저장한다.
 *     → 화면은 항상 "지금 이 브라우저에서 보이는 것"이 빠짐없이 보이도록 두 저장소를 합쳐서 읽는다.
 *
 * 합치는 규칙
 *  - 서버(cloud) 행을 기본으로 쓰고, 서버에 반영되지 못한 로컬 행(_pending)만 덮어쓴다.
 *  - 서버에 아예 없는 로컬 행(오프라인에서 만든 행)은 그대로 보여 준다.
 * 이렇게 하면 다른 기기에서 들어온 신청도 보이고, 이 브라우저에서만 만든 자료도 사라지지 않는다.
 */
import { base44 } from '@/api/base44Client';

const PREFIX = 'kmc.franchise.v1.';

/** key → Firestore 엔티티 이름 (엔티티 이름은 복수형 컬렉션으로 변환된다) */
export const COLLECTIONS = {
  applications: { entity: 'AcademyApplication', label: '가맹 신청' },
  academies: { entity: 'AcademyProfile', label: '가맹점' },
  students: { entity: 'AcademyStudent', label: '학생' },
  attendance: { entity: 'AcademyAttendance', label: '출석' },
  homework: { entity: 'AcademyHomework', label: '숙제' },
  homeworkResults: { entity: 'AcademyHomeworkResult', label: '숙제 결과' },
  learning: { entity: 'AcademyLearningRecord', label: '학습 기록' },
  invoices: { entity: 'AcademyInvoice', label: '정산' },
  notices: { entity: 'HQNotice', label: '본사 공지' },
  consults: { entity: 'AcademyConsultLog', label: '상담 기록' },
  aiMissions: { entity: 'AcademyAiMission', label: 'AI 미션' },
  reminders: { entity: 'AcademyReminder', label: '알림 발송 기록' },
};

export const ALL_KEYS = Object.keys(COLLECTIONS);

const CHANGE_EVENT = 'kmc:franchise:changed';

/* ───────────────────────────── 로컬 저장소 ───────────────────────────── */

function localKey(key) {
  return PREFIX + key;
}

export function readLocal(key) {
  try {
    const raw = localStorage.getItem(localKey(key));
    const rows = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows : [];
  } catch (e) {
    return [];
  }
}

function writeLocal(key, rows) {
  try {
    localStorage.setItem(localKey(key), JSON.stringify(rows || []));
    return true;
  } catch (e) {
    return false;
  }
}

function upsertLocal(key, row) {
  const rows = readLocal(key);
  const i = rows.findIndex((r) => r.id === row.id);
  if (i >= 0) rows[i] = { ...rows[i], ...row };
  else rows.push(row);
  writeLocal(key, rows);
}

function patchLocal(key, id, patch) {
  const rows = readLocal(key);
  const i = rows.findIndex((r) => r.id === id);
  if (i < 0) return null;
  rows[i] = { ...rows[i], ...patch };
  writeLocal(key, rows);
  return rows[i];
}

function removeLocal(key, id) {
  writeLocal(key, readLocal(key).filter((r) => r.id !== id));
}

/* ───────────────────────────── 식별자 ───────────────────────────── */

export function uid(prefix = 'row') {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 16; i += 1) out += hex[Math.floor(Math.random() * 16)];
  return `${prefix}_${Date.now().toString(36)}${out}`;
}

function nowIso() {
  return new Date().toISOString();
}

/* ───────────────────────────── 변경 알림 ───────────────────────────── */

export function emitFranchiseChange(detail = {}) {
  try {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail }));
  } catch (e) {
    /* 이벤트를 지원하지 않는 환경은 무시 */
  }
}

export function onFranchiseChange(handler) {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (e) => handler(e.detail || {});
  const onStorage = (e) => {
    if (e.key && e.key.startsWith(PREFIX)) handler({ source: 'storage' });
  };
  window.addEventListener(CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}

/* ───────────────────────────── 읽기 ───────────────────────────── */

function mergeRows(cloudRows, localRows) {
  const byId = new Map();
  for (const r of cloudRows || []) {
    if (!r || !r.id) continue;
    byId.set(r.id, { ...r, _storage: 'cloud' });
  }
  for (const r of localRows || []) {
    if (!r || !r.id) continue;
    const existing = byId.get(r.id);
    if (!existing) {
      byId.set(r.id, { ...r, _storage: r._storage || 'local' });
    } else if (r._pending) {
      // 서버 반영에 실패한 최신 수정만 서버 값 위에 덮는다.
      byId.set(r.id, { ...existing, ...r, _storage: 'local' });
    }
  }
  return Array.from(byId.values());
}

/**
 * 컬렉션 하나를 읽어 서버+로컬을 합쳐 돌려준다.
 * @returns {{rows: Array, cloudOk: boolean, localCount: number}}
 */
export async function loadCollection(key) {
  const conf = COLLECTIONS[key];
  if (!conf) return { rows: [], cloudOk: false, localCount: 0 };
  let cloudRows = [];
  let cloudOk = true;
  try {
    cloudRows = await base44.entities[conf.entity].list('-created_date', 1000);
    if (!Array.isArray(cloudRows)) cloudRows = cloudRows?.items || [];
  } catch (e) {
    cloudOk = false;
    cloudRows = [];
  }
  const localRows = readLocal(key);
  const rows = mergeRows(cloudRows, localRows);
  return {
    rows,
    cloudOk,
    localCount: rows.filter((r) => r._storage === 'local').length,
  };
}

/** 여러 컬렉션을 한 번에 읽는다. */
export async function loadCollections(keys) {
  const list = keys && keys.length ? keys : ALL_KEYS;
  const pairs = await Promise.all(list.map(async (k) => [k, await loadCollection(k)]));
  const out = {};
  for (const [k, v] of pairs) out[k] = v;
  return out;
}

/** 한 행만 다시 읽기(수정 직후 최신값 확인용). */
export async function reloadRow(key, id) {
  const { rows } = await loadCollection(key);
  return rows.find((r) => r.id === id) || null;
}

/* ───────────────────────────── 쓰기 ───────────────────────────── */

function currentUid() {
  try {
    return base44.auth?.currentUserSync?.()?.id || '';
  } catch (e) {
    return '';
  }
}

/**
 * 행을 저장한다. 항상 로컬에 먼저 남기고, 가능하면 서버에도 올린다.
 * @returns {'cloud'|'local'} 실제로 남은 곳
 */
export async function saveRow(key, row, { silent = false } = {}) {
  const conf = COLLECTIONS[key];
  if (!conf) throw new Error('unknown_collection');
  const id = row.id || uid(key);
  const base = {
    ...row,
    id,
    updated_date: nowIso(),
    created_date: row.created_date || nowIso(),
  };

  // 1) 로컬 선기록(서버가 막혀도 자료가 사라지지 않는다)
  upsertLocal(key, { ...base, _pending: true, _storage: 'local' });

  // 2) 서버 시도
  const payload = { ...base };
  delete payload.id;
  delete payload._storage;
  delete payload._pending;
  if (!payload.owner_user_id) {
    const me = currentUid();
    if (me) payload.owner_user_id = me;
  }
  try {
    await base44.entities[conf.entity].upsertWithId(id, payload);
    // 서버에 반영됨 → 로컬 표시를 '동기화됨'으로 바꾼다.
    upsertLocal(key, { ...base, _pending: false, _storage: 'cloud' });
    if (!silent) emitFranchiseChange({ key, id, mode: 'cloud' });
    return 'cloud';
  } catch (e) {
    // 규칙 거부/오프라인 → 로컬 모드 유지
    if (!silent) emitFranchiseChange({ key, id, mode: 'local' });
    return 'local';
  }
}

export async function saveRows(key, rows) {
  const modes = [];
  for (const row of rows || []) {
    // 여러 건은 이벤트를 마지막에 한 번만 보낸다.
    modes.push(await saveRow(key, row, { silent: true }));
  }
  emitFranchiseChange({ key, bulk: true });
  return modes.every((m) => m === 'cloud') ? 'cloud' : 'local';
}

export async function patchRow(key, id, patch) {
  const conf = COLLECTIONS[key];
  if (!conf) throw new Error('unknown_collection');
  const current = (await loadCollection(key)).rows.find((r) => r.id === id);
  if (!current) throw new Error('not_found');
  return saveRow(key, { ...current, ...patch, id });
}

export async function deleteRow(key, id) {
  const conf = COLLECTIONS[key];
  if (!conf) throw new Error('unknown_collection');
  removeLocal(key, id);
  try {
    await base44.entities[conf.entity].delete(id);
  } catch (e) {
    /* 서버에 없거나 권한이 없으면 로컬 삭제만으로 충분하다 */
  }
  emitFranchiseChange({ key, id, deleted: true });
  return true;
}

/** 로컬 저장소에 행 묶음을 통째로 쓴다(샘플 데이터·초기화용, 서버 시도 없음) */
export function writeLocalRows(key, rows) {
  writeLocal(key, rows);
  emitFranchiseChange({ key, seed: true });
}

export function localRows(key) {
  return readLocal(key);
}

/** 로컬에만 있는 행을 수정할 때(서버 시도 없이) — 테스트/데모 데이터용 */
export function patchLocalOnly(key, id, patch) {
  const next = patchLocal(key, id, patch);
  emitFranchiseChange({ key, id, mode: 'local' });
  return next;
}

/* ───────────────────────────── 그 밖 ───────────────────────────── */

export function formatKrw(n) {
  const v = Number(n) || 0;
  return `${v.toLocaleString('ko-KR')}원`;
}

export function formatDate(iso, { withTime = false } = {}) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const p = (x) => String(x).padStart(2, '0');
  const date = `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
  return withTime ? `${date} ${p(d.getHours())}:${p(d.getMinutes())}` : date;
}

export function todayIso() {
  const d = new Date();
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
