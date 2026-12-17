import React, { useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LogIn, Mail, Lock, Loader2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import { useI18n } from "@/i18n/I18nContext";
import { safeReturnTo } from "@/lib/authReturnTo";
import { unlockDeviceLimit, relockDeviceLimit, isDeviceLimitBypassed } from "@/lib/deviceId";

export default function Login() {
  const { t } = useI18n();
  // 공유받은 시험 등 원래 보던 화면으로 로그인 후 돌아온다(같은 출처 경로만 허용).
  const returnTo = safeReturnTo();
  const registerHref = returnTo !== "/" ? `/register?returnTo=${encodeURIComponent(returnTo)}` : "/register";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // 관리자·QA 테스트 기기 해제 (1기기 1계정 제한 예외)
  const [showUnlock, setShowUnlock] = useState(false);
  const [unlockCode, setUnlockCode] = useState("");
  const [unlockMsg, setUnlockMsg] = useState("");
  const [bypassed, setBypassed] = useState(() => isDeviceLimitBypassed());

  const handleUnlock = (e) => {
    e.preventDefault();
    if (unlockDeviceLimit(unlockCode)) {
      setBypassed(true);
      setUnlockMsg("✅ 이 기기는 테스트 기기로 해제됐어요. 이제 여러 계정을 만들 수 있어요.");
      setUnlockCode("");
    } else {
      setUnlockMsg("코드가 맞지 않아요.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await base44.auth.loginViaEmailPassword(email, password);
      window.location.href = `${window.location.pathname}#${returnTo}`;
      window.location.reload();
    } catch (err) {
      setError(t("p2.auth.invalidCredentials"));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = () => {
    base44.auth.loginWithProvider("google", returnTo);
  };

  return (
    <AuthLayout
      icon={LogIn}
      title={t("p2.auth.welcomeBack")}
      subtitle={t("p2.auth.logInToAccount")}
      footer={
        <>
          {t("p2.auth.dontHaveAccount")}{" "}
          <Link to={registerHref} className="text-primary font-medium hover:underline">
            {t("p2.auth.createOne")}
          </Link>
        </>
      }
    >
      <Button
        variant="outline"
        className="w-full h-12 text-sm font-medium mb-6"
        onClick={handleGoogle}
      >
        <GoogleIcon className="w-5 h-5 mr-2" />
        {t("auth.googleLogin")}
      </Button>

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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <Link to="/forgot-password" className="text-xs text-primary hover:underline">
              {t("auth.forgotPassword")}
            </Link>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              {t("p2.auth.loggingIn")}
            </>
          ) : (
            t("auth.loginButton")
          )}
        </Button>
      </form>

      {/* 관리자·테스트 기기 해제 — 선생님·QA가 한 폰에서 여러 계정을 시험할 때만 쓴다. */}
      <div className="mt-6 border-t border-border pt-4 text-center" data-testid="device-unlock-area">
        {bypassed ? (
          <p className="text-xs text-green-600">
            이 기기는 테스트 기기로 해제돼 있어요.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => { relockDeviceLimit(); setBypassed(false); setUnlockMsg(""); }}
            >
              다시 잠그기
            </button>
          </p>
        ) : (
          <>
            <button
              type="button"
              className="text-xs text-muted-foreground underline"
              onClick={() => { setShowUnlock((v) => !v); setUnlockMsg(""); }}
            >
              관리자·테스트 기기 해제
            </button>
            {showUnlock && (
              <form onSubmit={handleUnlock} className="mt-2 flex items-center justify-center gap-2">
                <Input
                  type="password"
                  inputMode="numeric"
                  value={unlockCode}
                  onChange={(e) => setUnlockCode(e.target.value)}
                  placeholder="관리자 코드"
                  className="h-9 w-32 text-center text-sm"
                  data-testid="device-unlock-code"
                />
                <Button type="submit" variant="outline" className="h-9 text-xs" data-testid="device-unlock-submit">해제</Button>
              </form>
            )}
            {unlockMsg && <p className="mt-2 text-xs text-destructive">{unlockMsg}</p>}
          </>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          같은 휴대폰에서는 1개 계정만 만들 수 있어요. (문자 인증 없이 0원으로 중복 가입만 막습니다 · 관리자 코드는 본사에서 안내합니다)
        </p>
      </div>
    </AuthLayout>
  );
}