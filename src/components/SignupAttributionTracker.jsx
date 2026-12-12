import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import {
  captureFirstVisitAttribution,
  getSyncedUserId,
  markSyncedUserId,
} from "@/lib/signupAttribution";
import {
  syncSignupAttribution,
  trackGameStart,
  trackSignupPageView,
} from "@/services/attributionService";

// 실제 게임 실행 경로 패턴 — 인트로(/games/typing)는 제외, 실행 페이지만 게임 시작으로 계산
const GAME_START_PATH_RE =
  /^\/games\/verb-typing\/?$|^\/games\/start\/|^\/games\/pilot\/|^\/games\/[a-z0-9-]+\/v6-pilot\/|^\/games\/[a-z0-9-]+\/(beginner|intermediate|advanced|intermediate_advanced)\/?$/;

// 세션 중 게임 경로별 game_start 중복 기록 방지 (브라우저 세션당 경로별 1회)
const GSTART_SESSION_KEY = "malmoonclick_gstart_paths_v1";

function isGameStartRecorded(path) {
  try {
    const arr = JSON.parse(sessionStorage.getItem(GSTART_SESSION_KEY) || "[]");
    return Array.isArray(arr) && arr.includes(path);
  } catch {
    return false;
  }
}

function markGameStartRecorded(path) {
  try {
    const arr = JSON.parse(sessionStorage.getItem(GSTART_SESSION_KEY) || "[]");
    if (!Array.isArray(arr) || arr.includes(path)) return;
    sessionStorage.setItem(GSTART_SESSION_KEY, JSON.stringify([...arr, path].slice(-100)));
  } catch {
    // 무시
  }
}

/**
 * 회원가입 전환 Attribution 트래커.
 * - 최초 방문 UTM 캡처(localStorage + sessionStorage)
 * - 게임 시작 / 회원가입 클릭 이벤트 기록
 * - 신규 가입 직후 최초 유입 정보 저장(1회, 신규 계정만)
 */
export default function SignupAttributionTracker() {
  const location = useLocation();
  const { isAuthenticated, user } = useAuth();
  const lastEventPathRef = useRef("");

  // 최초 방문 UTM 캡처 (앱 로드 시 1회)
  useEffect(() => {
    captureFirstVisitAttribution();
  }, []);

  // 경로 이벤트 — 게임 시작 페이지 진입 / 회원가입 페이지 진입
  useEffect(() => {
    const path = location.pathname || "";
    if (!path || lastEventPathRef.current === path) return;
    if (GAME_START_PATH_RE.test(path)) {
      lastEventPathRef.current = path;
      if (!isGameStartRecorded(path)) {
        markGameStartRecorded(path);
        trackGameStart(`${path}${location.search || ""}`.slice(0, 200));
      }
    } else if (path === "/register") {
      lastEventPathRef.current = path;
      trackSignupPageView(path);
    }
  }, [location.pathname, location.search]);

  // 신규 가입 직후 최초 유입 정보 저장 — 사용자별 1회
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    if (getSyncedUserId() === String(user.id)) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await syncSignupAttribution();
        if (!cancelled && res?.ok) markSyncedUserId(String(user.id));
      } catch {
        // 실패 시 다음 로그인 시 재시도
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  return null;
}