/**
 * koreanSpeech.js — AI 한국어 선생님 전용 음성 유틸
 *
 * 음성은 두 단계로 동작한다.
 *  1) 성우 음성(우선) — younggo-voice-api(Edge-TTS)에서 MP3 를 받아 재생한다. (voiceTts.js)
 *     아바타 '하늘'(남자 선생님) = ko-KR-InJoonNeural, 영어 문장 = en-US-AvaMultilingualNeural
 *     (여성 성우 ko-KR-SunHiNeural 은 예비 — 필요할 때만 voice 로 넘긴다)
 *     · 120자 단위로 나눠 첫소리를 빨리 내고, 뒤 문장은 재생 중에 미리 받아 둔다(공백 없음).
 *     · 공용 <audio> 1개 재사용 + 사용자 제스처에서 잠금 해제 → 모바일 크롬·사파리 자동재생 통과.
 *  2) 브라우저 내장 음성(자동 폴백) — 네트워크 오류·타임아웃(첫 문장 9초)·재생 실패 시
 *     곧바로 speechSynthesis 로 읽어 아바타가 절대 먹통이 되지 않게 한다.
 *
 * 그 밖에
 *  · 입 모양(립싱크) 신호 — 성우 음성은 실제 재생 위치에, 폴백은 예상 발화 시간에 맞춰 만든다.
 *    음성이 아예 없어도 예상 발화 시간만큼 "가상 발화" 타임라인을 돌려 아바타가 멈추지 않는다.
 *  · 한국어 음성 인식(SpeechRecognition, ko-KR) 지원 여부와 인식기 생성.
 */

import {
  speakVoiceApi, stopVoiceAudio, unlockAudioPlayback, estimateVoiceMs, VOICES,
} from './voiceTts';

/** 아바타 '하늘' — 한국어 남자 성우(인준). 사진 아바타도 남자 선생님이라 목소리를 맞춘다 */
export const TUTOR_VOICE_KO = VOICES.koMale;
/** 남자 선생님 캐릭터용 — TUTOR_VOICE_KO 와 같은 값(옛 이름, 호환용) */
export const TUTOR_VOICE_KO_MALE = VOICES.koMale;
/** 여성 성우(선희) — 아바타가 여자이던 시절의 목소리. 필요할 때만 명시해서 쓴다 */
export const TUTOR_VOICE_KO_FEMALE = VOICES.ko;

export function ttsSupported() {
  return typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';
}

/**
 * '음성으로 읽어 주기' 지원 여부 — 브라우저 내장 음성(speechSynthesis)이 없어도
 * 성우 음성(younggo-voice-api MP3)은 <audio> 로 재생되므로 지원으로 본다.
 * (내장 음성이 없다고 화면에 '음성 읽기 미지원'을 띄우면서 성우 음성으로 읽어 주던 모순 수정)
 */
export function speechOutputSupported() {
  if (ttsSupported()) return true;
  if (typeof window === 'undefined') return false;
  try {
    return typeof window.Audio === 'function'
      || typeof window.webkitAudioContext === 'function'
      || typeof window.AudioContext === 'function';
  } catch (e) {
    return false;
  }
}

export function recognitionSupported() {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * 모바일 브라우저에서 첫 사용자 제스처 안에서 호출해 두면 이후 자동 재생이 막히지 않는다.
 * (AudioContext·공용 Audio 엘리먼트 잠금 해제 + 브라우저 내장 음성 워밍업)
 */
export function primeSpeech() {
  unlockAudioPlayback();
  if (!ttsSupported()) return;
  try {
    window.speechSynthesis.getVoices();
    // 무음(빈 문자열) 발화를 한 번 넣어 오디오를 깨운다. iOS·Android 자동재생 차단 회피용.
    const warm = new window.SpeechSynthesisUtterance(' ');
    warm.volume = 0;
    warm.rate = 1;
    window.speechSynthesis.speak(warm);
  } catch (e) {
    /* noop */
  }
}

function pickBrowserVoice(lang, { male = false } = {}) {
  if (!ttsSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const base = String(lang || 'ko-KR').slice(0, 2);
  if (base === 'ko') {
    // 남자 선생님 — 기기에 남자 한국어 음성(윈도우·엣지의 InJoon 등)이 있으면 그것을 먼저 쓴다
    if (male) {
      const maleVoice = voices.find(
        (v) => /^ko/i.test(v.lang) && /InJoon|GookMin|BongJin|MinSeok|JinHo|Male|\uB0A8/i.test(v.name),
      );
      if (maleVoice) return maleVoice;
    }
    return (
      voices.find((v) => /^ko[-_]KR/i.test(v.lang) && /Google|Yuna|SunHi|Heami|Microsoft|Sora/i.test(v.name)) ||
      voices.find((v) => /^ko/i.test(v.lang)) ||
      null
    );
  }
  return (
    voices.find((v) => /^en[-_]US/i.test(v.lang) && /Google|Samantha|Microsoft|Zira|Aria|Jenny/i.test(v.name)) ||
    voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    null
  );
}

/** 글자 수로 발화 시간을 어림한다 (ms) — 한국어는 단어보다 글자 수가 안정적이다 */
export function estimateSpeechMs(text) {
  const chars = String(text || '').replace(/\s+/g, '').length;
  return Math.max(1200, Math.min(16000, chars * 165 + 500));
}

/**
 * 브라우저 내장 음성(speechSynthesis)으로 읽는다. — 폴백 전용
 * onStart 는 부르지 않는다(상위 speakTutor 가 이미 불렀다).
 */
function speakBrowser({ text, lang = 'ko-KR', onEnergy, onEnd, rate = 0.95, male = false }) {
  const value = String(text || '').trim();
  const durationMs = estimateSpeechMs(value);
  let finished = false;
  let raf = 0;
  let utterance = null;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    onEnergy?.(0);
    onEnd?.();
  };

  if (!value) {
    onEnd?.();
    return { cancel: () => {}, durationMs: 0 };
  }

  // 가상 발화 타임라인 — 실제 음성 유무와 무관하게 입이 움직인다.
  const startedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const tick = () => {
    if (finished) return;
    const t = ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt) / 1000;
    const pulse = Math.abs(Math.sin(t * 8.6)) * 0.62 + Math.abs(Math.sin(t * 19.3)) * 0.28;
    // 브라우저 내장 음성은 소리를 직접 읽을 수 없다 → 사람 말소리 같은 대체 파형으로 입을 움직인다.
    onEnergy?.(Math.max(0.06, 0.16 + pulse * 0.9));
    if (t * 1000 >= durationMs) {
      finish();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  if (ttsSupported()) {
    try {
      window.speechSynthesis.cancel();
      utterance = new window.SpeechSynthesisUtterance(value);
      utterance.lang = lang;
      utterance.rate = rate;
      // 남자 선생님 — 기기에 남자 음성이 없을 때도 목소리가 낮게 들리도록 음높이를 내린다
      utterance.pitch = male ? 0.88 : 1.0;
      const voice = pickBrowserVoice(lang, { male });
      if (voice) utterance.voice = voice;
      utterance.onend = () => {
        // 음성 장치가 없는 환경(헤드리스·무음)에서는 onend 가 즉시 불린다.
        // 그때 멈추면 입이 거의 움직이지 않으므로, 예상 발화 시간의 절반 전에 끝나면 무시한다.
        const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt;
        if (elapsed >= durationMs * 0.5) finish();
      };
      utterance.onerror = () => {
        /* 음성 재생 실패 → 가상 타임라인으로 입 모양은 계속 동작 */
      };
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      /* 음성 실패 → 가상 타임라인만 사용 */
    }
  }

  return {
    durationMs,
    cancel: () => {
      if (finished) return;
      finished = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      try {
        if (utterance && ttsSupported()) window.speechSynthesis.cancel();
      } catch (e) {
        /* noop */
      }
      onEnergy?.(0);
    },
  };
}

/**
 * 문장을 소리 내어 읽는다. 성우 음성 우선, 실패하면 브라우저 음성으로 자동 폴백.
 * @param {object} opts
 * @param {string} opts.text 읽을 문장
 * @param {string} [opts.lang='ko-KR']
 * @param {string} [opts.voice] 성우 이름 강제 지정(남자 캐릭터 등)
 * @param {(energy:number)=>void} [opts.onEnergy] 입 모양 세기 (0~1)
 * @param {()=>void} [opts.onStart]
 * @param {()=>void} [opts.onEnd]
 * @param {(engine:'api'|'browser')=>void} [opts.onEngine] 지금 쓰는 음성 엔진
 * @param {(chunk:string)=>void} [opts.onChunk] 지금 읽는 문장 — 화상통화 자막용
 * @returns {{cancel:()=>void, durationMs:number, engine:string}}
 */
export function speakTutor({
  text, lang = 'ko-KR', voice, onEnergy, onStart, onEnd, onEngine, onChunk, rate = 0.95,
}) {
  const value = String(text || '').trim();
  if (!value) {
    onEnd?.();
    return { cancel: () => {}, durationMs: 0, engine: 'none' };
  }

  onStart?.();

  let cancelled = false;
  let engine = 'api';
  let active = null;

  const male = voice === VOICES.koMale;

  const useBrowser = (remaining) => {
    if (cancelled) return;
    engine = 'browser';
    onEngine?.('browser');
    onChunk?.(String(remaining || value));
    active = speakBrowser({
      text: remaining || value,
      lang,
      rate,
      male,
      onEnergy,
      onEnd: () => {
        if (!cancelled) onEnd?.();
      },
    });
  };

  const apiHandle = speakVoiceApi({
    text: value,
    lang,
    voice,
    rate: lang.startsWith('ko') ? '-4%' : '-6%',
    onEnergy,
    onChunk,
    onEnd: () => {
      if (!cancelled) onEnd?.();
    },
    onError: (err, info) => {
      if (cancelled) return;
      // 어떤 이유로든 성우 음성이 실패하면 즉시 브라우저 내장 음성으로 이어 읽는다.
      if (typeof console !== 'undefined') {
        console.warn('[koreanSpeech] 성우 음성 실패 → 브라우저 음성으로 폴백:', err?.message || err);
      }
      useBrowser(info?.remaining);
    },
  });
  active = apiHandle;
  onEngine?.('api');

  return {
    durationMs: apiHandle.durationMs || estimateVoiceMs(value),
    get engine() { return engine; },
    cancel: () => {
      cancelled = true;
      try { apiHandle.cancel(); } catch (e) { /* noop */ }
      try { active?.cancel?.(); } catch (e) { /* noop */ }
    },
  };
}

/** 한국어 발음 연습용 — 조금 느리게 읽는다 */
export function speakKoreanSlow(opts) {
  return speakTutor({ ...opts, lang: 'ko-KR', rate: 0.9 });
}

export function stopTutorSpeech() {
  stopVoiceAudio();
  if (ttsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch (e) {
      /* noop */
    }
  }
}

/**
 * 한국어 음성 인식기를 만든다. 미지원 브라우저에서는 null.
 * @param {object} opts
 * @param {(text:string, isFinal:boolean)=>void} opts.onResult
 * @param {()=>void} [opts.onEnd]
 * @param {(message:string, code:string)=>void} [opts.onError]
 * @param {boolean} [opts.continuous=false] 통화 모드에서 true 로 두면 문장이 끝나도 계속 듣는다
 */
export function createRecognizer({ onResult, onEnd, onError, continuous = false, isBlocked = null }) {
  if (!recognitionSupported()) return null;
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new Ctor();
  rec.lang = 'ko-KR';
  rec.interimResults = true;
  rec.continuous = continuous;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    // AI(하늘)가 말하는 중이면 스피커 잔향이 '학생 발화'로 들어온다 — 결과를 통째로 버린다
    if (typeof isBlocked === 'function' && isBlocked()) return;
    let text = '';
    let isFinal = false;
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      text += event.results[i][0].transcript;
      if (event.results[i].isFinal) isFinal = true;
    }
    onResult?.(text.trim(), isFinal);
  };
  rec.onerror = (event) => {
    const code = event?.error || 'unknown';
    const message = code === 'not-allowed' || code === 'service-not-allowed'
      ? '마이크 권한이 꺼져 있어요. 브라우저 주소창의 마이크 권한을 허용해 주세요.'
      : code === 'no-speech'
        ? '소리가 잘 안 들렸어요. 한 번 더 말해 주세요.'
        : code === 'audio-capture'
          ? '마이크를 찾지 못했어요. 마이크가 연결돼 있는지 확인해 주세요.'
          : code === 'network'
            ? '음성 인식 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
            : '음성 인식이 잠시 멈췄어요. 텍스트로 입력해도 됩니다.';
    onError?.(message, code);
  };
  rec.onend = () => onEnd?.();

  return rec;
}
