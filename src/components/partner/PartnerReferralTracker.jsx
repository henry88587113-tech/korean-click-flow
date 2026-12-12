import React, { useEffect, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { trackPartnerClick, claimPartnerReferral } from "@/services/partnerService";

const REF_KEY = "pending_partner_ref";
const VISITOR_TOKEN_KEY = "partner_visitor_token";

function normalizePartnerCode(value) {
  const code = String(value || "").trim().toUpperCase();
  return /^[A-Z]{2}\d{4}$/.test(code) ? code : "";
}

function getOrCreateVisitorToken() {
  try {
    let t = localStorage.getItem(VISITOR_TOKEN_KEY);
    if (t && t.length >= 8) return t;
    t = (typeof crypto !== "undefined" && crypto.randomUUID)
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
    localStorage.setItem(VISITOR_TOKEN_KEY, t);
    return t;
  } catch {
    return "";
  }
}

function getRefFromUrl() {
  try {
    const u = new URL(window.location.href);
    // 공식 파라미터는 ref 하나뿐이다.
    return normalizePartnerCode(u.searchParams.get("ref"));
  } catch {
    return "";
  }
}

/**
 * ref 파라미터 자동 인식 + 추천 귀속 처리.
 * 기존 회원가입/로그인 흐름은 수정하지 않고 전역 컴포넌트로 동작.
 * 1) ?ref=PARTNERCODE 존재 시 localStorage에 저장(로그인 후 귀속용).
 * 2) 클릭 추적은 ref 코드별로 호출하고 서버가 visitor_key + 24시간 기준 dedup.
 * 3) 로그인 완료 후 저장된 ref로 claimPartnerReferral 호출(평생 귀속, 멱등).
 */
export default function PartnerReferralTracker() {
  const { user, isAuthenticated, authChecked } = useAuth();
  const claimedRef = useRef("");

  useEffect(() => {
    const ref = getRefFromUrl();
    if (!ref) return;

    try {
      const existing = normalizePartnerCode(localStorage.getItem(REF_KEY));
      if (existing !== ref) localStorage.setItem(REF_KEY, ref);
    } catch {}

    // 클라이언트 세션 잠금에 의존하지 않는다. 서버가 24시간 dedup의 단일 권위다.
    trackPartnerClick(ref, isAuthenticated, getOrCreateVisitorToken());
  }, [isAuthenticated]);

  useEffect(() => {
    if (!authChecked || !isAuthenticated || !user) return;
    if (claimedRef.current) return;

    let ref = "";
    try { ref = normalizePartnerCode(localStorage.getItem(REF_KEY)); } catch {}
    if (!ref) return;

    claimedRef.current = ref;
    (async () => {
      const res = await claimPartnerReferral(ref, getOrCreateVisitorToken());
      // created/already_referred(귀속 완료)는 pending ref 제거.
      // pre_signup_click_not_verified(사전 클릭 증거 미검증)은 재시도 허용 — 일시적 클릭 추적 실패/레이스 복구 보장(서버가 매번 검증, 무생성).
      const doneReasons = ["created", "already_referred"];
      if (doneReasons.includes(res?.reason)) {
        try { localStorage.removeItem(REF_KEY); } catch {}
      } else {
        claimedRef.current = "";
      }
    })();
  }, [authChecked, isAuthenticated, user]);

  return null;
}