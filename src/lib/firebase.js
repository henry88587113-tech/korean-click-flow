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
import { getAuth, setPersistence, browserLocalPersistence } from 'firebase/auth';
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
export const db = getFirestore(firebaseApp);

// 새로고침 후에도 로그인이 유지되도록 로컬 지속성 사용(브라우저가 거부하면 무시).
setPersistence(auth, browserLocalPersistence).catch(() => {});

/** 관리자 이메일 — Firestore 규칙(firestore.rules)의 adminEmails 와 같은 목록이어야 한다. */
export const ADMIN_EMAILS = ['henry88587113@gmail.com', 'admin@malmunclick.com'];

export function isAdminEmail(email) {
  return ADMIN_EMAILS.includes(String(email || '').toLowerCase());
}
