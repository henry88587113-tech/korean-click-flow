/**
 * db.js — Base44 엔티티 API와 같은 표면을 Firebase Firestore 위에서 제공한다.
 *
 *   entities.Textbook.list('-created_date', 100)
 *   entities.Exam.filter({ status: 'published' }, { sort: 'sort_order', limit: 100 })
 *   entities.GameSession.filter({ owner_user_id }, '-played_at', 20, 0, ['score'])
 *   entities.Notice.get(id) / create(data) / bulkCreate([...]) / update(id, patch) / delete(id)
 *
 * 실제 저장소는 Firestore(서울 리전)이며, 목록 조회는 컬렉션 문서를 한 번에 읽어
 * 메모리에서 정렬·필터한다(문서 수가 수백~수천 규모라 복합 인덱스 없이 안전하다).
 * 쓰기는 즉시 Firestore 로 반영되고, 성공 시 해당 컬렉션 캐시를 비운다.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  limit as limitFn,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

/* ---------------- 컬렉션 이름 ---------------- */

function snake(name) {
  return String(name)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

export function collectionName(entityName) {
  const base = snake(entityName);
  return base.endsWith('s') ? base : `${base}s`;
}

/* ---------------- 캐시 ---------------- */

const CACHE_TTL_MS = 8000;
const cache = new Map(); // entityName -> { rows, at, promise }

export function invalidate(entityName) {
  if (entityName) cache.delete(entityName);
  else cache.clear();
}

function nowIso() {
  return new Date().toISOString();
}

export function genId(prefix = '') {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 20; i += 1) out += hex[Math.floor(Math.random() * 16)];
  return prefix ? `${prefix}_${out}` : out;
}

async function fetchRows(entityName, { fresh = false } = {}) {
  const cached = cache.get(entityName);
  const freshEnough = cached && Date.now() - cached.at < CACHE_TTL_MS;
  if (!fresh && freshEnough) return cached.rows;
  if (!fresh && cached?.promise) return cached.promise;

  const promise = (async () => {
    const snap = await getDocs(collection(db, collectionName(entityName)));
    const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    cache.set(entityName, { rows, at: Date.now() });
    return rows;
  })();

  cache.set(entityName, { ...(cached || {}), promise, at: cached?.at || 0 });
  try {
    return await promise;
  } catch (err) {
    cache.delete(entityName);
    throw err;
  }
}

/* ---------------- 정렬/질의 ---------------- */

function parseSort(sort) {
  if (!sort) return null;
  if (typeof sort === 'object' && sort.field) {
    return { field: sort.field, dir: sort.dir === 'desc' || sort.dir === -1 ? -1 : 1 };
  }
  const str = String(sort).trim();
  if (!str) return null;
  if (str.startsWith('-')) return { field: str.slice(1), dir: -1 };
  return { field: str.replace(/^\+/, ''), dir: 1 };
}

function valueOf(row, field) {
  if (!field) return undefined;
  if (field.includes('.')) return field.split('.').reduce((acc, k) => (acc == null ? undefined : acc[k]), row);
  return row[field];
}

function sortRows(rows, sort) {
  const s = parseSort(sort);
  if (!s) return rows;
  const sorted = rows.slice();
  sorted.sort((a, b) => {
    const av = valueOf(a, s.field);
    const bv = valueOf(b, s.field);
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * s.dir;
    const as = String(av);
    const bs = String(bv);
    if (as < bs) return -1 * s.dir;
    if (as > bs) return 1 * s.dir;
    return 0;
  });
  return sorted;
}

function compareValue(actual, op, expected) {
  switch (op) {
    case '$eq':
      return Array.isArray(actual) ? actual.includes(expected) : actual === expected;
    case '$ne':
      return Array.isArray(actual) ? !actual.includes(expected) : actual !== expected;
    case '$gt':
      return actual > expected;
    case '$gte':
      return actual >= expected;
    case '$lt':
      return actual < expected;
    case '$lte':
      return actual <= expected;
    case '$in':
      return Array.isArray(expected) ? expected.includes(actual) : false;
    case '$nin':
      return Array.isArray(expected) ? !expected.includes(actual) : true;
    case '$exists':
      return expected ? actual !== undefined && actual !== null : actual === undefined || actual === null;
    case '$regex':
      try {
        return new RegExp(String(expected), 'i').test(String(actual ?? ''));
      } catch (e) {
        return false;
      }
    case '$contains':
      if (Array.isArray(actual)) return actual.includes(expected);
      return String(actual ?? '').includes(String(expected));
    default:
      return true;
  }
}

function matches(row, q) {
  if (!q || typeof q !== 'object') return true;
  for (const key of Object.keys(q)) {
    if (key === '$or' && Array.isArray(q.$or)) {
      if (!q.$or.some((x) => matches(row, x))) return false;
      continue;
    }
    if (key === '$and' && Array.isArray(q.$and)) {
      if (!q.$and.every((x) => matches(row, x))) return false;
      continue;
    }
    const expected = q[key];
    const actual = valueOf(row, key);
    if (expected && typeof expected === 'object' && !Array.isArray(expected) && !(expected instanceof Date)) {
      for (const op of Object.keys(expected)) {
        if (!op.startsWith('$')) continue;
        if (!compareValue(actual, op, expected[op])) return false;
      }
    } else if (Array.isArray(expected)) {
      if (!Array.isArray(actual) || !actual.some((v) => expected.includes(v))) return false;
    } else if (actual === undefined || actual === null) {
      if (expected !== null && expected !== undefined) return false;
    } else if (String(actual) !== String(expected) && actual !== expected) {
      return false;
    }
  }
  return true;
}

function shape(row, fields) {
  if (!Array.isArray(fields) || fields.length === 0) return row;
  const out = { id: row.id };
  for (const f of fields) out[f] = row[f];
  return out;
}

function readOptions(sortOrOpts, limitArg) {
  if (sortOrOpts && typeof sortOrOpts === 'object' && !Array.isArray(sortOrOpts)) {
    return {
      paged: true,
      sort: sortOrOpts.sort,
      limit: sortOrOpts.limit,
      fields: sortOrOpts.fields,
      distinct: sortOrOpts.distinct,
      cursor: sortOrOpts.cursor,
    };
  }
  return { paged: false, sort: sortOrOpts, limit: limitArg, fields: null };
}

function packResult(rows, opts) {
  if (!opts.paged) return rows;
  let out = rows;
  if (opts.distinct) {
    const seen = new Set();
    out = [];
    for (const r of rows) {
      const v = valueOf(r, opts.distinct);
      if (v === undefined || v === null || seen.has(v)) continue;
      seen.add(v);
      out.push(v);
    }
  }
  const offset = Number(opts.cursor) || 0;
  const lim = typeof opts.limit === 'number' && opts.limit > 0 ? opts.limit : 500;
  const page = out.slice(offset, offset + lim);
  const hasMore = out.length > offset + lim;
  if (opts.distinct) {
    return { items: page, next_cursor: hasMore ? String(offset + lim) : null, has_more: hasMore };
  }
  return {
    items: page.map((r) => shape(r, opts.fields)),
    next_cursor: hasMore ? String(offset + lim) : null,
    has_more: hasMore,
  };
}

/* ---------------- Entity API ---------------- */

function cleanWrite(data) {
  const out = { ...(data || {}) };
  delete out.id;
  delete out.__proto__;
  return out;
}

export function createEntityApi(entityName, getActor = () => null) {
  async function list(sortOrOpts, limitArg) {
    const opts = readOptions(sortOrOpts, limitArg);
    const rows = sortRows(await fetchRows(entityName), opts.sort);
    return packResult(rows, opts);
  }

  async function filter(q, sortOrOpts, limitArg, skip = 0, fields = null) {
    let opts;
    if (typeof limitArg === 'number' || Array.isArray(fields)) {
      // filter(query, sort, limit, skip, fields)
      opts = { paged: false, sort: sortOrOpts, limit: limitArg, fields };
      const rows = sortRows((await fetchRows(entityName)).filter((r) => matches(r, q)), sortOrOpts);
      const start = Number(skip) || 0;
      const lim = typeof limitArg === 'number' && limitArg > 0 ? limitArg : rows.length;
      return rows.slice(start, start + lim).map((r) => shape(r, fields));
    }
    opts = readOptions(sortOrOpts, limitArg);
    const rows = sortRows((await fetchRows(entityName)).filter((r) => matches(r, q)), opts.sort);
    return packResult(rows, opts);
  }

  async function get(id) {
    const key = String(id ?? '');
    if (!key) throw new Error('not_found');
    const snap = await getDoc(doc(db, collectionName(entityName), key));
    if (snap.exists()) return { id: snap.id, ...snap.data() };
    const cached = (cache.get(entityName)?.rows || []).find((r) => r.id === key);
    if (cached) return cached;
    const rows = await fetchRows(entityName, { fresh: true });
    const hit = rows.find((r) => r.id === key);
    if (hit) return hit;
    const err = new Error('not_found');
    err.status = 404;
    throw err;
  }

  async function create(data) {
    const actor = getActor();
    const payload = {
      ...cleanWrite(data),
      created_date: data?.created_date || nowIso(),
      updated_date: nowIso(),
      created_by: data?.created_by || actor?.id || '',
      created_by_id: data?.created_by_id || actor?.id || '',
    };
    const ref = await addDoc(collection(db, collectionName(entityName)), payload);
    invalidate(entityName);
    return { id: ref.id, ...payload };
  }

  async function bulkCreate(items) {
    const out = [];
    for (const item of items || []) out.push(await create(item));
    return out;
  }

  async function update(id, patch) {
    const key = String(id ?? '');
    const payload = { ...cleanWrite(patch), updated_date: nowIso() };
    await updateDoc(doc(db, collectionName(entityName), key), payload);
    invalidate(entityName);
    return { id: key, ...payload };
  }

  async function remove(id) {
    await deleteDoc(doc(db, collectionName(entityName), String(id ?? '')));
    invalidate(entityName);
    return { id, deleted: true };
  }

  // 문서 ID를 직접 지정해 만들거나 덮어쓴다(시드/관리자 코드용).
  async function upsertWithId(id, data) {
    const payload = { ...cleanWrite(data), updated_date: nowIso() };
    if (!payload.created_date) payload.created_date = nowIso();
    await setDoc(doc(db, collectionName(entityName), String(id)), payload, { merge: true });
    invalidate(entityName);
    return { id: String(id), ...payload };
  }

  async function count(q) {
    const rows = await fetchRows(entityName);
    return (q ? rows.filter((r) => matches(r, q)) : rows).length;
  }

  return { list, filter, get, create, bulkCreate, update, delete: remove, remove, count, upsertWithId, fetchRows: () => fetchRows(entityName) };
}

/* 편의: 특정 엔티티의 모든 행(캐시 무시) */
export async function fetchEntityRows(entityName, opts) {
  return fetchRows(entityName, opts);
}

export { limitFn };
