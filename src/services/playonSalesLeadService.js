/**
 * 말문클릭 상담 신청 → 통합 영업센터(playon-academy Firestore) sales_leads 저장.
 *
 * 말문클릭 앱 자체는 korean-click-flow 프로젝트를 쓰므로,
 * 영업센터용으로 이름 붙인 별도 Firebase 앱('playon-sales')을 하나 더 띄운다.
 * (playon-academy 규칙: 읽기 공개, 쓰기는 익명 세션 있으면 허용)
 */
import { initializeApp, getApps } from "firebase/app";
import { getAuth, onAuthStateChanged, signInAnonymously } from "firebase/auth";
import { getFirestore, collection, addDoc } from "firebase/firestore";

const PLAYON_CONFIG = {
  apiKey: "AIzaSyC9HzfiqS21HlJfK31lkr7YpIV4HLUTMqQ",
  authDomain: "playon-academy.firebaseapp.com",
  projectId: "playon-academy",
  storageBucket: "playon-academy.firebasestorage.app",
  messagingSenderId: "380699138761",
  appId: "1:380699138761:web:09850d04335521b1648b18",
};

let authPromise = null;

function playonApp() {
  const name = "playon-sales";
  const found = getApps().find((a) => a.name === name);
  return found || initializeApp(PLAYON_CONFIG, name);
}

function ensureAuth() {
  if (authPromise) return authPromise;
  authPromise = new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      resolve(ok);
    };
    try {
      const auth = getAuth(playonApp());
      onAuthStateChanged(auth, (user) => {
        if (user) finish(true);
      });
      signInAnonymously(auth).catch(() => finish(false));
      setTimeout(() => finish(false), 9000);
    } catch (e) {
      finish(false);
    }
  });
  return authPromise;
}

/**
 * @param {object} lead - type:'malmoonclick' 등 sales_leads 필드
 * @returns {Promise<{ok:boolean, id?:string, error?:string}>}
 */
export async function submitPlayonSalesLead(lead) {
  const ok = await ensureAuth();
  if (!ok) return { ok: false, error: "auth_failed" };
  try {
    const db = getFirestore(playonApp());
    const ref = await addDoc(collection(db, "sales_leads"), {
      type: "malmoonclick",
      brand: "말문클릭",
      status: "new",
      source: "malmoonclick_apply",
      ...lead,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return { ok: true, id: ref.id };
  } catch (e) {
    return { ok: false, error: e?.code || e?.message || "save_failed" };
  }
}
