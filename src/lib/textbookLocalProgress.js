/**
 * 교재 학습 로컬 폴백 — Firestore 저장이 막히거나 오프라인일 때 브라우저에 기록을 남긴다.
 *
 * 정책:
 * - 페이지 기록은 항상 로컬에 먼저 남긴 뒤 서버로 보낸다(서버 실패해도 학습 기록이 사라지지 않음).
 * - 서버 성공 시 로컬 '대기 중(pending)' 표시만 지우고 값을 지우지 않는다(같은 기기에서 이어 보기).
 * - 학습 초(seconds)는 서버 heartbeat 저장이 실패한 경우에만 로컬에 쌓인다.
 *   서버에 이미 반영된 시간을 로컬에 또 쌓지 않으므로 합산 시 중복되지 않는다.
 * - 화면에는 서버 값 + 로컬 값(미전송분)을 합쳐 보여 주고, '이 기기에 저장됨'을 표시한다.
 */
const KEY = 'malmun_textbook_local_progress_v1';

function readAll() {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeAll(map) {
  try {
    localStorage.setItem(KEY, JSON.stringify(map));
  } catch (e) {
    /* 저장 공간이 없으면 조용히 무시(서버 기록이 우선) */
  }
}

function blank() {
  return { pages_read: [], page_count: null, last_page: null, seconds: 0, updated_at: '', pending: false };
}

export function getLocalTextbookRecord(slug) {
  if (!slug) return null;
  const rec = readAll()[slug];
  if (!rec) return null;
  return { ...blank(), ...rec, pages_read: Array.isArray(rec.pages_read) ? rec.pages_read : [] };
}

export function saveLocalTextbookPage({ slug, page, pageCount, pagesRead }) {
  if (!slug) return null;
  const all = readAll();
  const rec = { ...blank(), ...(all[slug] || {}) };
  const list = new Set(Array.isArray(rec.pages_read) ? rec.pages_read : []);
  if (Number.isFinite(Number(page)) && Number(page) > 0) list.add(Number(page));
  if (Array.isArray(pagesRead)) pagesRead.forEach((p) => Number(p) > 0 && list.add(Number(p)));
  rec.pages_read = [...list].sort((a, b) => a - b);
  if (Number.isFinite(Number(pageCount)) && Number(pageCount) > 0) rec.page_count = Number(pageCount);
  if (Number.isFinite(Number(page)) && Number(page) > 0) {
    rec.last_page = Math.max(Number(rec.last_page) || 0, Number(page));
  }
  rec.updated_at = new Date().toISOString();
  rec.pending = true;
  all[slug] = rec;
  writeAll(all);
  return rec;
}

export function markLocalPageSynced(slug) {
  if (!slug) return;
  const all = readAll();
  if (!all[slug]) return;
  all[slug] = { ...all[slug], pending: false };
  writeAll(all);
}

export function addLocalStudySeconds(slug, seconds) {
  const add = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!slug || add <= 0) return;
  const all = readAll();
  const rec = { ...blank(), ...(all[slug] || {}) };
  rec.seconds = Math.max(0, Number(rec.seconds) || 0) + add;
  rec.updated_at = new Date().toISOString();
  all[slug] = rec;
  writeAll(all);
}

/** 서버 progress + 로컬 폴백 병합(표시 전용) */
export function mergeProgressWithLocal(serverProgress, slug) {
  const local = getLocalTextbookRecord(slug);
  if (!serverProgress && !local) return null;
  const base = serverProgress
    ? { ...serverProgress }
    : {
        status: 'in_progress',
        first_opened_at: null,
        last_opened_at: null,
        open_count: 0,
        total_active_seconds: 0,
        completed_at: null,
        last_page: null,
        page_count: null,
        progress_percent: null,
        progress_source: 'unavailable',
      };
  const out = { ...base };
  if (local) {
    out.total_active_seconds = Math.max(0, Number(base.total_active_seconds) || 0) + Math.max(0, Number(local.seconds) || 0);
    const localPageCount = Number(local.page_count) || 0;
    const localPages = Array.isArray(local.pages_read) ? local.pages_read.length : 0;
    if (!out.page_count && localPageCount > 0) out.page_count = localPageCount;
    if (out.last_page === null || out.last_page === undefined) {
      out.last_page = local.last_page || null;
    }
    if (out.progress_percent === null || out.progress_percent === undefined) {
      if (localPageCount > 0 && localPages > 0) {
        out.progress_percent = Math.min(100, Math.round((localPages / localPageCount) * 100));
        out.progress_source = 'internal';
      }
    }
    if (local.seconds > 0) out.has_local_seconds = true;
    if (local.updated_at && (!out.last_opened_at || new Date(local.updated_at) > new Date(out.last_opened_at))) {
      out.last_opened_at = local.updated_at;
    }
  }
  return out;
}
