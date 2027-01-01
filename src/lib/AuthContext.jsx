/**
 * AuthContext — Firebase Auth 기반 인증 상태.
 *
 * 원본(Base44) 은 앱 공개설정 API 와 토큰을 조회했지만, 이 배포본은 Firebase 세션을
 * 그대로 쓴다. 공개 화면(홈·게임·교재·공지)은 로그인 없이 열린다.
 */
import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { authApi } from '@/api/auth';

const AuthContext = createContext(undefined);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [isLoadingPublicSettings, setIsLoadingPublicSettings] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [appPublicSettings, setAppPublicSettings] = useState({ id: 'korean-click-flow', public_settings: {} });
  const firstRun = useRef(true);

  const checkUserAuth = useCallback(async () => {
    try {
      setIsLoadingAuth(true);
      const me = await base44.auth.me();
      setUser(me);
      setIsAuthenticated(true);
      setAuthError(null);
    } catch (error) {
      setUser(null);
      setIsAuthenticated(false);
      if (error?.status === 401 || error?.status === 403) setAuthError(null);
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  }, []);

  const checkAppState = useCallback(async () => {
    setIsLoadingPublicSettings(true);
    await checkUserAuth();
    setIsLoadingPublicSettings(false);
  }, [checkUserAuth]);

  // 구글 로그인이 팝업 차단 등으로 리디렉트에 넘어갔던 경우, 돌아온 결과를 여기서 마무리한다.
  // (복귀 전에 기억한 returnTo 로 이동 · 취소/실패 안내는 로그인 화면이 꺼내 간다)
  useEffect(() => {
    Promise.resolve(authApi.completeGoogleRedirect?.()).catch(() => {});
  }, []);

  useEffect(() => {
    const unsubscribe = authApi.onChange(async (fbUser) => {
      if (fbUser) {
        try {
          const me = await base44.auth.me();
          setUser(me);
          setIsAuthenticated(true);
        } catch (e) {
          setUser({ id: fbUser.uid, email: fbUser.email, full_name: fbUser.displayName || fbUser.email, role: 'user' });
          setIsAuthenticated(true);
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
      setIsLoadingAuth(false);
      setIsLoadingPublicSettings(false);
      setAuthChecked(true);
      if (firstRun.current) {
        firstRun.current = false;
        checkAppState();
      }
    });
    return unsubscribe;
  }, [checkAppState]);

  useEffect(() => {
    if (authChecked && isAuthenticated) {
      const url = new URL(window.location.href);
      if (url.searchParams.has('is_new_user')) {
        url.searchParams.delete('is_new_user');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, [authChecked, isAuthenticated]);

  const logout = (shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    base44.auth.logout(shouldRedirect ? window.location.href : null);
  };

  const navigateToLogin = () => {
    base44.auth.redirectToLogin('/');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoadingAuth,
        isLoadingPublicSettings,
        authError,
        appPublicSettings,
        authChecked,
        logout,
        navigateToLogin,
        checkUserAuth,
        checkAppState,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
