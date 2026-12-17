import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2 } from "lucide-react";
import { recordDeviceSignup } from "@/lib/signupDeviceGuard";

const MARKER_KEY = "malmoonclick_oauth_new_user_marker";
const MARKER_TTL_MS = 30 * 60 * 1000; // 신규 OAuth 처리용 임시 마커 수명. TTL 경과 시 무효.
const PENDING_CONSENT_KEY = "malmoonclick_pending_consent";

// 탭 간 공유 가능한 짧은 수명의 신규 사용자 마커(OAuth 복귀 URL의 is_new_user 캡처분).
// 신규 OAuth 처리에만 사용, 동의 완료 즉시 제거, TTL 경과 또는 사용자 불일치 시 폐기 — 영구 상태 아님.
function writeNewUserMarker(uid) {
  if (!uid) return;
  try {
    localStorage.setItem(MARKER_KEY, JSON.stringify({ uid, ts: Date.now() }));
  } catch {}
}
function readNewUserMarker(uid) {
  try {
    const raw = localStorage.getItem(MARKER_KEY);
    if (!raw) return null;
    const marker = JSON.parse(raw);
    const expired =
      !marker || typeof marker.ts !== "number" || Date.now() - marker.ts > MARKER_TTL_MS;
    const foreign = !marker?.uid || (uid && marker.uid !== uid);
    if (expired || foreign) {
      localStorage.removeItem(MARKER_KEY);
      return null;
    }
    return marker;
  } catch {
    try { localStorage.removeItem(MARKER_KEY); } catch {}
    return null;
  }
}
function clearNewUserMarker() {
  try { localStorage.removeItem(MARKER_KEY); } catch {}
}
const TERMS_VERSION = "2026-10-18";
const PRIVACY_VERSION = "2026-10-18";

// Google OAuth 복귀 처리기 + 신규 사용자 필수 동의 게이트.
// 1) /register Google 가입: Register 화면이 임시 저장한 동의를 복귀 즉시 recordUserConsent로 기록.
// 2) /login Google 신규가입 우회 차단: Base44 OAuth 복귀 시 제공되는 is_new_user 쿼리 파라미터를
//    AuthContext의 파라미터 정리 전(같은 커밋의 렌더 단계)에 캡처해 TTL 있는 localStorage 마커로 저장하고,
//    동의 기록(UserConsent)이 확인될 때까지 앱 본 화면을 차단하는 동의 화면을 띄운다.
// 기존 회원(is_new_user 없음)은 게이트 없이 기존 동작 그대로 로그인된다(backfill·재동의 없음).
// 이메일 가입 흐름에는 영향이 없다(C-3 유지).
export default function SignupConsentRecorder() {
  const { isAuthenticated, user } = useAuth();
  const [status, setStatus] = useState(() => {
    // Base44 OAuth 복귀 URL의 is_new_user를 AuthContext의 파라미터 정리 전(같은 커밋 렌더 단계)에 캡처.
    // localStorage 마커로 저장하므로 어느 탭에서 복귀해도 게이트 판정이 유지된다.
    const params = new URLSearchParams(window.location.search);
    const isNewUser = params.get("is_new_user");
    if (isNewUser && isNewUser !== "0" && isNewUser !== "false" && user?.id) {
      writeNewUserMarker(user.id);
    }
    return "idle";
  });
  const [gateTerms, setGateTerms] = useState(false);
  const [gatePrivacy, setGatePrivacy] = useState(false);
  const [gateError, setGateError] = useState("");
  const gateAllAgreed = gateTerms && gatePrivacy;

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    // 신규 Google 사용자 게이트 판정: 동의 기록이 이미 있으면 통과, 없으면 차단.
    const evaluateGate = async () => {
      if (!readNewUserMarker(user?.id)) return;
      setStatus("checking");
      try {
        const page = await base44.entities.UserConsent.filter(
          {
            terms_version: TERMS_VERSION,
            privacy_version: PRIVACY_VERSION,
            terms_agreed: true,
            privacy_agreed: true,
          },
          { limit: 1 }
        );
        if (cancelled) return;
        if (page?.items?.length > 0) {
          clearNewUserMarker();
          setStatus("idle");
        } else {
          setStatus("required");
        }
      } catch {
        // 동의 기록 확인 실패 시 안전하게 게이트 유지(본 화면 진입 차단).
        if (!cancelled) setStatus("required");
      }
    };

    // /register Google 가입 경로: 사전 동의 임시 저장을 복귀 즉시 기록.
    const raw = sessionStorage.getItem(PENDING_CONSENT_KEY);
    if (raw) {
      sessionStorage.removeItem(PENDING_CONSENT_KEY);
      let data = null;
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
      if (data?.terms_agreed && data?.privacy_agreed) {
        // 구글 가입도 '1기기 1계정' 기록을 남긴다(같은 폰에서 추가 가입 차단의 근거).
        recordDeviceSignup({ email: user?.email || "", userId: user?.id || "", channel: "google" }).catch(() => {});
        base44.functions
          .invoke("recordUserConsent", {
            consent_source: data.consent_source || "google_signup",
          })
          .then(() => {
            clearNewUserMarker();
          })
          .catch(() => {})
          .finally(evaluateGate);
        return () => {
          cancelled = true;
        };
      }
    }
    evaluateGate();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user]);

  // 동의 기록 성공 확인 후에만 게이트 해제 — 실패 시 앱 진입 차단 유지.
  const handleGateAgree = async () => {
    setStatus("recording");
    setGateError("");
    try {
      const res = await base44.functions.invoke("recordUserConsent", {
        consent_source: "google_signup",
      });
      const body = res?.data ?? res;
      if (!body?.ok) {
        throw new Error(body?.error || "동의 기록에 실패했습니다. 잠시 후 다시 시도해주세요.");
      }
      clearNewUserMarker();
      setStatus("idle");
    } catch (err) {
      setGateError(err?.message || "동의 기록에 실패했습니다. 잠시 후 다시 시도해주세요.");
      setStatus("required");
    }
  };

  if (status !== "required" && status !== "recording") return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-white p-4 sm:items-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-800">서비스 이용을 위한 필수 동의</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Google 계정으로 처음 가입하셨습니다. 서비스 이용을 위해 필수 항목에 동의해주세요.
        </p>
        {gateError && (
          <div className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {gateError}
          </div>
        )}
        <div className="mt-5 space-y-3 rounded-lg border border-border bg-muted/30 p-4">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <Checkbox
              checked={gateTerms}
              onCheckedChange={(v) => setGateTerms(v === true)}
              className="mt-0.5"
            />
            <span className="text-sm leading-relaxed">
              <span className="font-medium text-muted-foreground">[필수]</span>{" "}
              이용약관 동의{" "}
              <a
                href="/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                전문 보기
              </a>
            </span>
          </label>
          <label className="flex items-start gap-2.5 cursor-pointer">
            <Checkbox
              checked={gatePrivacy}
              onCheckedChange={(v) => setGatePrivacy(v === true)}
              className="mt-0.5"
            />
            <span className="text-sm leading-relaxed">
              <span className="font-medium text-muted-foreground">[필수]</span>{" "}
              개인정보처리방침 동의{" "}
              <a
                href="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-primary hover:underline"
              >
                전문 보기
              </a>
            </span>
          </label>
        </div>
        <Button
          className="mt-4 h-12 w-full font-medium"
          onClick={handleGateAgree}
          disabled={status !== "required" || !gateAllAgreed}
        >
          {status === "recording" ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              기록하는 중...
            </>
          ) : (
            "동의하고 시작하기"
          )}
        </Button>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          필수 항목에 동의하지 않으면 서비스를 이용할 수 없습니다.
        </p>
      </div>
    </div>
  );
}