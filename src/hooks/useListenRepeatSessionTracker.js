import { useCallback, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { saveListenRepeatSession } from "@/services/listenRepeatLearningService";

/**
 * 듣고 따라 말하기 학습이력 tracker.
 * - 첫 TTS 재생 시작 시점(begin)에만 세션 키를 만든다. 페이지 진입만으로는 기록 없음.
 * - listened_seconds는 status==="playing" 구간만 누적(pause/stop/탭 방치 제외).
 * - 문장이 끝까지 재생될 때마다 recordSentenceFinish → 재생수 +1, 고유 문장은 최초 1회만.
 * - 브라우저에 누적 후 30초 checkpoint + 문장 경계(15초) + pause/stop/pagehide 시 저장.
 * - 인증은 3가지 상태로 구분한다: 확인됨 / 게스트(401) / 일시 오류(미확인).
 *   · 일시 오류는 영구 게스트로 확정하지 않고, 재시도 후 로그인 사용자면 학습이력을 저장한다.
 *   · 미확인 구간의 학습 이벤트는 카운터에 보관되며, 세션이 확정되는 순간 중복 없이 1회 반영된다.
 *   · 게스트 구간의 이벤트는 저장하지 않는다(로그인 회원 기록으로 오귀속 금지).
 * - 계정이 바뀌면(같은 탭에서 A→B) 이전 사용자의 미전송 카운터를 폐기하고 새 세션을 만든다.
 *   이미 서버에 저장된 이전 사용자 기록은 삭제하지 않는다.
 * - 개인 업로드는 통계 카운터만 저장(원문/파일 정보 없음).
 */

const CHECKPOINT_MS = 30 * 1000;
const MIN_SAVE_GAP_MS = 5 * 1000;
// 문장 종료 시점 저장 최소 간격(탭 종료 직전 유실 구간을 줄이되 write 폭주는 막는다)
const SENTENCE_SAVE_GAP_MS = 15 * 1000;
// 이벤트 유실(탭 동결 등)로 한 재생 구간이 비정상적으로 길어지는 것을 막는 상한
const MAX_PLAYING_WINDOW_SECONDS = 120;
// 인증 확인 일시 실패 후 재시도 간격
const AUTH_RETRY_MS = 3 * 1000;
// 게스트로 판정된 뒤 재확인 최소 간격(같은 탭에서 로그인하면 학습이력이 다시 저장된다)
const AUTH_RECHECK_MS = 30 * 1000;
// 세션이 유지되는 동안 계정 전환을 감지하기 위한 소유자 재확인 간격
const AUTH_REFRESH_MS = 60 * 1000;

const AUTHED = "authed";
const GUEST = "guest";
const UNKNOWN = "unknown";

export function sourceConfigSignature(cfg) {
  if (!cfg) return "none";
  return [
    cfg.sourceType || "",
    cfg.flowKey || "",
    cfg.bookId || "",
    (cfg.pageNumbers || []).join(","),
    (cfg.setNumbers || []).join(","),
    cfg.sourceCount || 0,
  ].join("|");
}

function makeClientSessionId() {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID().replace(/-/g, "").slice(0, 32);
    }
  } catch {}
  return `lr${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
}

function statusOf(error) {
  return error?.response?.status ?? error?.status ?? 0;
}

export default function useListenRepeatSessionTracker() {
  const cfgRef = useRef(null);
  const sessionIdRef = useRef(null);
  const ownerIdRef = useRef("");
  // 세대 번호: 계정 전환·출처 변경 시 증가 → 진행 중이던 이전 요청의 응답을 무효화한다.
  const genRef = useRef(0);

  const authStateRef = useRef(UNKNOWN);
  const authCheckedAtRef = useRef(0);
  const authPendingRef = useRef(null);
  const authRetryRef = useRef(null);

  const playStartRef = useRef(null);
  const listenedRef = useRef(0);
  const playCountRef = useRef(0);
  const completedRef = useRef(0);
  const uniqueIndexSetRef = useRef(new Set());
  const refsRef = useRef(new Set());
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const lastSaveRef = useRef(0);
  // 마지막으로 성공 전송한 페이로드 서명 — 동일 값 재전송(중복 저장)을 막는다.
  const lastSentSignatureRef = useRef("");

  const hasProgress = useCallback(
    () => listenedRef.current > 0 || playCountRef.current > 0 || refsRef.current.size > 0,
    []
  );

  // 누적 카운터 초기화(서버에 이미 저장된 기록은 건드리지 않는다).
  const resetCounters = useCallback(() => {
    playStartRef.current = null;
    listenedRef.current = 0;
    playCountRef.current = 0;
    completedRef.current = 0;
    uniqueIndexSetRef.current = new Set();
    refsRef.current = new Set();
    dirtyRef.current = false;
    lastSentSignatureRef.current = "";
    lastSaveRef.current = Date.now();
  }, []);

  // 현재 사용자 확인: 로그인 사용자 id 또는 게스트/일시 오류를 구분한다.
  const resolveIdentity = useCallback(async () => {
    if (authPendingRef.current) return authPendingRef.current;
    const run = (async () => {
      let next;
      try {
        const auth = base44.auth || {};
        if (typeof auth.me === "function") {
          const user = await auth.me();
          next = user && user.id
            ? { state: AUTHED, ownerId: String(user.id) }
            : { state: GUEST, ownerId: "" };
        } else {
          const ok = typeof auth.isAuthenticated === "function" ? await auth.isAuthenticated() : false;
          next = ok ? { state: AUTHED, ownerId: "" } : { state: GUEST, ownerId: "" };
        }
      } catch (error) {
        const status = statusOf(error);
        // 401/403만 실제 비로그인으로 확정한다. 네트워크·5xx는 "미확인"으로 두고 재시도한다.
        next =
          status === 401 || status === 403
            ? { state: GUEST, ownerId: "" }
            : { state: UNKNOWN, ownerId: ownerIdRef.current };
      }
      authCheckedAtRef.current = Date.now();
      authStateRef.current = next.state;

      if (next.state === AUTHED && next.ownerId) {
        if (ownerIdRef.current && ownerIdRef.current !== next.ownerId) {
          // 계정 전환: 이전 사용자의 미전송 카운터는 새 사용자에게 귀속시키지 않고 폐기한다.
          genRef.current += 1;
          sessionIdRef.current = null;
          resetCounters();
        }
        ownerIdRef.current = next.ownerId;
      } else if (next.state === GUEST) {
        ownerIdRef.current = "";
      }
      return next.state;
    })();
    authPendingRef.current = run;
    const clear = () => {
      if (authPendingRef.current === run) authPendingRef.current = null;
    };
    run.then(clear, clear);
    return run;
  }, [resetCounters]);

  const closePlayingWindow = useCallback(() => {
    if (playStartRef.current == null) return;
    // 백그라운드 동결로 구간이 길어진 경우 상한까지만 인정한다(과대 집계 방지).
    const delta = Math.min(
      Math.max(0, Math.round((Date.now() - playStartRef.current) / 1000)),
      MAX_PLAYING_WINDOW_SECONDS
    );
    playStartRef.current = null;
    // 게스트로 확정된 구간은 기록하지 않는다.
    if (delta > 0 && authStateRef.current !== GUEST) {
      listenedRef.current += delta;
      dirtyRef.current = true;
    }
  }, []);

  const flush = useCallback(
    async ({ final = false } = {}) => {
      const cfg = cfgRef.current;
      // 인증이 확인된 세션만 전송한다(미확인·게스트 이벤트를 다른 사용자에게 귀속시키지 않음).
      if (!cfg || !sessionIdRef.current || authStateRef.current !== AUTHED) return;
      closePlayingWindow();
      if (!dirtyRef.current && !final) return;
      const now = Date.now();
      // 세션 직후 버퍼 반영(final)은 간격을 무시한다.
      if (!final && lastSaveRef.current > 0 && now - lastSaveRef.current < MIN_SAVE_GAP_MS) return;
      if (savingRef.current) {
        pendingSaveRef.current = true;
        return;
      }
      // 직전 성공 전송과 동일한 값이면 다시 쓰지 않는다(동일 세션 중복 저장 방지).
      const signature = [
        listenedRef.current,
        playCountRef.current,
        completedRef.current,
        uniqueIndexSetRef.current.size,
        refsRef.current.size,
      ].join("|");
      if (!final && signature === lastSentSignatureRef.current) {
        dirtyRef.current = false;
        return;
      }
      const gen = genRef.current;
      const clientSessionId = sessionIdRef.current;
      const payload = {
        client_session_id: clientSessionId,
        source_type: cfg.sourceType,
        book_id: cfg.bookId || "",
        book_title: cfg.bookTitle || "",
        page_numbers: cfg.pageNumbers || [],
        set_numbers: cfg.setNumbers || [],
        source_count: cfg.sourceCount || 0,
        listened_seconds: listenedRef.current,
        sentence_play_count: playCountRef.current,
        completed_play_count: completedRef.current,
        unique_sentence_count: uniqueIndexSetRef.current.size,
        repeat_setting: String(cfg.repeatSetting ?? "1"),
        playback_rate: Number(cfg.playbackRate ?? 1),
        finished_sentence_refs:
          cfg.sourceType === "official_book" ? [...refsRef.current] : [],
      };
      savingRef.current = true;
      dirtyRef.current = false;
      // 전송 시점과 세대가 달라지면(=계정 전환·출처 변경) 응답은 버린다.
      const stillCurrent = () =>
        gen === genRef.current && clientSessionId === sessionIdRef.current;
      try {
        const res = await saveListenRepeatSession(payload);
        if (!stillCurrent()) return;
        lastSaveRef.current = Date.now();
        if (res && res.ok !== false) {
          lastSentSignatureRef.current = signature;
        } else {
          if (res && (res.error === "unauthorized" || res.error === "forbidden")) {
            // 서버가 인증을 거부 → 게스트로 두되, 재확인 주기 후 다시 시도할 수 있다.
            authStateRef.current = GUEST;
            authCheckedAtRef.current = Date.now();
          }
          if (stillCurrent()) dirtyRef.current = true;
        }
      } catch {
        if (stillCurrent()) dirtyRef.current = true; // 다음 checkpoint에서 재시도
      } finally {
        savingRef.current = false;
        if (pendingSaveRef.current) {
          pendingSaveRef.current = false;
          flush({ final });
        }
      }
    },
    [closePlayingWindow]
  );

  // 세션 확정: 인증 확인 → (로그인 사용자면) 세션 키 생성 후 보관 중인 이벤트를 1회 반영.
  const ensureSession = useCallback(async () => {
    if (!cfgRef.current) return;
    const now = Date.now();
    if (sessionIdRef.current) {
      // 세션 유지 중 계정 전환 감지(간헐적 재확인)
      if (now - authCheckedAtRef.current < AUTH_REFRESH_MS) return;
      await resolveIdentity();
      // 계정이 바뀌지 않았으면 기존 세션 유지
      if (sessionIdRef.current) return;
    }
    // 실제 게스트로 확인된 경우에만 재확인 간격을 둔다.
    // 일시 오류(미확인)는 즉시 재시도 대상이다.
    if (
      authStateRef.current === GUEST &&
      now - authCheckedAtRef.current < AUTH_RECHECK_MS
    ) {
      return;
    }
    const state =
      authStateRef.current === AUTHED ? AUTHED : await resolveIdentity();
    if (state !== AUTHED || !cfgRef.current || sessionIdRef.current) return;
    sessionIdRef.current = makeClientSessionId();
    genRef.current += 1;
    lastSentSignatureRef.current = "";
    lastSaveRef.current = 0;
    if (hasProgress()) {
      // 인증 확인 중 보관된 이벤트를 세션 확정 즉시 1회 반영
      dirtyRef.current = true;
      flush({ final: true });
    } else {
      dirtyRef.current = false;
    }
  }, [resolveIdentity, hasProgress, flush]);

  const scheduleAuthRetry = useCallback(() => {
    if (authRetryRef.current) return;
    authRetryRef.current = setTimeout(() => {
      authRetryRef.current = null;
      if (!cfgRef.current || sessionIdRef.current) return;
      ensureSession();
    }, AUTH_RETRY_MS);
  }, [ensureSession]);

  // 출처(공식 교재/개인 업로드) 설정. 출처가 바뀌면 이전 세션을 저장 후 새 흐름으로 전환.
  const setSource = useCallback(
    (cfg) => {
      const nextSig = sourceConfigSignature(cfg);
      const prevSig = sourceConfigSignature(cfgRef.current);
      if (nextSig === prevSig) return;
      if (sessionIdRef.current) flush({ final: true });
      cfgRef.current = cfg;
      genRef.current += 1; // 이전 출처의 진행 중 응답 무효화
      sessionIdRef.current = null;
      resetCounters();
    },
    [flush, resetCounters]
  );

  // 재생 설정(반복/속도) 갱신 — 세션은 유지.
  const setSettings = useCallback((settings) => {
    if (!cfgRef.current) return;
    cfgRef.current = { ...cfgRef.current, ...settings };
  }, []);

  // 첫 재생 시작. 로그인 사용자만 세션을 만들고, 인증 확인 실패는 재시도한다.
  const begin = useCallback(async () => {
    if (!cfgRef.current) return;
    await ensureSession();
    if (!sessionIdRef.current && authStateRef.current === UNKNOWN) scheduleAuthRetry();
  }, [ensureSession, scheduleAuthRetry]);

  // 문장 1개가 끝까지 재생됨.
  const recordSentenceFinish = useCallback(
    (index) => {
      // 게스트 구간은 기록하지 않는다. (미확인 구간은 보관 후 세션 확정 시 반영)
      if (authStateRef.current === GUEST) return;
      playCountRef.current += 1;
      completedRef.current += 1;
      dirtyRef.current = true;
      if (!uniqueIndexSetRef.current.has(index)) {
        uniqueIndexSetRef.current.add(index);
        const ref = cfgRef.current?.refForIndex?.(index);
        if (ref) refsRef.current.add(ref);
      }
      // 문장 경계마다 저장하되 최소 간격을 둔다 → 탭 종료 시 유실 구간을 줄인다.
      if (lastSaveRef.current > 0 && Date.now() - lastSaveRef.current >= SENTENCE_SAVE_GAP_MS) {
        flush();
      }
    },
    [flush]
  );

  // TTS 상태 변화: playing 구간만 시간 누적.
  const onTtsStatus = useCallback(
    (status) => {
      if (status === "playing") {
        if (authStateRef.current !== GUEST && playStartRef.current == null) {
          playStartRef.current = Date.now();
        }
        return;
      }
      closePlayingWindow();
      if (status === "idle" || status === "paused") flush();
    },
    [closePlayingWindow, flush]
  );

  // checkpoint 주기 저장 + 계정 전환 재확인
  useEffect(() => {
    const timer = setInterval(() => {
      if (!cfgRef.current) return;
      if (!sessionIdRef.current) {
        if (dirtyRef.current) ensureSession();
        return;
      }
      const refreshMs =
        authStateRef.current === GUEST ? AUTH_RECHECK_MS : AUTH_REFRESH_MS;
      if (Date.now() - authCheckedAtRef.current >= refreshMs) {
        resolveIdentity().then(() => flush());
        return;
      }
      flush();
    }, CHECKPOINT_MS);
    return () => clearInterval(timer);
  }, [ensureSession, flush, resolveIdentity]);

  // pagehide/탭 숨김: 마지막 누적 상태 저장(요청 폭주 없음 — 마지막 1회)
  useEffect(() => {
    const onPageHide = () => {
      closePlayingWindow();
      flush({ final: true });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        // 숨김 시점에 재생 구간을 즉시 닫아 백그라운드 체류시간을 누적하지 않는다.
        closePlayingWindow();
        flush({ final: true });
      } else if (!sessionIdRef.current && cfgRef.current) {
        // 탭 복귀: 로그인 상태가 복구되었으면 세션을 확정하고 보관된 이벤트를 반영한다.
        ensureSession();
      }
    };
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibilityChange); // 리스너 누수 방지
      if (authRetryRef.current) {
        clearTimeout(authRetryRef.current);
        authRetryRef.current = null;
      }
      flush({ final: true }); // unmount: 학습 종료 저장
    };
  }, [flush, closePlayingWindow, ensureSession]);

  return { setSource, setSettings, begin, recordSentenceFinish, onTtsStatus, flush };
}