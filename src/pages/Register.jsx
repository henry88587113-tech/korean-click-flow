import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { checkDeviceSignupAllowed, recordDeviceSignup } from "@/lib/signupDeviceGuard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock, Loader2 } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Checkbox } from "@/components/ui/checkbox";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import InAppBrowserBanner from "@/components/auth/InAppBrowserBanner";
import { toast } from "@/components/ui/use-toast";
import { useI18n } from "@/i18n/I18nContext";
import { trackSignupSubmit } from "@/services/attributionService";
import { safeReturnTo } from "@/lib/authReturnTo";
import { detectInAppBrowser, GOOGLE_AUTH_NOTICE_EVENT } from "@/lib/googleAuth";

const CONSENT_NOTICE = "회원가입을 위해 이용약관과 개인정보처리방침에 동의해주세요.";

export default function Register() {
  const { t } = useI18n();
  // 공유받은 시험 등 원래 보던 화면으로 가입 완료 후 돌아온다(같은 출처 경로만 허용).
  const returnTo = safeReturnTo();
  const loginHref = returnTo !== "/" ? `/login?returnTo=${encodeURIComponent(returnTo)}` : "/login";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Google 가입 상태 — 중복 팝업 방지 + 조용한 안내(취소·인앱·실패)
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleNotice, setGoogleNotice] = useState(null);
  const inApp = detectInAppBrowser();
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);
  const allAgreed = agreedTerms && agreedPrivacy;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!agreedTerms || !agreedPrivacy) {
      setError(CONSENT_NOTICE);
      return;
    }
    if (password !== confirmPassword) {
      setError(t("p2.auth.passwordMismatch2"));
      return;
    }
    setLoading(true);
    try {
      // 문자(SMS) 비용 0원 '1기기 1계정' — 같은 폰에서 추가 가입을 막는다(관리자·테스트 기기 예외).
      const deviceCheck = await checkDeviceSignupAllowed({ email });
      if (!deviceCheck.allowed) {
        setError(deviceCheck.message || t("p2.auth.deviceAlreadyUsed"));
        setLoading(false);
        return;
      }
      const registered = await base44.auth.register({ email, password });
      // 가입 양식 제출 성공 전환 이벤트 (기존 가입 로직은 변경 없음)
      trackSignupSubmit("/register");
      // Firebase 가입은 이메일 인증 코드 없이 세션이 바로 생긴다(requires_otp === false).
      if (registered && registered.requires_otp === false) {
        try {
          await recordDeviceSignup({ email, userId: registered?.user?.id || "", channel: "email" });
        } catch {}
        try {
          await base44.functions.invoke("recordUserConsent", { consent_source: "email_signup" });
        } catch {}
        window.location.href = `${window.location.pathname}#${returnTo}`;
        window.location.reload();
        return;
      }
      setShowOtp(true);
    } catch (err) {
      setError(t("p2.auth.registerFail"));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({ email, otpCode });
      if (result?.access_token) {
        base44.auth.setToken(result.access_token);
      }
      // 가입 완료 후 동의 사실 서버 기록(기록 실패해도 가입·이동은 정상 진행)
      try {
        await base44.functions.invoke("recordUserConsent", { consent_source: "email_signup" });
      } catch {}
      window.location.href = `${window.location.pathname}#${returnTo}`;
    } catch (err) {
      setError(t("p2.auth.invalidOtp"));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    try {
      await base44.auth.resendOtp(email);
      toast({ title: t("p2.auth.resendDone") });
    } catch (err) {
      setError(t("p2.auth.registerFail"));
    }
  };

  // 리디렉트 복귀 결과·안내 1회 확인 (팝업 차단으로 signInWithRedirect 에 넘어갔던 경우)
  useEffect(() => {
    let alive = true;
    Promise.resolve(base44.auth.completeGoogleRedirect?.())
      .then(() => {
        if (!alive) return;
        const notice = base44.auth.takeGoogleAuthNotice?.();
        if (notice) setGoogleNotice(notice);
      })
      .catch(() => {});
    const onNotice = (e) => {
      if (e?.detail) {
        setGoogleNotice(e.detail);
        try { base44.auth.takeGoogleAuthNotice?.(); } catch { /* noop */ }
      }
    };
    window.addEventListener(GOOGLE_AUTH_NOTICE_EVENT, onNotice);
    return () => {
      alive = false;
      window.removeEventListener(GOOGLE_AUTH_NOTICE_EVENT, onNotice);
    };
  }, []);

  const handleGoogle = useCallback(async () => {
    if (googleBusy) return;
    if (!agreedTerms || !agreedPrivacy) {
      setError(CONSENT_NOTICE);
      return;
    }
    if (inApp) {
      // 카카오톡·인스타 등 인앱 브라우저 — Google OAuth 자체가 막혀 있어 팝업을 띄우지 않는다.
      setGoogleNotice({ kind: "inapp" });
      return;
    }
    setError("");
    setGoogleNotice(null);
    setGoogleBusy(true);
    try {
      // 구글 가입도 같은 원칙(1기기 1계정) — 이미 이 기기로 가입한 계정이 있으면 시작하지 않는다.
      const deviceCheck = await checkDeviceSignupAllowed({});
      if (!deviceCheck.allowed) {
        setError(deviceCheck.message || t("p2.auth.deviceAlreadyUsed"));
        return;
      }
      // Google 가입 완료(OAuth 복귀) 후 기록되도록 임시 저장. 기존 회원 로그인(/login)에는 영향 없음.
      sessionStorage.setItem(
        "malmoonclick_pending_consent",
        JSON.stringify({ terms_agreed: true, privacy_agreed: true, consent_source: "google_signup" })
      );
      const res = await base44.auth.loginWithProvider("google", returnTo);
      if (res?.canceled) {
        try { sessionStorage.removeItem("malmoonclick_pending_consent"); } catch { /* noop */ }
        setGoogleNotice({ kind: "cancel" });
      } else if (res?.inAppBrowser) {
        try { sessionStorage.removeItem("malmoonclick_pending_consent"); } catch { /* noop */ }
        setGoogleNotice({ kind: "inapp" });
      } else if (res?.redirecting) {
        setGoogleNotice({ kind: "redirecting" });
      } else if (res?.inFlight) { /* 이미 로그인 창을 여는 중 */ }
      else if (!res?.ok && res?.error) setGoogleNotice({ kind: "error", code: res.code || "" });
    } catch (err) {
      try { sessionStorage.removeItem("malmoonclick_pending_consent"); } catch { /* noop */ }
      setGoogleNotice({ kind: "error", code: err?.code || "" });
    } finally {
      setGoogleBusy(false);
    }
  }, [agreedTerms, agreedPrivacy, googleBusy, inApp, returnTo, t]);

  if (showOtp) {
    return (
      <AuthLayout
        icon={Mail}
        title={t("p2.auth.verifyEmailTitle")}
        subtitle={t("p2.auth.verifyEmailSubtitle", { email })}
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            maxLength={6}
            value={otpCode}
            onChange={setOtpCode}
            autoFocus
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={handleVerify}
          disabled={loading || otpCode.length < 6}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {t("p2.auth.verifying")}
            </>
          ) : (
            t("p2.auth.verifyBtn")
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground mt-4">
          {t("p2.auth.didntReceive")}{" "}
          <button onClick={handleResend} className="text-primary font-medium hover:underline">
            {t("p2.auth.resend")}
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title={t("p2.auth.createAccount")}
      subtitle={t("p2.auth.signUpToStart")}
      footer={
        <>
          {t("p2.auth.alreadyHaveAccount")}{" "}
          <Link to={loginHref} className="text-primary font-medium hover:underline">
            {t("p2.auth.loginHere")}
          </Link>
        </>
      }
    >
      <InAppBrowserBanner />

      <Button
        variant="outline"
        className="w-full h-12 text-sm font-medium mb-3"
        onClick={handleGoogle}
        disabled={googleBusy}
        data-testid="google-signup-btn"
      >
        {googleBusy ? (
          <>
            <Loader2 className="w-5 h-5 mr-2 animate-spin" />
            {t("p32.googleAuth.openingMsg")}
          </>
        ) : (
          <>
            <GoogleIcon className="w-5 h-5 mr-2" />
            {t("auth.googleLogin")}
          </>
        )}
      </Button>

      {googleNotice?.kind === "cancel" && (
        <div
          data-testid="google-auth-cancel-msg"
          className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm font-semibold leading-relaxed text-amber-900"
        >
          <p>{t("p32.googleAuth.canceledMsg")}</p>
          <Link
            to="/games/hangul-roulette"
            data-testid="google-auth-guest-link"
            className="mt-2 flex min-h-[46px] w-full items-center justify-center rounded-xl bg-emerald-600 px-3 text-sm font-extrabold text-white"
          >
            {t("p32.googleAuth.guestBtn")}
          </Link>
        </div>
      )}
      {googleNotice?.kind === "inapp" && (
        <div
          data-testid="google-auth-inapp-msg"
          className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left text-sm font-semibold leading-relaxed text-amber-900"
        >
          {t("p32.googleAuth.inAppBlockedMsg")}
        </div>
      )}
      {googleNotice?.kind === "redirecting" && (
        <div data-testid="google-auth-redirecting-msg" className="mb-4 rounded-xl bg-blue-50 p-3 text-sm font-semibold text-blue-800">
          {t("p32.googleAuth.redirectingMsg")}
        </div>
      )}
      {googleNotice?.kind === "error" && (
        <div data-testid="google-auth-error-msg" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive">
          {t("p32.googleAuth.failedMsg")}
        </div>
      )}

      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-3 text-muted-foreground">{t("p2.auth.orDivider")}</span>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">{t("auth.password")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">{t("auth.confirmPassword")}</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <Checkbox
              checked={allAgreed}
              onCheckedChange={(v) => {
                const next = v === true;
                setAgreedTerms(next);
                setAgreedPrivacy(next);
              }}
            />
            <span className="text-sm font-semibold">전체 동의</span>
          </label>
          <div className="border-t border-border" />
          <label className="flex items-start gap-2.5 cursor-pointer">
            <Checkbox
              checked={agreedTerms}
              onCheckedChange={(v) => setAgreedTerms(v === true)}
              className="mt-0.5"
            />
            <span className="text-sm leading-relaxed">
              <span className="font-medium text-muted-foreground">[필수]</span>{" "}
              이용약관 동의{" "}
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-medium hover:underline"
              >
                전문 보기
              </a>
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <Checkbox
              checked={agreedPrivacy}
              onCheckedChange={(v) => setAgreedPrivacy(v === true)}
              className="mt-0.5"
            />
            <span className="text-sm leading-relaxed">
              <span className="font-medium text-muted-foreground">[필수]</span>{" "}
              개인정보처리방침 동의{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary font-medium hover:underline"
              >
                전문 보기
              </a>
            </span>
          </label>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {t("p2.auth.registering")}
            </>
          ) : (
            t("auth.registerButton")
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}