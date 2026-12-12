import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { sendVisitorHeartbeat } from "@/services/adminOperationsService";
import {
  sendVisitorSessionEvent,
  sendVisitorSessionEnd,
} from "@/services/visitorSessionService";

const VISITOR_KEY_STORAGE = "malmo_visitor_key_v1";
const SESSION_ID_STORAGE = "malmo_session_id_v1";

function getVisitorKey() {
  let v = localStorage.getItem(VISITOR_KEY_STORAGE);
  if (!v) {
    v = `v_${crypto.randomUUID().replaceAll("-", "")}`;
    localStorage.setItem(VISITOR_KEY_STORAGE, v);
  }
  return v;
}

function getSessionId() {
  let v = sessionStorage.getItem(SESSION_ID_STORAGE);
  if (!v) {
    v = `s_${crypto.randomUUID().replaceAll("-", "")}`;
    sessionStorage.setItem(SESSION_ID_STORAGE, v);
  }
  return v;
}

function deviceType() {
  const w = window.innerWidth;
  return w < 640 ? "mobile" : w < 1024 ? "tablet" : "desktop";
}

function detectBrowser(ua) {
  if (ua.includes("Edg/")) return "Edge";
  if (ua.includes("Chrome/")) return "Chrome";
  if (ua.includes("Firefox/")) return "Firefox";
  if (ua.includes("Safari/")) return "Safari";
  if (ua.includes("OPR/") || ua.includes("Opera")) return "Opera";
  return "Other";
}

function detectOS(ua) {
  if (ua.includes("Windows")) return "Windows";
  if (ua.includes("Mac OS")) return "macOS";
  if (ua.includes("Android")) return "Android";
  if (ua.includes("iPhone") || ua.includes("iPad")) return "iOS";
  if (ua.includes("Linux")) return "Linux";
  return "Other";
}

function extractReferrerDomain(url) {
  if (!url) return "";
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

function getInitialContext() {
  const ua = navigator.userAgent;
  const referrer = document.referrer || "";
  const referrerDomain = extractReferrerDomain(referrer);
  const params = new URLSearchParams(window.location.search);
  return {
    device_type: deviceType(),
    browser_name: detectBrowser(ua),
    operating_system: detectOS(ua),
    country_code: "",
    referrer: referrerDomain,
    referrer_domain: referrerDomain,
    utm_source: params.get("utm_source") || "",
    utm_medium: params.get("utm_medium") || "",
    utm_campaign: params.get("utm_campaign") || "",
  };
}

export function useVisitorPresenceTracker() {
  const location = useLocation();
  const busy = useRef(false);
  const startedRef = useRef(false);
  const prevPathRef = useRef("");

  useEffect(() => {
    let stopped = false;
    const visitorKey = getVisitorKey();
    const sessionId = getSessionId();
    const initialCtx = getInitialContext();
    const currentPath = `${location.pathname}${location.search}`;

    const pingPresence = async () => {
      if (stopped || document.visibilityState !== "visible" || busy.current) return;
      busy.current = true;
      try {
        await sendVisitorHeartbeat({
          visitor_key: visitorKey,
          session_id: sessionId,
          current_path: currentPath,
          device_type: deviceType(),
          user_agent_family: navigator.userAgent.slice(0, 80),
          browser_name: initialCtx.browser_name,
          operating_system: initialCtx.operating_system,
          country_code: initialCtx.country_code,
        });
      } catch {
      } finally {
        busy.current = false;
      }
    };

    const pingSession = async (action) => {
      if (stopped) return;
      try {
        await sendVisitorSessionEvent({
          action,
          session_id: sessionId,
          visitor_key: visitorKey,
          current_path: currentPath,
          ...initialCtx,
        });
      } catch {
      }
    };

    // Start session on first mount
    if (!startedRef.current) {
      startedRef.current = true;
      prevPathRef.current = currentPath;
      pingSession("start");
      pingPresence();
    } else {
      // Path changed — heartbeat with path change
      if (currentPath !== prevPathRef.current) {
        prevPathRef.current = currentPath;
        pingSession("heartbeat");
        pingPresence();
      }
    }

    // Heartbeat interval
    const id = setInterval(() => {
      pingPresence();
      pingSession("heartbeat");
    }, 60000);

    const onVisible = () => {
      if (document.visibilityState === "visible") {
        pingPresence();
        pingSession("heartbeat");
      }
    };

    const onHide = () => {
      if (document.visibilityState === "hidden") {
        sendVisitorSessionEnd({
          action: "end",
          session_id: sessionId,
          visitor_key: visitorKey,
          current_path: currentPath,
        });
      }
    };

    document.addEventListener("visibilitychange", onVisible);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);

    return () => {
      stopped = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [location.pathname, location.search]);
}