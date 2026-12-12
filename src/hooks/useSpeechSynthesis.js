import { useState, useEffect, useRef, useCallback } from "react";

function normalizeLanguage(language) {
  const value = String(language || "ko-KR").trim();
  if (value === "english") return "en-US";
  if (value === "korean") return "ko-KR";
  return value || "ko-KR";
}

/**
 * Browser speechSynthesis helper with Korean TTS browser stabilization.
 *
 * Stabilization fixes (MALMOCLICK_KOREAN_TTS_BROWSER_FIX_V1):
 * - Waits for voiceschanged when getVoices() returns empty (Chrome/Samsung).
 * - Retries voice selection up to 3 times with 200ms delay.
 * - Resumes speechSynthesis if it gets stuck in paused state.
 * - Prefers ko-KR / ko voice by exact match, then prefix match.
 * - Handles utterance.onerror to reset speaking state.
 * - cancel() before speak() to clear any queued utterances.
 * - rate 0.9 for clearer Korean pronunciation.
 */
export function useSpeechSynthesis() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [voices, setVoices] = useState([]);
  const [koVoiceAvailable, setKoVoiceAvailable] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const utteranceRef = useRef(null);
  const voicesReadyRef = useRef(false);

  useEffect(() => {
    if (!supported) return;
    let cancelled = false;

    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      if (cancelled) return;
      if (list.length > 0) {
        voicesReadyRef.current = true;
      }
      setVoices(list);
      setKoVoiceAvailable(list.some((voice) => (voice.lang || "").toLowerCase().startsWith("ko")));
    };

    loadVoices();
    const synth = window.speechSynthesis;
    synth.addEventListener?.("voiceschanged", loadVoices);

    // Poll for voices if not immediately available (some browsers need a tick)
    if (!voicesReadyRef.current) {
      let attempts = 0;
      const pollId = setInterval(() => {
        if (cancelled || voicesReadyRef.current || attempts >= 10) {
          clearInterval(pollId);
          return;
        }
        attempts++;
        loadVoices();
      }, 200);
      return () => {
        cancelled = true;
        clearInterval(pollId);
        synth.removeEventListener?.("voiceschanged", loadVoices);
        synth.cancel();
      };
    }

    return () => {
      cancelled = true;
      synth.removeEventListener?.("voiceschanged", loadVoices);
      synth.cancel();
    };
  }, [supported]);

  const pickVoice = useCallback((language = "ko-KR") => {
    if (!voices.length) return null;
    const target = normalizeLanguage(language).toLowerCase().replace("_", "-");
    const prefix = target.split("-")[0];
    return voices.find((v) => (v.lang || "").toLowerCase().replace("_", "-") === target)
      || voices.find((v) => (v.lang || "").toLowerCase().startsWith(prefix))
      || null;
  }, [voices]);

  const speak = useCallback((text, language = "ko-KR") => {
    const value = String(text || "").trim();
    if (!supported || !value) return false;
    const synth = window.speechSynthesis;

    // Clear any queued/paused utterances
    try { synth.cancel(); } catch {}
    // Resume if stuck in paused state
    if (synth.paused) {
      try { synth.resume(); } catch {}
    }

    const lang = normalizeLanguage(language);

    const doSpeak = (voice) => {
      try { synth.cancel(); } catch {}
      const utterance = new SpeechSynthesisUtterance(value);
      utterance.lang = lang;
      if (voice) utterance.voice = voice;
      utterance.rate = 0.9;
      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      utteranceRef.current = utterance;
      synth.speak(utterance);
    };

    let voice = pickVoice(lang);
    if (voice) {
      doSpeak(voice);
      return true;
    }

    // Retry voice selection if voice list not yet loaded
    let retries = 0;
    const retryId = setInterval(() => {
      retries++;
      const list = window.speechSynthesis.getVoices() || [];
      if (list.length > 0) {
        setVoices(list);
        setKoVoiceAvailable(list.some((v) => (v.lang || "").toLowerCase().startsWith("ko")));
        const target = normalizeLanguage(lang).toLowerCase().replace("_", "-");
        const prefix = target.split("-")[0];
        voice = list.find((v) => (v.lang || "").toLowerCase().replace("_", "-") === target)
          || list.find((v) => (v.lang || "").toLowerCase().startsWith(prefix))
          || null;
      }
      if (voice || retries >= 3) {
        clearInterval(retryId);
        doSpeak(voice);
      }
    }, 200);

    return true;
  }, [supported, pickVoice]);

  const cancel = useCallback(() => {
    if (!supported) return;
    try { window.speechSynthesis.cancel(); } catch {}
    setSpeaking(false);
  }, [supported]);

  return { supported, koVoiceAvailable, speaking, speak, cancel };
}