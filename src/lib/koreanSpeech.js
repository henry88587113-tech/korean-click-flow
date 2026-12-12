/**
 * koreanSpeech.js — AI 한국어 선생님 전용 음성 유틸 (Web Speech API · 비용 0원)
 *
 *  1) 한국어 TTS 재생 + 입 모양(립싱크) 신호
 *     - 브라우저 speechSynthesis 가 있으면 ko-KR 음성으로 읽는다.
 *     - 음성이 없는 환경(헤드리스·음소거)에서도 아바타가 멈추지 않도록
 *       예상 발화 시간만큼 "가상 발화" 타임라인을 함께 돌린다. (자막은 항상 보인다)
 *  2) 영어 뜻 읽기 (원하면 영어 음성으로)
 *  3) 한국어 음성 인식(SpeechRecognition, ko-KR) 지원 여부와 인식기 생성
 */

export function ttsSupported() {
  return typeof window !== 'undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function';
}

export function recognitionSupported() {
  if (typeof window === 'undefined') return false;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/** 모바일 브라우저에서 첫 사용자 제스처 안에서 호출해 두면 이후 자동 재생이 막히지 않는다. */
export function primeSpeech() {
  if (!ttsSupported()) return;
  try {
    window.speechSynthesis.getVoices();
    const warm = new window.SpeechSynthesisUtterance(' ');
    warm.volume = 0;
    warm.rate = 1;
    window.speechSynthesis.speak(warm);
  } catch (e) {
    /* noop */
  }
}

function pickVoice(lang) {
  if (!ttsSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const base = String(lang || 'ko-KR').slice(0, 2);
  if (base === 'ko') {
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
 * 문장을 소리 내어 읽는다.
 * @param {object} opts
 * @param {string} opts.text 읽을 문장
 * @param {string} [opts.lang='ko-KR']
 * @param {(energy:number)=>void} [opts.onEnergy] 입 모양 세기 (0~1)
 * @param {()=>void} [opts.onStart]
 * @param {()=>void} [opts.onEnd]
 * @returns {{cancel:()=>void, durationMs:number}}
 */
export function speakTutor({ text, lang = 'ko-KR', onEnergy, onStart, onEnd, rate = 0.95 }) {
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

  onStart?.();

  // 1) 가상 발화 타임라인 — 실제 음성 유무와 무관하게 입이 움직인다.
  const startedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const tick = () => {
    if (finished) return;
    const t = ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt) / 1000;
    const pulse = Math.abs(Math.sin(t * 8.6)) * 0.62 + Math.abs(Math.sin(t * 19.3)) * 0.28;
    onEnergy?.(Math.min(1, 0.16 + pulse));
    if (t * 1000 >= durationMs) {
      finish();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  // 2) 실제 음성 — 실패해도 위 타임라인은 그대로 돈다.
  if (ttsSupported()) {
    try {
      window.speechSynthesis.cancel();
      utterance = new window.SpeechSynthesisUtterance(value);
      utterance.lang = lang;
      utterance.rate = rate;
      utterance.pitch = 1.0;
      const voice = pickVoice(lang);
      if (voice) utterance.voice = voice;
      utterance.onend = () => {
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
      try {
        if (utterance && ttsSupported()) window.speechSynthesis.cancel();
      } catch (e) {
        /* noop */
      }
      finish();
    },
  };
}

export function stopTutorSpeech() {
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
export function createRecognizer({ onResult, onEnd, onError, continuous = false }) {
  if (!recognitionSupported()) return null;
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new Ctor();
  rec.lang = 'ko-KR';
  rec.interimResults = true;
  rec.continuous = continuous;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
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
