import { useCallback, useEffect, useRef, useState } from "react";

// F-1 듣고 따라 말하기 전용 TTS 훅.
// 게임용 useSpeechPlayer / useSpeechSynthesis와 완전히 독립(게임 TTS DEV FREEZE 준수).
// window.speechSynthesis + SpeechSynthesisUtterance만 사용 — 유료 음성 API 없음.
// 재생 상태: idle | playing | paused. 재생 시작 전 기존 utterance를 무조건 cancel한다.

const PREFERRED_LANG = "ko-KR"; // 기본값(한국어 원문 교재) — 기존 동작 유지

function pickKoreanVoice(voices) {
  if (!Array.isArray(voices)) return null;
  const exact = voices.find((v) => (v.lang || "").toLowerCase() === "ko-kr");
  const anyKo = voices.find((v) => (v.lang || "").toLowerCase().startsWith("ko"));
  return exact || anyKo || null;
}

// 교재 언어 코드("ko"|"en") → 발음 언어. 미지정/알 수 없는 값은 기존과 동일하게 한국어.
function normalizeLang(lang) {
  return String(lang || "").toLowerCase().startsWith("en") ? "en-US" : PREFERRED_LANG;
}

function pickVoiceFor(voices, lang) {
  if (!Array.isArray(voices)) return null;
  const target = String(lang || "").toLowerCase();
  const base = target.split("-")[0];
  const exact = voices.find((v) => (v.lang || "").toLowerCase() === target);
  if (exact) return exact;
  return voices.find((v) => (v.lang || "").toLowerCase().startsWith(base)) || null;
}

export default function useListenRepeatTts() {
  const [hasTtsSupport] = useState(
    () => typeof window !== "undefined" && !!window.speechSynthesis
  );
  const [voices, setVoices] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | playing | paused
  const [currentIndex, setCurrentIndex] = useState(-1);

  const tokenRef = useRef(0); // 세션 식별자 — 이전 재생의 콜백 무시용
  const timersRef = useRef([]);
  const phaseRef = useRef(null); // { kind:'gap', remainingMs, startedAt, continue }
  const currentUtterRef = useRef(null);
  const watchdogRef = useRef(null);
  const voicesRef = useRef([]);
  const statusRef = useRef("idle");

  const setStatusSafe = useCallback((s) => {
    statusRef.current = s;
    setStatus(s);
  }, []);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  }, []);

  const later = useCallback((fn, ms) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current) {
      clearInterval(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  // 브라우저마다 voice 목록 로딩 시점이 다르므로 이벤트로도 다시 읽는다.
  useEffect(() => {
    if (!hasTtsSupport) return undefined;
    const synth = window.speechSynthesis;
    const load = () => {
      const list = synth.getVoices() || [];
      voicesRef.current = list;
      setVoices(list);
    };
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => {
      synth.removeEventListener?.("voiceschanged", load);
      // unmount: 음성·타이머·워치독 모두 정리
      tokenRef.current += 1;
      synth.cancel();
      clearTimers();
      clearWatchdog();
    };
  }, [hasTtsSupport, clearTimers, clearWatchdog]);

  const stop = useCallback(() => {
    if (!hasTtsSupport) return;
    tokenRef.current += 1;
    clearTimers();
    phaseRef.current = null;
    if (currentUtterRef.current) {
      currentUtterRef.current.__cancelled = true;
      currentUtterRef.current = null;
    }
    window.speechSynthesis.cancel();
    clearWatchdog();
    setStatusSafe("idle");
    setCurrentIndex(-1);
  }, [hasTtsSupport, clearTimers, clearWatchdog, setStatusSafe]);

  const startWatchdog = useCallback(() => {
    if (watchdogRef.current) return;
    watchdogRef.current = setInterval(() => {
      const synth = window.speechSynthesis;
      // Chrome: 긴 문장 재생이 조용히 멈추는 버그 완화
      if (synth && synth.speaking && !synth.paused) synth.resume();
    }, 10000);
  }, []);

  // 문장 1개를 읽는다. onDone은 정상 종료 시 호출.
  // lang: 발음 언어(선택). 미지정이면 기존과 동일하게 한국어(ko-KR).
  const speakOnce = useCallback(
    (myToken, text, rate, onDone, lang) => {
      const synth = window.speechSynthesis;
      if (currentUtterRef.current) {
        currentUtterRef.current.__cancelled = true;
        currentUtterRef.current = null;
      }
      synth.cancel(); // 재생 시작 전 기존 utterance 무조건 cancel — 중복 음성 방지
      const utterance = new SpeechSynthesisUtterance(text);
      const targetLang = normalizeLang(lang);
      utterance.lang = targetLang;
      const voice = pickVoiceFor(voicesRef.current, targetLang);
      if (voice) utterance.voice = voice;
      if (typeof rate === "number" && rate > 0) utterance.rate = rate;
      currentUtterRef.current = utterance;

      let settled = false;
      const finishSession = () => {
        if (tokenRef.current !== myToken) return;
        tokenRef.current += 1;
        phaseRef.current = null;
        clearWatchdog();
        setStatusSafe("idle");
        setCurrentIndex(-1);
      };
      utterance.onend = () => {
        if (settled || utterance.__cancelled) return;
        settled = true;
        if (currentUtterRef.current === utterance) currentUtterRef.current = null;
        if (tokenRef.current !== myToken) return;
        if (onDone) onDone();
        else finishSession();
      };
      utterance.onerror = () => {
        if (settled || utterance.__cancelled) return;
        settled = true;
        if (currentUtterRef.current === utterance) currentUtterRef.current = null;
        // 오류 시 재생을 안전하게 종료 (무음 정지/무한 루프 방지)
        finishSession();
      };
      synth.speak(utterance);
    },
    [clearWatchdog, setStatusSafe]
  );

  // 전체 재생: 각 문장을 repeat회 반복한 뒤 다음 문장으로 이동.
  // infinite은 정지할 때까지 전체 목록을 계속 순환한다.
  const playAll = useCallback(
    (sentences, options = {}) => {
      stop();
      if (
        !hasTtsSupport ||
        !Array.isArray(sentences) ||
        sentences.length === 0 ||
        !sentences.some((s) => s && String(s).trim())
      ) {
        return;
      }
      const myToken = tokenRef.current + 1;
      tokenRef.current = myToken;
      const list = sentences.map((s) => String(s).trim());
      const repeat = options.repeat === "infinite" ? Infinity : Number(options.repeat || 1);
      const gapMs = Math.max(0, Number(options.gapSeconds ?? 3) * 1000);
      const rate = Number(options.rate ?? 1);
      startWatchdog();

      const finishPlay = () => {
        if (tokenRef.current !== myToken) return;
        tokenRef.current += 1;
        phaseRef.current = null;
        clearWatchdog();
        setStatusSafe("idle");
        setCurrentIndex(-1);
      };

      const scheduleGap = (nextIndex, nextRep) => {
        if (tokenRef.current !== myToken) return;
        const phase = {
          kind: "gap",
          remainingMs: gapMs,
          startedAt: Date.now(),
          continue: () => speakSentence(nextIndex, nextRep),
        };
        phaseRef.current = phase;
        later(() => {
          if (tokenRef.current !== myToken || phaseRef.current !== phase) return;
          phaseRef.current = null;
          speakSentence(nextIndex, nextRep);
        }, gapMs);
      };

      const speakSentence = (index, repIndex) => {
        if (tokenRef.current !== myToken) return;
        if (index < 0 || index >= list.length) {
          finishPlay();
          return;
        }
        setCurrentIndex(index);
        setStatusSafe("playing");
        speakOnce(myToken, list[index], rate, () => {
          if (tokenRef.current !== myToken) return;
          // 학습이력 hook 연결용 선택적 콜백(문장 1개 끝까지 재생). 기존 동작 무변경.
          if (typeof options.onSentenceDone === "function") options.onSentenceDone(index);
          const nextRep = repIndex + 1;
          if (repeat === Infinity) {
            const nextIndex = index + 1 < list.length ? index + 1 : 0;
            scheduleGap(nextIndex, 0);
          } else if (nextRep < repeat) {
            scheduleGap(index, nextRep);
          } else if (index + 1 < list.length) {
            scheduleGap(index + 1, 0);
          } else {
            finishPlay();
          }
        }, options.lang);
      };

      speakSentence(0, 0);
    },
    [hasTtsSupport, speakOnce, startWatchdog, stop, setStatusSafe, clearWatchdog]
  );

  // 문장 하나만 듣기. 전체 재생 중이면 안전하게 정지한 뒤 재생한다.
  const speakOne = useCallback(
    (text, rate = 1, options = {}) => {
      if (!hasTtsSupport) return;
      stop();
      const clean = String(text || "").trim();
      if (!clean) return;
      tokenRef.current += 1;
      const myToken = tokenRef.current;
      startWatchdog();
      setStatusSafe("playing");
      speakOnce(myToken, clean, rate, () => {
        if (tokenRef.current !== myToken) return;
        // 학습이력 hook 연결용 선택적 콜백(문장 1개 끝까지 재생). 기존 동작 무변경.
        if (typeof options.onSentenceDone === "function") options.onSentenceDone();
        tokenRef.current += 1;
        phaseRef.current = null;
        clearWatchdog();
        setStatusSafe("idle");
        setCurrentIndex(-1);
      }, options.lang);
    },
    [hasTtsSupport, stop, speakOnce, startWatchdog, setStatusSafe, clearWatchdog]
  );

  const pause = useCallback(() => {
    if (!hasTtsSupport || statusRef.current !== "playing") return;
    const synth = window.speechSynthesis;
    const phase = phaseRef.current;
    if (phase && phase.kind === "gap") {
      // 문장 사이 쉬는 시간 대기 중: 남은 시간을 저장하고 타이머만 제거
      phase.remainingMs = Math.max(0, phase.remainingMs - (Date.now() - phase.startedAt));
      clearTimers();
      setStatusSafe("paused");
      return;
    }
    if (synth.speaking && !synth.paused) {
      synth.pause();
      setStatusSafe("paused");
    }
  }, [hasTtsSupport, clearTimers, setStatusSafe]);

  const resume = useCallback(() => {
    if (!hasTtsSupport || statusRef.current !== "paused") return;
    const synth = window.speechSynthesis;
    const phase = phaseRef.current;
    if (phase && phase.kind === "gap") {
      const remaining = phase.remainingMs;
      const cont = phase.continue;
      later(() => {
        if (phaseRef.current !== phase) return;
        phaseRef.current = null;
        cont();
      }, remaining);
      setStatusSafe("playing");
      return;
    }
    if (synth.paused) {
      synth.resume();
      setStatusSafe("playing");
    }
  }, [hasTtsSupport, later, setStatusSafe]);

  const hasKoreanVoice = Array.isArray(voices) && pickKoreanVoice(voices) != null;
  const hasEnglishVoice = Array.isArray(voices) && pickVoiceFor(voices, "en-US") != null;

  return {
    hasTtsSupport,
    hasKoreanVoice,
    hasEnglishVoice,
    status,
    currentIndex,
    playAll,
    speakOne,
    pause,
    resume,
    stop,
  };
}