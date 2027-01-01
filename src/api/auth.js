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
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import { auth, isAdminEmail } from '@/lib/firebase';
import { reportUserBlock } from '@/lib/errorReporter';
import {
  detectInAppBrowser,
  isInAppBrowser,
  isGoogleUserCancelCode,
  isGooglePopupFallbackCode,
  normalizeReturnPath,
  readGoogleRedirectPending,
  saveGoogleRedirectPending,
  clearGoogleRedirectPending,
  writeGoogleAuthNotice,
  takeGoogleAuthNotice as takeGoogleAuthNoticeFromStorage,
} from '@/lib/googleAuth';
import { createEntityApi } from './db';

let currentUserCache = null;
// 구글 로그인 팝업이 떠 있는 동안 두 번째 팝업이 겹쳐 열리지 않게 막는다(auth/cancelled-popup-request 예방).
let googleSignInInFlight = false;
// getRedirectResult 는 한 번만 확인한다(React StrictMode·재마운트에도 중복 호출 0).
let googleRedirectCheck = null;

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
      reportUserBlock({ site: 'malmun', action: 'login', code: e?.code || 'login-failed', message: e?.message || '이메일 로그인 실패' });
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
      reportUserBlock({ site: 'malmun', action: 'signup', code: e?.code || 'signup-failed', message: e?.message || '회원가입 실패' });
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

  /**
   * 구글 로그인 — 팝업 우선, 막히면 리디렉트 폴백, 인앱 브라우저는 주소 복사 안내.
   * 반환값:
   *  · { ok:true }                     팝업 로그인 성공(화면 이동함)
   *  · { ok:false, canceled:true }     사용자가 팝업을 닫음 → 조용한 인라인 안내(신고 안 함)
   *  · { ok:false, inFlight:true }     이미 로그인 창을 여는 중(중복 클릭 무시)
   *  · { ok:false, inAppBrowser:true } 카카오톡·인스타 등 인앱 브라우저 → 주소 복사 배너 안내
   *  · { ok:false, redirecting:true }  팝업이 막혀 signInWithRedirect 로 이동함
   */
  async loginWithProvider(provider, returnTo = '/') {
    if (provider !== 'google') throw new Error(`unsupported_provider:${provider}`);
    const safeReturn = normalizeReturnPath(returnTo);
    if (isInAppBrowser()) {
      return { ok: false, inAppBrowser: true, browser: detectInAppBrowser() };
    }
    if (googleSignInInFlight) return { ok: false, inFlight: true };
    googleSignInInFlight = true;
    const prov = new GoogleAuthProvider();
    prov.setCustomParameters({ prompt: 'select_account' });
    try {
      await signInWithPopup(auth, prov);
      const target = `#${safeReturn}`;
      window.location.replace(`${window.location.pathname}${target}`);
      return { ok: true };
    } catch (e) {
      const code = String(e?.code || '');
      // 사용자가 직접 팝업을 닫음 — 오류 텔레메트리로 보내지 않고 화면에서 조용히 안내한다.
      if (isGoogleUserCancelCode(code)) {
        return { ok: false, canceled: true, code };
      }
      // 팝업이 차단됨 — 같은 탭에서 리디렉트 로그인으로 이어 간다.
      if (isGooglePopupFallbackCode(code)) {
        try {
          saveGoogleRedirectPending(safeReturn);
          await signInWithRedirect(auth, prov);
          return { ok: false, redirecting: true, code };
        } catch (re) {
          clearGoogleRedirectPending();
          reportUserBlock({ site: 'malmun', action: 'login', code: re?.code || code || 'google-redirect-failed', message: re?.message || '구글 로그인 리디렉트 실패' });
          throw re;
        }
      }
      // 🚨 조용한 구글 로그인 실패 신고 — 실제 실패만(닫기 취소는 위에서 조용히 처리)
      reportUserBlock({ site: 'malmun', action: 'login', code: code || 'google-login-failed', message: e?.message || '구글 로그인 실패' });
      throw e;
    } finally {
      googleSignInInFlight = false;
    }
  },

  /**
   * signInWithRedirect 로 돌아온 결과를 마무리한다.
   *  · 로그인 성공 → 리디렉트 전에 기억한 returnTo 화면으로 보낸다.
   *  · 취소 → 조용한 안내 1회를 남긴다(신고 안 함).
   *  · 실패 → 신고 + 로그인 화면에 보여 줄 안내를 남긴다.
   * 페이지 로드 때 AuthContext 와 Login 이 함께 불러도 한 번만 실행된다.
   */
  completeGoogleRedirect() {
    if (googleRedirectCheck) return googleRedirectCheck;
    googleRedirectCheck = (async () => {
      const pending = readGoogleRedirectPending();
      if (!pending) return { ok: false, skipped: true };
      try {
        const result = await getRedirectResult(auth);
        clearGoogleRedirectPending();
        if (result?.user) {
          const target = normalizeReturnPath(pending.returnTo);
          const nextUrl = `${window.location.origin}${window.location.pathname}#${target}`;
          const here = `${window.location.origin}${window.location.pathname}${window.location.hash || ''}`;
          if (here !== nextUrl) window.location.replace(nextUrl);
          return { ok: true, redirect: true, returnTo: target };
        }
        writeGoogleAuthNotice({ kind: 'cancel', code: '' });
        return { ok: false, canceled: true };
      } catch (e) {
        clearGoogleRedirectPending();
        const code = String(e?.code || '');
        if (isGoogleUserCancelCode(code)) {
          writeGoogleAuthNotice({ kind: 'cancel', code });
          return { ok: false, canceled: true, code };
        }
        reportUserBlock({ site: 'malmun', action: 'login', code: code || 'google-redirect-failed', message: e?.message || '구글 리디렉트 로그인 실패' });
        writeGoogleAuthNotice({ kind: 'error', code });
        return { ok: false, error: true, code };
      }
    })();
    return googleRedirectCheck;
  },

  /** 리디렉트 복귀 안내를 1회 꺼내 간다 */
  takeGoogleAuthNotice() {
    return takeGoogleAuthNoticeFromStorage();
  },
  /** 테스트용 — 모듈 상태(중복 팝업 가드·리디렉트 확인 캐시)를 초기화 */
  __resetGoogleAuthState() {
    googleSignInInFlight = false;
    googleRedirectCheck = null;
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
