import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("firebase/auth", () => {
  class GoogleAuthProvider {
    setCustomParameters() { return this; }
  }
  return {
    createUserWithEmailAndPassword: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    signInWithPopup: vi.fn(),
    signInWithRedirect: vi.fn(),
    getRedirectResult: vi.fn(),
    GoogleAuthProvider,
    signOut: vi.fn(),
    onAuthStateChanged: vi.fn(() => () => {}),
    updateProfile: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
    updatePassword: vi.fn(),
  };
});
vi.mock("@/lib/firebase", () => ({ auth: {}, isAdminEmail: () => false }));
vi.mock("@/api/db", () => ({ createEntityApi: () => ({ fetchRows: async () => [] }) }));
vi.mock("@/lib/errorReporter", () => ({ reportUserBlock: vi.fn() }));

import { signInWithPopup, signInWithRedirect, getRedirectResult } from "firebase/auth";
import { reportUserBlock } from "@/lib/errorReporter";
import { authApi } from "@/api/auth";
import {
  detectInAppBrowser,
  isInAppBrowser,
  isGoogleUserCancelCode,
  isGooglePopupFallbackCode,
  classifyGoogleAuthError,
  normalizeReturnPath,
  copyTextToClipboard,
  saveGoogleRedirectPending,
  readGoogleRedirectPending,
  clearGoogleRedirectPending,
  writeGoogleAuthNotice,
  takeGoogleAuthNotice,
} from "@/lib/googleAuth";
import InAppBrowserBanner from "@/components/auth/InAppBrowserBanner";

const ORIGINAL_UA = navigator.userAgent;

beforeEach(() => {
  vi.clearAllMocks();
  authApi.__resetGoogleAuthState();
  sessionStorage.clear();
  Object.defineProperty(navigator, "userAgent", { value: ORIGINAL_UA, configurable: true });
});

afterEach(() => {
  Object.defineProperty(navigator, "userAgent", { value: ORIGINAL_UA, configurable: true });
  vi.restoreAllMocks();
});

describe("googleAuth — 인앱 브라우저 감지", () => {
  it("카카오톡·인스타그램·페이스북·왓츠앱·라인 UA 를 인앱으로 잡는다", () => {
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone) Mobile KAKAOTALK 10.4.5")).toBe("kakaotalk");
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 14) Mobile Safari/537.36 Instagram 320.0")).toBe("instagram");
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone) Mobile [FBAN/FBIOS;FBAV/450.0]")).toBe("facebook");
    expect(detectInAppBrowser("Mozilla/5.0 (Android 14) Mobile WhatsApp/2.24.1")).toBe("whatsapp");
    expect(detectInAppBrowser("Mozilla/5.0 (iPhone) Mobile Safari/537.36 Line/14.0.0")).toBe("line");
    expect(isInAppBrowser("Mozilla/5.0 KAKAOTALK 10.0")).toBe(true);
  });

  it("일반 모바일 Chrome·Safari 는 인앱이 아니다", () => {
    expect(detectInAppBrowser("Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 Chrome/159.0.0.0 Mobile Safari/537.36")).toBe("");
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });
});

describe("googleAuth — 오류 분류 · returnTo 정규화", () => {
  it("사용자 취소 코드와 실제 실패를 구분한다", () => {
    expect(isGoogleUserCancelCode("auth/popup-closed-by-user")).toBe(true);
    expect(isGoogleUserCancelCode("auth/cancelled-popup-request")).toBe(true);
    expect(isGoogleUserCancelCode("auth/invalid-credential")).toBe(false);
    expect(isGooglePopupFallbackCode("auth/popup-blocked")).toBe(true);
    expect(isGooglePopupFallbackCode("auth/operation-not-supported-in-this-environment")).toBe(true);
    expect(classifyGoogleAuthError("auth/popup-closed-by-user")).toBe("cancel");
    expect(classifyGoogleAuthError("auth/popup-blocked")).toBe("redirect");
    expect(classifyGoogleAuthError("disallowed_useragent")).toBe("inapp");
    expect(classifyGoogleAuthError("auth/invalid-credential")).toBe("error");
  });

  it("returnTo 는 같은 출처 안전 경로만 허용한다", () => {
    expect(normalizeReturnPath("/my-learning")).toBe("/my-learning");
    expect(normalizeReturnPath("/login?returnTo=x")).toBe("/login?returnTo=x");
    expect(normalizeReturnPath("//evil.com")).toBe("/");
    expect(normalizeReturnPath("/\\evil.com")).toBe("/");
    expect(normalizeReturnPath("https://evil.com/x")).toBe("/");
    expect(normalizeReturnPath("")).toBe("/");
  });

  it("리디렉트 pending 은 10분 뒤 버리고, 인증 안내는 한 번 꺼내면 사라진다", () => {
    saveGoogleRedirectPending("/my-learning", 1000);
    expect(readGoogleRedirectPending(1000 + 60 * 1000)).toMatchObject({ returnTo: "/my-learning" });
    expect(readGoogleRedirectPending(1000 + 11 * 60 * 1000)).toBeNull();
    clearGoogleRedirectPending();

    writeGoogleAuthNotice({ kind: "cancel", code: "auth/popup-closed-by-user" });
    expect(takeGoogleAuthNotice()).toMatchObject({ kind: "cancel" });
    expect(takeGoogleAuthNotice()).toBeNull();
  });
});

describe("googleAuth — 클립보드 복사", () => {
  it("Clipboard API 가 있으면 writeText 로 복사한다", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await expect(copyTextToClipboard("https://malmoonclick.com/#/login")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://malmoonclick.com/#/login");
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  });

  it("Clipboard API 가 막히면 textarea + execCommand 폴백으로 복사한다", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    const execCommand = vi.fn(() => true);
    document.execCommand = execCommand;
    await expect(copyTextToClipboard("https://malmoonclick.com/#/login")).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  });
});

describe("authApi.loginWithProvider — 팝업 우회·취소·리디렉트 폴백", () => {
  it("중복 클릭: 팝업이 열려 있는 동안 두 번째 요청은 inFlight 로 무시한다", async () => {
    let resolvePopup;
    signInWithPopup.mockImplementation(() => new Promise((res) => { resolvePopup = res; }));
    const first = authApi.loginWithProvider("google", "/my-learning");
    const second = await authApi.loginWithProvider("google", "/my-learning");
    expect(second).toEqual({ ok: false, inFlight: true });
    expect(signInWithPopup).toHaveBeenCalledTimes(1);
    // 취소로 끝내 화면 이동 없이 정리
    resolvePopup(Promise.reject(Object.assign(new Error("closed"), { code: "auth/popup-closed-by-user" })));
    await expect(first).resolves.toMatchObject({ ok: false, canceled: true });
  });

  it("사용자가 팝업을 닫으면 오류 신고 없이 canceled:true 로 조용히 끝난다", async () => {
    signInWithPopup.mockRejectedValue(Object.assign(new Error("Popup closed"), { code: "auth/popup-closed-by-user" }));
    const res = await authApi.loginWithProvider("google", "/");
    expect(res).toMatchObject({ ok: false, canceled: true });
    expect(reportUserBlock).not.toHaveBeenCalled();
  });

  it("팝업이 막히면 signInWithRedirect 로 폴백하며 returnTo 를 기억한다", async () => {
    signInWithPopup.mockRejectedValue(Object.assign(new Error("Popup blocked"), { code: "auth/popup-blocked" }));
    signInWithRedirect.mockResolvedValue(undefined);
    const res = await authApi.loginWithProvider("google", "/my-learning");
    expect(res).toMatchObject({ ok: false, redirecting: true });
    expect(signInWithRedirect).toHaveBeenCalledTimes(1);
    expect(readGoogleRedirectPending()).toMatchObject({ returnTo: "/my-learning" });
    expect(reportUserBlock).not.toHaveBeenCalled();
  });

  it("실제 실패(invalid-credential 등)는 신고하고 그대로 던진다", async () => {
    const err = Object.assign(new Error("Invalid credential"), { code: "auth/invalid-credential" });
    signInWithPopup.mockRejectedValue(err);
    await expect(authApi.loginWithProvider("google", "/")).rejects.toBe(err);
    expect(reportUserBlock).toHaveBeenCalledTimes(1);
  });

  it("카카오톡 인앱 브라우저에서는 팝업을 띄우지 않고 inAppBrowser 로 알린다", async () => {
    Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone) Mobile KAKAOTALK 10.0", configurable: true });
    const res = await authApi.loginWithProvider("google", "/");
    expect(res).toMatchObject({ ok: false, inAppBrowser: true, browser: "kakaotalk" });
    expect(signInWithPopup).not.toHaveBeenCalled();
    expect(signInWithRedirect).not.toHaveBeenCalled();
  });
});

describe("authApi.completeGoogleRedirect — 리디렉트 복귀", () => {
  it("리디렉트 복귀가 사용자 취소면 신고 없이 조용한 취소 안내를 남긴다", async () => {
    saveGoogleRedirectPending("/");
    getRedirectResult.mockRejectedValue(Object.assign(new Error("cancelled"), { code: "auth/redirect-cancelled-by-user" }));
    const res = await authApi.completeGoogleRedirect();
    expect(res).toMatchObject({ ok: false, canceled: true });
    expect(reportUserBlock).not.toHaveBeenCalled();
    expect(takeGoogleAuthNotice()).toMatchObject({ kind: "cancel" });
  });

  it("리디렉트 복귀가 실패하면 신고 + 오류 안내를 남긴다", async () => {
    saveGoogleRedirectPending("/");
    getRedirectResult.mockRejectedValue(Object.assign(new Error("network"), { code: "auth/network-request-failed" }));
    const res = await authApi.completeGoogleRedirect();
    expect(res).toMatchObject({ ok: false, error: true });
    expect(reportUserBlock).toHaveBeenCalledTimes(1);
    expect(takeGoogleAuthNotice()).toMatchObject({ kind: "error" });
  });

  it("리디렉트를 시작한 적이 없으면 아무 일도 하지 않는다", async () => {
    const res = await authApi.completeGoogleRedirect();
    expect(res).toEqual({ ok: false, skipped: true });
    expect(getRedirectResult).not.toHaveBeenCalled();
  });
});

describe("InAppBrowserBanner — 1탭 주소 복사 안내", () => {
  it("인앱 브라우저가 아니면 배너를 그리지 않는다", () => {
    Object.defineProperty(navigator, "userAgent", { value: ORIGINAL_UA, configurable: true });
    const { container } = render(<InAppBrowserBanner />);
    expect(container.querySelector('[data-testid="inapp-open-banner"]')).toBeNull();
  });

  it("카카오톡이면 주소 복사 버튼을 보여 주고, 누르면 복사 완료 안내가 뜬다", async () => {
    Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone) Mobile KAKAOTALK 10.0", configurable: true });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<InAppBrowserBanner />);
    const banner = screen.getByTestId("inapp-open-banner");
    expect(banner.getAttribute("data-browser")).toBe("kakaotalk");
    const btn = screen.getByTestId("inapp-copy-btn");
    expect(btn.textContent).toContain("주소 복사해서 Chrome/Safari로 열기");
    fireEvent.click(btn);
    await waitFor(() => expect(screen.getByTestId("inapp-copy-msg").textContent).toContain("주소를 복사했어요"));
    expect(writeText).toHaveBeenCalledWith(window.location.href);
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  });
});
