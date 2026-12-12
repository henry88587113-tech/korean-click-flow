import { useCallback, useEffect, useRef, useState } from "react";

// =============================================================================
// 공용 음성 재생 훅 — 브라우저 speechSynthesis 1차 + 서버 TTS fallback 2차.
// =============================================================================
// 상태: "idle" | "loading" | "speaking" | "error"
// - 1차: window.speechSynthesis. onstart 미발생(onstartTimeout)/onerror/미지원 → 2차 fallback.
// - 2차: base44 backend function generateSpeechAudio(Core.GenerateSpeech) → <Audio> 재생.
// - 같은 text+language url 캐시(모듈 단위 Map) → 반복 재생 시 새 음성 미생성.
// - 빠른 연속 클릭 → 재생 중 음성 cancel 후 새 재생(중복 재생 없음).
// - unmount / 문제 이동 → speechSynthesis + Audio 모두 정리.
// - iOS: 자동 재생 실패해도 게임 진입/진행은 막지 않는다. 사용자 click 시 즉시 재생.
// - supported는 항상 true(fallback 보유). 단말이 진짜로 모두 실패 시 state="error".
//
// OPT-IN 안정화 옵션 (DICTATION_SPEECH_STABILIZATION_V1) — 기본값은 모두 OFF.
// 옵션을 전달하지 않는 기존 호출자(다른 게임 Runner)는 기존 동작과 100% 동일하다.
// 현재 DictationGameRunner만 옵션을 활성화한다.
// - preferLanguageVoice: 언어 voice 선택 안정화. getVoices()에서 정확 locale 일치 →
//   언어 prefix 일치 → 없으면 브라우저 기본 voice 순으로 선택한다.
//   모바일 Chrome/Samsung 등 getVoices()가 처음 비어 있는 경우 voiceschanged +
//   짧은 retry(최대 ~600ms)로 대기하되, 무한 대기하지 않고 voice를 못 찾아도
//   voice 미지정 상태로 재생 자체는 시도한다.
// - speakingWatchdogMs: onstart 발생 후 해당 ms 내 onend/onerror 둘 다 미발생하면
//   stuck으로 판정(catalog 기준 onstart 시점부터 계산). 0이면 비활성.
// - retryBrowserOnceOnStall: stuck 시 브라우저 TTS를 새 utterance로 정확히 1회만
//   재시도. 재시도 utterance가 다시 stuck되면 무한 재시도 없이 cancel 후 종료하고
//   state를 error로 정리한다(영구 speaking 금지).
// - 모든 utterance 이벤트/onstart timer/watchdog은 현재 활성 utterance가 아니면
//   stale 이벤트로 무시한다(cancel된 이전 utterance의 늦은 이벤트가 새 상태를
//   덮어쓰지 않는다).
// =============================================================================

const ONSTART_TIMEOUT_MS = 1500;
const VOICE_WAIT_MAX_MS = 600; // voices 지연 로딩 대기 상한
const VOICE_WAIT_RETRY_MS = 200; // voices 짧은 retry 간격
const urlCache = new Map(); // key: `${language}||${text}` -> url

function normalizeLanguage(language) {
  const value = String(language || "ko-KR").trim();
  if (value === "english") return "en-US";
  if (value === "korean") return "ko-KR";
  return value || "ko-KR";
}

function languageCodeForTts(language) {
  const norm = normalizeLanguage(language);
  return norm.split("-")[0] || "ko";
}

function cacheKey(language, text) {
  return `${normalizeLanguage(language)}||${String(text || "")}`;
}

// voice 목록에서 언어 우선순위 선택: 정확 locale → 언어 prefix → null(브라우저 기본).
function pickVoiceFromList(list, language) {
  const target = normalizeLanguage(language).toLowerCase().replace(/_/g, "-");
  const prefix = target.split("-")[0];
  return (
    list.find((v) => String(v.lang || "").toLowerCase().replace(/_/g, "-") === target) ||
    list.find((v) => String(v.lang || "").toLowerCase().startsWith(prefix)) ||
    null
  );
}

export function useSpeechPlayer({
  preferLanguageVoice = false,
  speakingWatchdogMs = 0,
  retryBrowserOnceOnStall = false,
} = {}) {
  const [state, setState] = useState("idle");
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  const audioRef = useRef(null);
  const utteranceRef = useRef(null);
  const onstartTimerRef = useRef(null);
  const speakingWatchdogTimerRef = useRef(null);
  const fallbackInFlightRef = useRef(false);
  // speak 호출 단위 토큰 — cancel/새 speak 이후의 stale 비동기 결과(voice 대기 등) 무시용.
  const speakTokenRef = useRef(0);
  // 옵션은 ref로만 읽는다(매 render 새 객체를 넘겨도 speak/cancel identity가 흔들리지 않게).
  const optionsRef = useRef({ preferLanguageVoice, speakingWatchdogMs, retryBrowserOnceOnStall });
  optionsRef.current = { preferLanguageVoice, speakingWatchdogMs, retryBrowserOnceOnStall };

  const clearSpeakingWatchdog = useCallback(() => {
    if (speakingWatchdogTimerRef.current) {
      clearTimeout(speakingWatchdogTimerRef.current);
      speakingWatchdogTimerRef.current = null;
    }
  }, []);

  const clearBrowserSpeech = useCallback(() => {
    if (onstartTimerRef.current) {
      clearTimeout(onstartTimerRef.current);
      onstartTimerRef.current = null;
    }
    clearSpeakingWatchdog();
    if (supported) {
      try { window.speechSynthesis.cancel(); } catch { /* noop */ }
    }
    utteranceRef.current = null;
    // 이전 speak의 비동기 voice 대기 결과가 취소 이후 새 재생을 시작하지 못하게 무효화.
    speakTokenRef.current += 1;
  }, [supported, clearSpeakingWatchdog]);

  const clearAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      try { audio.pause(); } catch { /* noop */ }
      try { audio.src = ""; } catch { /* noop */ }
      audioRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    clearBrowserSpeech();
    clearAudio();
    setState("idle");
  }, [clearBrowserSpeech, clearAudio]);

  const playAudioUrl = useCallback((url) => {
    clearAudio();
    const audio = new Audio(url);
    audio.preload = "auto";
    audioRef.current = audio;
    audio.onplay = () => setState("speaking");
    audio.onplaying = () => setState("speaking");
    audio.onended = () => {
      setState("idle");
      audioRef.current = null;
    };
    audio.onerror = () => {
      setState("error");
      audioRef.current = null;
    };
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => setState("error"));
    }
  }, [clearAudio]);

  const fallbackToServerTts = useCallback(async (text, language) => {
    if (fallbackInFlightRef.current) return;
    fallbackInFlightRef.current = true;
    setState("loading");
    try {
      const key = cacheKey(language, text);
      let url = urlCache.get(key);
      if (!url) {
        // 동적 import — base44Client를 useSpeechPlayer 정적 import 그래프에 포함시키지 않는다.
        // (speak/fallback이 실제 호출될 때만 로드 → 테스트·게임 import 부작용 최소화)
        const { base44 } = await import("@/api/base44Client");
        const res = await base44.functions.invoke("generateSpeechAudio", {
          text,
          language_code: languageCodeForTts(language),
        });
        const data = res?.data ?? res;
        if (!data || data.ok === false || !data.url) {
          setState("error");
          return;
        }
        url = data.url;
        urlCache.set(key, url);
      }
      clearBrowserSpeech();
      playAudioUrl(url);
    } catch {
      setState("error");
    } finally {
      fallbackInFlightRef.current = false;
    }
  }, [clearBrowserSpeech, playAudioUrl]);

  // voices 지연 로딩 대기(voiceschanged + 짧은 retry, 최대 ~600ms) 후 voice 반환.
  // voices가 끝내 비어 있으면 null을 반환한다(재생 자체는 포기하지 않음).
  const resolveLanguageVoice = useCallback((language) => {
    return new Promise((resolve) => {
      let synth;
      try { synth = window.speechSynthesis; } catch { resolve(null); return; }
      if (!synth || typeof synth.getVoices !== "function") { resolve(null); return; }

      let done = false;
      let retryId = null;
      let timeoutId = null;
      let listener = null;
      const finish = (voice) => {
        if (done) return;
        done = true;
        if (retryId) clearInterval(retryId);
        if (timeoutId) clearTimeout(timeoutId);
        if (listener) {
          try { synth.removeEventListener?.("voiceschanged", listener); } catch { /* noop */ }
        }
        resolve(voice);
      };
      // undefined = 아직 voices 로딩 안 됨 / null·voice = 로딩됨(매치 없으면 null)
      const pick = () => {
        const list = synth.getVoices() || [];
        if (!list.length) return undefined;
        return pickVoiceFromList(list, language);
      };

      const immediate = pick();
      if (immediate !== undefined) { finish(immediate); return; }

      listener = () => {
        const v = pick();
        if (v !== undefined) finish(v);
      };
      try { synth.addEventListener?.("voiceschanged", listener); } catch { /* noop */ }

      let attempts = 0;
      retryId = setInterval(() => {
        attempts += 1;
        const v = pick();
        if (v !== undefined || attempts >= 3) finish(v === undefined ? null : v);
      }, VOICE_WAIT_RETRY_MS);
      // 무한 대기 금지 — 최대 ~600ms 후 voice 없이 진행.
      timeoutId = setTimeout(() => finish(null), VOICE_WAIT_MAX_MS);
    });
  }, []);

  // 브라우저 utterance 재생(기존 speak 로직을 그대로 유지 + 옵션 안정화만 추가).
  // isStallRetry=true면 watchdog stuck 시 재시도하지 않는다(무한 재시도 금지).
  const startBrowserUtterance = useCallback((text, language, voice, isStallRetry = false) => {
    const synth = window.speechSynthesis;
    try {
      if (synth.paused) { try { synth.resume(); } catch { /* noop */ } }
      const lang = normalizeLanguage(language);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      if (voice) utterance.voice = voice;
      utterance.rate = 0.9;
      let started = false;
      // stale 가드 — cancel/교체된 이전 utterance의 늦은 이벤트는 무시.
      const isCurrent = () => utteranceRef.current === utterance;

      // speaking stuck watchdog — onstart 시점부터 계산. 옵션 미사용(0)이면 비활성.
      const startWatchdog = () => {
        const watchdogMs = Number(optionsRef.current.speakingWatchdogMs) || 0;
        if (!watchdogMs || watchdogMs <= 0) return;
        clearSpeakingWatchdog();
        speakingWatchdogTimerRef.current = setTimeout(() => {
          if (!isCurrent()) return; // stale — 새 음성 재생 중이면 무시
          clearSpeakingWatchdog();
          // stuck: onend/onerror 둘 다 미발생 → 현재 음성 정리
          try { synth.cancel(); } catch { /* noop */ }
          utteranceRef.current = null;
          if (optionsRef.current.retryBrowserOnceOnStall && !isStallRetry) {
            // 브라우저 TTS 1회 재시도 — 기존 utterance 재사용 금지, 새 utterance 생성.
            setState("loading");
            startBrowserUtterance(text, language, voice, true);
          } else {
            // 재시도 불가/소진 → 무한 speaking 금지. error로 정리해 버튼 복구.
            setState("error");
          }
        }, watchdogMs);
      };

      utterance.onstart = () => {
        if (!isCurrent()) return;
        started = true;
        if (onstartTimerRef.current) {
          clearTimeout(onstartTimerRef.current);
          onstartTimerRef.current = null;
        }
        setState("speaking");
        startWatchdog();
      };
      utterance.onend = () => {
        if (!isCurrent()) return;
        clearSpeakingWatchdog();
        setState("idle");
        utteranceRef.current = null;
      };
      utterance.onerror = () => {
        if (!isCurrent()) return;
        clearSpeakingWatchdog();
        if (onstartTimerRef.current) {
          clearTimeout(onstartTimerRef.current);
          onstartTimerRef.current = null;
        }
        utteranceRef.current = null;
        if (!started) {
          fallbackToServerTts(text, language);
        } else {
          setState("idle");
        }
      };
      utteranceRef.current = utterance;
      // onstart 일정 시간 내 미발생 → fallback (stale 가드 추가)
      onstartTimerRef.current = setTimeout(() => {
        if (!isCurrent()) return;
        if (!started) {
          try { synth.cancel(); } catch { /* noop */ }
          utteranceRef.current = null;
          fallbackToServerTts(text, language);
        }
      }, ONSTART_TIMEOUT_MS);
      synth.speak(utterance);
    } catch {
      fallbackToServerTts(text, language);
    }
  }, [clearSpeakingWatchdog, fallbackToServerTts]);

  const speak = useCallback((text, language = "ko-KR") => {
    const value = String(text || "").trim();
    if (!value) return false;

    // 빠른 연속 클릭 / 중복 재생 방지 — 이전 음성·타이머(watchdog 포함) 정리 후 새 재생
    clearBrowserSpeech();
    clearAudio();
    setState("loading");

    if (supported) {
      if (optionsRef.current.preferLanguageVoice) {
        // voices 지연 로딩 대응 — 대기 후 voice가 없어도 재생은 시도한다.
        const token = speakTokenRef.current;
        resolveLanguageVoice(language).then((voice) => {
          if (speakTokenRef.current !== token) return; // 새 재생/cancel로 stale
          startBrowserUtterance(value, language, voice);
        });
        return true;
      }
      startBrowserUtterance(value, language, null);
      return true;
    }

    fallbackToServerTts(value, language);
    return true;
  }, [supported, clearBrowserSpeech, clearAudio, fallbackToServerTts, resolveLanguageVoice, startBrowserUtterance]);

  // unmount 정리 — onstart timer + watchdog + speechSynthesis + Audio 전부.
  useEffect(() => {
    return () => {
      if (onstartTimerRef.current) {
        clearTimeout(onstartTimerRef.current);
        onstartTimerRef.current = null;
      }
      if (speakingWatchdogTimerRef.current) {
        clearTimeout(speakingWatchdogTimerRef.current);
        speakingWatchdogTimerRef.current = null;
      }
      // unmount 이후 비동기 voice 대기 결과가 재생을 시작하지 못하게 무효화.
      speakTokenRef.current += 1;
      if (supported) {
        try { window.speechSynthesis.cancel(); } catch { /* noop */ }
      }
      const audio = audioRef.current;
      if (audio) {
        try { audio.pause(); } catch { /* noop */ }
      }
    };
  }, [supported]);

  return { state, supported: true, speaking: state === "speaking", loading: state === "loading", speak, cancel: stop };
}

// 테스트 전용: 모듈 수준 urlCache 초기화. 런타임 동작에는 영향 없음.
export function __resetSpeechCacheForTests() {
  urlCache.clear();
}