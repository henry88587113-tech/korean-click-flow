/**
 * auth.js — Firebase Auth 를 Base44 인증 표면으로 감싼다.
 *
 * 로그인·가입·로그아웃·비밀번호 재설정만 이 파일이 책임진다.
 * (추후 배틀링고 통합 로그인으로 바꿀 때 이 파일과 AuthContext 만 교체하면 된다.)
 *
 * Firebase Auth 설정: 이메일/비밀번호, Google 제공자 사용.
 */
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import { auth, isAdminEmail } from '@/lib/firebase';
import { reportUserBlock } from '@/lib/errorReporter';
import { createEntityApi } from './db';

let currentUserCache = null;

function displayNameFrom(user) {
  return user?.displayName || String(user?.email || '').split('@')[0] || '학습자';
}

/** Firebase 사용자 → 앱이 쓰는 사용자 객체(Base44 User 형태) */
export function mapUser(firebaseUser, profile = null) {
  if (!firebaseUser) return null;
  const email = firebaseUser.email || '';
  return {
    id: firebaseUser.uid,
    email,
    full_name: profile?.display_name || displayNameFrom(firebaseUser),
    display_name: profile?.display_name || displayNameFrom(firebaseUser),
    role: isAdminEmail(email) ? 'admin' : profile?.role || 'user',
    profile_image_url: profile?.profile_image_url || firebaseUser.photoURL || '',
    country_code: profile?.country_code || '',
    created_date: firebaseUser.metadata?.creationTime || new Date().toISOString(),
    email_verified: !!firebaseUser.emailVerified,
    provider: firebaseUser.providerData?.[0]?.providerId || 'password',
  };
}

/** 로그인한 사용자의 프로필 문서(users 컬렉션 = User 엔티티) */
async function ensureUserDoc(firebaseUser) {
  if (!firebaseUser) return null;
  const users = createEntityApi('User');
  try {
    const snap = await users.fetchRows();
    const hit = snap.find((row) => row.id === firebaseUser.uid || row.user_id === firebaseUser.uid || row.email === firebaseUser.email);
    if (hit) return hit;
  } catch (e) {
    /* 읽기 실패는 치명적이지 않다 */
  }
  return null;
}

export const authApi = {
  async me() {
    const user = auth.currentUser;
    if (!user) {
      const err = new Error('not_authenticated');
      err.status = 401;
      throw err;
    }
    const profile = await ensureUserDoc(user);
    currentUserCache = mapUser(user, profile);
    return currentUserCache;
  },

  async isAuthenticated() {
    return !!auth.currentUser;
  },

  async loginViaEmailPassword(email, password) {
    try {
      const cred = await signInWithEmailAndPassword(auth, String(email).trim(), String(password));
      return mapUser(cred.user);
    } catch (e) {
      // 🚨 조용한 로그인 실패 신고 — 개인정보(이메일·비번) 없이 코드만(scrubPii 한 번 더 제거)
      reportUserBlock({ site: 'korean-click-flow', action: 'login', code: e?.code || 'login-failed', message: e?.message || '이메일 로그인 실패' });
      throw e;
    }
  },

  async register({ email, password }) {
    try {
      const cred = await createUserWithEmailAndPassword(auth, String(email).trim(), String(password));
      // Base44 는 OTP 확인 단계가 있었지만 Firebase 는 가입 즉시 세션이 생기므로
      // requires_otp:false 로 알려 화면이 바로 다음 단계로 넘어가게 한다.
      return { ok: true, requires_otp: false, access_token: await cred.user.getIdToken(), user: mapUser(cred.user) };
    } catch (e) {
      reportUserBlock({ site: 'korean-click-flow', action: 'signup', code: e?.code || 'signup-failed', message: e?.message || '회원가입 실패' });
      throw e;
    }
  },

  async verifyOtp({ email }) {
    const user = auth.currentUser;
    if (user?.email && String(user.email).toLowerCase() === String(email || '').toLowerCase()) {
      return { access_token: await user.getIdToken(), user: mapUser(user) };
    }
    const err = new Error('invalid_code');
    err.status = 400;
    throw err;
  },

  async resendOtp() {
    return { ok: true };
  },

  async loginWithProvider(provider, returnTo = '/') {
    if (provider !== 'google') throw new Error(`unsupported_provider:${provider}`);
    const prov = new GoogleAuthProvider();
    prov.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, prov);
    } catch (e) {
      // 🚨 조용한 구글 로그인 실패 신고 — 사용자가 팝업을 닫았으면 코드에 따라 severity:'cancel' 참고 구분
      reportUserBlock({ site: 'korean-click-flow', action: 'login', code: e?.code || 'google-login-failed', message: e?.message || '구글 로그인 실패' });
      throw e;
    }
    const target = returnTo && returnTo.startsWith('/') ? `#${returnTo}` : '#/';
    window.location.replace(`${window.location.pathname}${target}`);
    return { ok: true };
  },

  async logout(redirectUrl) {
    await signOut(auth);
    currentUserCache = null;
    if (redirectUrl) {
      window.location.replace(`${window.location.pathname}#/`);
    }
    return true;
  },

  redirectToLogin(returnTo = '/') {
    const to = returnTo && returnTo.startsWith('/') ? returnTo : '/';
    window.location.hash = `#/login?returnTo=${encodeURIComponent(to)}`;
  },

  setToken() {
    // Firebase 는 SDK 가 토큰을 관리한다. Base44 시절 호출부 호환용 no-op.
    return true;
  },

  async updateMe(patch = {}) {
    const user = auth.currentUser;
    if (!user) throw new Error('not_authenticated');
    if (patch.full_name && patch.full_name !== user.displayName) {
      await updateProfile(user, { displayName: patch.full_name });
    }
    return { ...mapUser(user), ...patch };
  },

  async resetPasswordRequest(email) {
    await sendPasswordResetEmail(auth, String(email).trim());
    return { ok: true };
  },

  async resetPassword({ newPassword }) {
    if (!auth.currentUser) throw new Error('not_authenticated');
    await updatePassword(auth.currentUser, newPassword);
    return { ok: true };
  },

  onChange(cb) {
    return onAuthStateChanged(auth, cb);
  },

  currentUserSync() {
    const user = auth.currentUser;
    return user ? { id: user.uid, email: user.email } : null;
  },
};

export { ensureUserDoc };
