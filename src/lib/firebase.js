/**
 * Firebase 초기화 — 말문클릭 전용 독립 프로젝트(korean-click-flow).
 *
 * - Firestore: asia-northeast3 (서울) Standard
 * - Auth: 이메일/비밀번호 + Google
 * - 요금제: Spark (카드 미연결, 0원)
 *
 * 설정은 VITE_FIREBASE_* 환경변수로 덮어쓸 수 있고, 없으면 아래 기본값을 쓴다.
 * apiKey 는 공개 식별자로, 웹 페이지에 포함되는 것이 정상이다.
 */
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyClwPnSFcLPbn3-urvwyhShoa_hBb-QlRQ',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'korean-click-flow.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'korean-click-flow',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'korean-click-flow.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '471044503667',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:471044503667:web:2dca350a1456265b2dd206',
};

export const firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp); // 기본 캐시 = memoryLocalCache (IndexedDB 미사용)

/* ── IndexedDB 안전 장치 ────────────────────────────────────────────────
   Safari 일부 환경·저장공간 부족·사생활 보호 모드에서는 IndexedDB 가
   "Unable to open database file on disk" 로 열리지 않는다.
   그러면 Firebase Auth 의 로컬 지속성이 800ms 마다 같은 거부(unhandledrejection)를 쏟아 내고,
   로그인 유지도 깨진다. (2026-12-22 07:42~08:12 관제탑 보고 원인)
   · 시작 시 IndexedDB 가 실제로 동작하는지 먼저 확인해, 안 되면 sessionStorage 지속성
     (그것도 안 되면 메모리 지속성)으로 내린다.
   · 사용 중에 이 오류가 뜨면 전역에서 잡아 한 번만 안내하고, sessionStorage/메모리 폴백으로 내린다. */

const IDB_ERROR_RE = /Unable to open database file on disk|UnknownError.*(?:database|IDB|IndexedDB)|IndexedDB.*(?:failed|error)|A mutation operation was attempted on a database that did not allow mutations/i;

/** IndexedDB 를 열 수 없다는 오류인가 */
export function isIndexedDbError(error) {
  const msg = typeof error === 'string' ? error : (error?.message || String(error || ''));
  return IDB_ERROR_RE.test(msg);
}

/** IndexedDB 가 실제로 열리고 쓰기까지 되는지 확인 (최대 2.5초) */
function probeIndexedDb(timeoutMs = 2500) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    try {
      if (typeof indexedDB === 'undefined' || !indexedDB) {
        finish(false);
        return;
      }
      const req = indexedDB.open('malmun_idb_probe', 1);
      req.onupgradeneeded = () => {
        try { req.result.createObjectStore('t'); } catch { /* noop */ }
      };
      req.onerror = () => finish(false);
      req.onblocked = () => finish(false);
      req.onsuccess = () => {
        try {
          const probeDb = req.result;
          const tx = probeDb.transaction('t', 'readwrite');
          tx.objectStore('t').put('ok', 'k');
          const closeProbe = () => {
            try { probeDb.close(); } catch { /* noop */ }
            try { indexedDB.deleteDatabase('malmun_idb_probe'); } catch { /* noop */ }
          };
          tx.oncomplete = () => { closeProbe(); finish(true); };
          tx.onerror = () => { closeProbe(); finish(false); };
          tx.onabort = () => { closeProbe(); finish(false); };
        } catch {
          finish(false);
        }
      };
      setTimeout(() => finish(false), timeoutMs);
    } catch {
      finish(false);
    }
  });
}

function sessionStorageUsable() {
  try {
    const k = '__kcf_s_probe__';
    sessionStorage.setItem(k, '1');
    sessionStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

/** 시작 시 안전한 로그인 지속성 선택 — IndexedDB 가 안 되면 localStorage 대신 sessionStorage/메모리 */
async function applySafeAuthPersistence() {
  try {
    if (await probeIndexedDb()) {
      await setPersistence(auth, browserLocalPersistence).catch(() => {});
      return;
    }
    const target = sessionStorageUsable() ? browserSessionPersistence : inMemoryPersistence;
    try {
      await setPersistence(auth, target);
    } catch {
      await setPersistence(auth, inMemoryPersistence).catch(() => {});
    }
  } catch {
    /* noop */
  }
}
applySafeAuthPersistence();

let idbFallbackApplied = false;
const IDB_TOAST_KEY = 'malmun_idb_toast_v1';

/** 저장소를 열 수 없다는 안내 토스트(한·영 병기) — 한 세션에 한 번만 */
function showStorageToast() {
  try {
    if (typeof document === 'undefined' || !document.body) return;
    if (document.getElementById('kcf-idb-toast')) return;
    if (sessionStorage.getItem(IDB_TOAST_KEY)) return;
    sessionStorage.setItem(IDB_TOAST_KEY, '1');
    const el = document.createElement('div');
    el.id = 'kcf-idb-toast';
    el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(66px + env(safe-area-inset-bottom));z-index:2147483000;max-width:min(92vw,440px);background:#0f172a;color:#fff;border-radius:14px;padding:12px 14px;font:600 13px/1.5 system-ui,-apple-system,"Malgun Gothic",sans-serif;box-shadow:0 8px 28px rgba(2,6,23,.35);display:flex;gap:10px;align-items:flex-start;';
    el.innerHTML = '<span style="flex:1">저장 공간을 열 수 없어요. 이번 방문 동안만 로그인이 유지될 수 있어요.<br><span style="font-weight:500;color:#cbd5e1">Browser storage is unavailable. You may need to sign in again next time.</span></span><button type="button" aria-label="닫기" style="border:0;background:transparent;color:#94a3b8;font-size:18px;line-height:1;cursor:pointer;padding:0 2px">×</button>';
    el.querySelector('button').addEventListener('click', () => el.remove());
    document.body.appendChild(el);
    setTimeout(() => { try { el.remove(); } catch { /* noop */ } }, 9000);
  } catch {
    /* noop */
  }
}

/** 깨진 IndexedDB 지속성을 멈추고 sessionStorage/메모리 지속성으로 내린다. */
function rescueAuthPersistenceFromIdb() {
  if (idbFallbackApplied) return;
  idbFallbackApplied = true;
  try {
    // 깨진 지속성의 800ms 폴링(setInterval)을 멈춘다 — 같은 거부가 계속 쏟아지지 않게.
    const pm = auth && auth.persistenceManager;
    const broken = pm && pm.persistence;
    if (broken && typeof broken.stopPolling === 'function') broken.stopPolling();
    if (pm && pm.persistence && pm.persistence !== inMemoryPersistence) {
      const next = sessionStorageUsable() ? browserSessionPersistence : inMemoryPersistence;
      try { if (typeof pm.delete === 'function') pm.delete(); } catch { /* noop */ }
      pm.persistence = next;
      try {
        if (pm.fullUserKey && pm.boundEventHandler && typeof next._addListener === 'function') {
          next._addListener(pm.fullUserKey, pm.boundEventHandler);
        }
      } catch { /* noop */ }
    }
  } catch {
    /* noop */
  }
  showStorageToast();
}

/** IndexedDB 오류 전역 안전 처리 — main.jsx 에서 한 번 호출한다. */
export function installIndexedDbFallback() {
  if (typeof window === 'undefined' || window.__kcfIdbGuard) return;
  window.__kcfIdbGuard = true;
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event && event.reason;
    const msg = typeof reason === 'string' ? reason : (reason && reason.message) || '';
    if (!IDB_ERROR_RE.test(msg)) return;
    try { event.preventDefault(); } catch { /* noop */ }
    rescueAuthPersistenceFromIdb();
  });
  window.addEventListener('error', (event) => {
    const msg = (event && (event.message || (event.error && event.error.message))) || '';
    if (IDB_ERROR_RE.test(msg)) rescueAuthPersistenceFromIdb();
  }, true);
}

/** 관리자 이메일 — Firestore 규칙(firestore.rules)의 adminEmails 와 같은 목록이어야 한다. */
export const ADMIN_EMAILS = ['henry88587113@gmail.com', 'admin@malmunclick.com'];

export function isAdminEmail(email) {
  return ADMIN_EMAILS.includes(String(email || '').toLowerCase());
}
