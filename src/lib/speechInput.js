/**
 * 🎤 무료 브라우저 음성 입력(SpeechRecognition / webkitSpeechRecognition) — ₩0 · 음성 파일 저장 없음.
 *
 *   · 선생님 한 줄 지시 입력(ko-KR) · 학생 답장 입력(학생 언어 locale)에 공용으로 쓴다.
 *   · 인식 결과는 '텍스트'로만 입력창에 채운다(자동 발송 절대 금지).
 *   · 미지원 브라우저·인앱 브라우저·권한 거부 → 던지지 않고 1줄 안내 문구(i18n 키)로 돌려준다.
 */
import { speechLocaleForLang } from '@/lib/studentMessenger';

export const MIC_HINT_KEYS = {
  unsupported: 'p21.msg.micNotSupported',
  denied: 'p21.msg.micDenied',
  'no-speech': 'p21.msg.micNoSpeech',
  error: 'p21.msg.micError',
  listening: 'p21.msg.micListening',
  done: '',
};

export function getSpeechRecognitionCtor(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return null;
  try {
    return win.SpeechRecognition || win.webkitSpeechRecognition || null;
  } catch (e) {
    return null;
  }
}

export function isSpeechSupported(win) {
  return typeof getSpeechRecognitionCtor(win) === 'function';
}

/** SpeechRecognition error 코드 → 안내 종류 */
export function classifySpeechError(code) {
  const c = String(code || '').toLowerCase();
  if (c === 'not-allowed' || c === 'service-not-allowed' || c === 'permission-denied') return 'denied';
  if (c === 'no-speech' || c === 'audio-capture') return 'no-speech';
  if (c === 'language-not-supported') return 'error';
  return 'error';
}

export function micHintKey(kind) {
  return MIC_HINT_KEYS[kind] || MIC_HINT_KEYS.error;
}

/**
 * 인식기 1회 시작 — 결과는 onText(text) 로만 전달. 반환된 stop() 으로 멈춘다.
 * 지원하지 않으면 { supported:false } 를 돌려준다(예외 던지지 않음).
 */
export function startSpeechSession({ lang = 'ko', onText, onError, onEnd, win } = {}) {
  const Ctor = getSpeechRecognitionCtor(win);
  if (!Ctor) {
    if (onError) onError('unsupported');
    return { supported: false, stop() {} };
  }
  let rec;
  try {
    rec = new Ctor();
  } catch (e) {
    if (onError) onError('unsupported');
    return { supported: false, stop() {} };
  }
  try {
    rec.lang = speechLocaleForLang(lang);
    rec.interimResults = false;
    rec.continuous = false;
    rec.maxAlternatives = 1;
  } catch (e) { /* noop */ }

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (onEnd) onEnd();
  };
  rec.onresult = (event) => {
    try {
      let text = '';
      const results = event?.results || [];
      for (let i = event?.resultIndex || 0; i < results.length; i += 1) {
        const res = results[i];
        const alt = res && res[0];
        const t = alt && (alt.transcript || alt.text || '');
        if (t) text += String(t);
      }
      const cleaned = text.replace(/\s+/g, ' ').trim();
      if (cleaned && onText) onText(cleaned);
    } catch (e) { /* noop */ }
  };
  rec.onerror = (event) => {
    const kind = classifySpeechError(event?.error);
    if (onError) onError(kind);
    finish();
  };
  rec.onend = () => finish();
  try {
    rec.start();
  } catch (e) {
    if (onError) onError('error');
    finish();
    return { supported: true, stop() {} };
  }
  return {
    supported: true,
    stop() {
      try { rec.stop(); } catch (e) { /* noop */ }
    },
    abort() {
      try { rec.abort(); } catch (e) { /* noop */ }
    },
  };
}
