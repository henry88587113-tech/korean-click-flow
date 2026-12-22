/**
 * koreanSpeech.js — AI 한국어 선생님 전용 음성 유틸
 *
 * 음성은 두 단계로 동작한다.
 *  1) 성우 음성(우선) — younggo-voice-api(Edge-TTS)에서 MP3 를 받아 재생한다. (voiceTts.js)
 *     아바타 '민준'(남자 선생님) = ko-KR-InJoonNeural, 영어 문장 = en-US-JennyNeural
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
  speakVoiceApi, stopVoiceAudio, unlockAudioPlayback, estimateVoiceMs, VOICES, warmVoiceApi,
} from './voiceTts';
import { toSpokenKorean } from './koreanSpeechNumber';

/** 아바타 '민준' — 한국어 남자 성우(인준). 사진 아바타도 남자 선생님이라 목소리를 맞춘다 */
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
  warmVoiceApi();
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
  // 숫자 읽기 교정 (#37532) — 브라우저 내장 음성도 `4,500원` 을 "네 천오백 원" 으로 읽어서
  // 읽는 글자만 `사천오백 원` 으로 바꾼다(화면·자막은 원문 그대로).
  const spokenValue = toSpokenKorean(value);
  const durationMs = estimateSpeechMs(spokenValue);
  let finished = false;
  let raf = 0;
  let utterance = null;

  const finish = () => {
    if (finished) return;
    finished = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (guard) clearTimeout(guard);
    onEnergy?.(0);
    onEnd?.();
  };

  if (!value) {
    onEnd?.();
    return { cancel: () => {}, durationMs: 0 };
  }

  /**
   * 안전장치 — 브라우저 음성 합성이 아예 없거나 화면이 백그라운드로 가서
   * requestAnimationFrame 이 멈추면 onEnd 가 영영 불리지 않는다. 그때 통화가 '말하는 중'에
   * 갈혀 마이크가 켜지지 않으므로, 예상 발화 시간 + 2.5초가 지나면 강제로 끝낸다.
   */
  const guard = setTimeout(() => finish(), durationMs + 2500);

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
      utterance = new window.SpeechSynthesisUtterance(spokenValue);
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
      if (guard) clearTimeout(guard);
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
 * @param {string} [opts.apiRate] 성우 음성 속도('−4%'·'-25%' …) — 0.75x 천천히 듣기 등. 없으면 기본 속도
 * @returns {{cancel:()=>void, durationMs:number, engine:string}}
 */
export function speakTutor({
  text, lang = 'ko-KR', voice, onEnergy, onStart, onEnd, onEngine, onChunk, rate = 0.95, apiRate,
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
    rate: apiRate || (lang.startsWith('ko') ? '-4%' : '-6%'),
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
    // AI(민준)가 말하는 중이면 스피커 잔향이 '학생 발화'로 들어온다 — 결과를 통째로 버린다
    if (typeof isBlocked === 'function' && isBlocked()) return;
    let text = '';
    let isFinal = false;
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      text += event.results[i][0].transcript;
      if (event.results[i].isFinal) isFinal = true;
    }
    // 이번 인식 세션에서 지금까지 들린 '전체' 문장 — 말이 끝나기 전에 자르지 않고 누적하기 위한 값
    const all = [];
    for (let i = 0; i < event.results.length; i += 1) all.push(event.results[i][0].transcript);
    const info = {
      full: all.join(' '),
      lastFinal: event.results.length ? !!event.results[event.results.length - 1].isFinal : false,
    };
    onResult?.(text.trim(), isFinal, info);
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

/* ────────────────── 말 끝 감지 — 끊기지 않는 한 문장 인식 ────────────────── */

/**
 * 다 말했다고 판단하는 침묵 시간(ms).
 *  · 안드로이드 크롬은 `continuous = false` 일 때 첫 결과(또는 0.5~1초 호흡)에서 `onend` 를 불러
 *    문장을 잘라 버린다. 그래서 인식기는 `continuous = true` 로 계속 듣고,
 *    **마지막으로 들린 말에서 이만큼 조용해졌을 때만** 한 문장으로 보낸다.
 *  · 2026-12-16 낮에 답을 빨리 주려고 0.65~1.5초로 줄였더니, 성헌님이 폰으로 통화해 보시고
 *    "말할 때는 계속 듣고 있어야 하는데 중간에 끊어져서 앞에 있는 걸 아바타가 못 알아듣는다"고 하셨다.
 *    → 자동 전송 침묵 대기는 **최소 1.6초** 로 되돌린다. 사람이 숨을 고르는 시간(0.8~1.5초)보다
 *      길어야 문장이 앞부분만 잘려 나가지 않는다. (전송 뒤 응답·음성은 이미 1.4초대로 빨라졌다.)
 */
export const UTTERANCE_SILENCE_MS = 1700;
/** 문장이 확실히 끝난 모양(마침표·물음표) — 사람이 더 말을 잇지 않는다 */
export const UTTERANCE_SILENCE_FINAL_MS = 1600;
/** 서술 어미(요·다·까…)로 끝난 문장 — 문장이 끝난 모양이지만 조금 더 본다 */
export const UTTERANCE_SILENCE_ENDING_MS = 1650;
/** 아직 이어 말하는 중으로 보일 때(연결어로 끝남·아직 몇 글자) — 넉넉히 기다린다 */
export const UTTERANCE_SILENCE_CONTINUE_MS = 2100;
/** 한 번의 발화로 묶어 주는 최대 시간 — 계속 말해도 이때까지 들은 말을 보낸다 */
export const UTTERANCE_MAX_MS = 60000;
/** 브라우저가 인식을 스스로 끝냈을 때 다시 켜기까지의 간격 */
export const UTTERANCE_RESTART_GAP_MS = 160;
/** 20초 넘게 아무 결과가 없으면(마이크가 멈춘 경우) 인식 세션을 새로 연다 */
export const UTTERANCE_STALL_MS = 20000;
/** [누르고 말하기] 에서 손을 뗀 순간 — 기다리지 않고 바로 보낸다 */
export const UTTERANCE_HOLD_RELEASE_MS = 0;

const squeezeText = (value) => String(value || '').replace(/\s+/g, ' ').trim();

/** 아직 이어 말하는 중이라고 보는 끝 (연결어·군말·연결 어미) */
const CONTINUER_END = /(그리고|그런데|근데|그래서|그러면|하지만|아니|음+|어+|저기|약간|좀|는데|은데|지만|면서|려고|라고|이라고|하고|이랑|랑|하고서|어서|아서|서|고|면|and|but|because|so|then|um+|uh+)$/i;
/** 문장이 끝난 모양 — 마침표·물음표 */
const SENTENCE_END = /[.!?。！？]$/;
/** 한국어 서술 어미 — 문장이 끝난 모양(조금만 기다린다) */
const KOREAN_END = /(요|다|까|죠|네요|지요|어요|아요|예요|에요|니다)\s*$/;

function joinSpoken(a, b) {
  const left = squeezeText(a);
  const right = squeezeText(b);
  if (!left) return right;
  if (!right) return left;
  return `${left} ${right}`;
}

/** 앞말의 꼬리와 뒷말의 머리가 겹치는 낱말 수 (겹치는 자리를 두 번 붙이지 않으려고) */
function suffixPrefixOverlap(aWords, bWords) {
  const max = Math.min(aWords.length, bWords.length);
  for (let k = max; k >= 1; k -= 1) {
    let same = true;
    for (let i = 0; i < k; i += 1) {
      if (aWords[aWords.length - k + i] !== bWords[i]) { same = false; break; }
    }
    if (same) return k;
  }
  return 0;
}

/**
 * 앞말을 **절대 잃지 않는** 병합 — 성헌님 제보(앞말 유실)의 핵심 수정.
 *
 * 안드로이드 크롬의 음성 인식은 같은 세션 안에서도 `event.results` 를 비우고
 * 새 조각만 담아 보내는 일이 있다(엔진이 내부적으로 다시 시작할 때).
 * 그 값을 그대로 덮어쓰면 앞에서 말한 절반이 조용히 사라져,
 * 아바타는 뒤에 남은 말만 듣고 엉뚱하게 답한다.
 *
 *  · 새 값이 앞말을 포함해 늘어났으면 → 새 값
 *  · 새 값이 앞말의 일부로 줄었으면 → 긴 쪽(앞말) 유지
 *  · 앞말의 꼬리와 새 값의 머리가 겹치면 → 겹친 자리는 한 번만
 *  · 첫 낱말이 같으면 같은 문장을 고쳐 말한 것 → 더 긴 쪽
 *  · 그 밖에는 새로 들린 말 → 앞말 뒤에 이어 붙인다
 */
export function mergeHeardText(prev, next) {
  const a = squeezeText(prev);
  const b = squeezeText(next);
  if (!a) return b;
  if (!b) return a;
  if (a === b) return a;
  if (b.startsWith(a)) return b;
  if (a.startsWith(b)) return a;
  if (a.includes(b)) return a;
  if (b.includes(a)) return b;
  const aWords = a.split(' ');
  const bWords = b.split(' ');
  const over = suffixPrefixOverlap(aWords, bWords);
  if (over > 0 && over < bWords.length) return joinSpoken(a, bWords.slice(over).join(' '));
  if (over > 0 && over === bWords.length) return a; // 새 값이 앞말 꼬리 그 자체 — 이미 들었다
  if (aWords[0] === bWords[0]) return bWords.length >= aWords.length ? b : a;
  return joinSpoken(a, b);
}

/**
 * 들린 말에 맞춰 '말 끝'까지 기다릴 시간을 고른다.
 *  · 연결어·어미로 끝나면 아직 이어 말하는 중 → 2.1초
 *  · 마침표로 끝났으면 1.6초, 서술 어미로 끝났으면 1.65초
 *  · 브라우저가 최종 결과로 끊었는데 문장 모양이 아니면(예: "오늘 날씨가") 기본 1.7초 —
 *    이때 바로 보내면 말이 중간에 잘리기 때문이다.
 * 어떤 경우에도 **1.6초보다 짧게 자르지 않는다**.
 * @param {string} text 지금까지 들린 말
 * @param {boolean} lastFinal 브라우저가 최종 결과로 표시했는지
 * @param {number} [base] 기본 침묵 시간
 */
export function settleDelayFor(text, lastFinal, base = UTTERANCE_SILENCE_MS) {
  const value = squeezeText(text);
  if (!value) return base;
  if (CONTINUER_END.test(value)) return Math.max(base, UTTERANCE_SILENCE_CONTINUE_MS);
  if (SENTENCE_END.test(value)) return UTTERANCE_SILENCE_FINAL_MS;
  if (KOREAN_END.test(value)) return UTTERANCE_SILENCE_ENDING_MS;
  if (value.length < 6) return Math.max(base, UTTERANCE_SILENCE_CONTINUE_MS);
  return Math.max(base, UTTERANCE_SILENCE_FINAL_MS);
}

/**
 * 한 번의 '말'을 끝까지 모으는 인식기.
 *
 *  · 결과가 올 때마다 누적해 onPartial 로 보여 준다(중간에 들린 말도 화면에 바로).
 *  · 브라우저가 인식을 스스로 끝내면(onend) **버리지 않고** 이어받아 다시 켠다 — 말하는 도중에 끊기지 않는다.
 *  · 같은 세션 안에서 결과 배열이 비워져도 `mergeHeardText` 로 앞말을 지킨다.
 *  · 마지막 말에서 silenceMs 만큼 조용해지면 onCommit 한 번(자동 전송),
 *    `flush()` 를 부르면 기다리지 않고 바로 보낸다(화면의 [말 끝 · 보내기] 버튼).
 *  · `holdStart()` ~ `holdEnd()` 는 [누르고 말하기] — 누르고 있는 동안은 침묵 타이머가 아예 돌지 않고,
 *    손을 떼는 순간 0초 대기로 보낸다(길게 말해도 절대 중간에 끊기지 않는다).
 *  · `stop()` 은 보내지 않고 취소한다(마이크 끄기·AI 발화 시작·통화 종료).
 *
 * @param {object} opts
 * @param {(text:string)=>void} [opts.onPartial] 지금까지 들린 말(누적)
 * @param {(text:string)=>void} [opts.onCommit] 말이 끝났다 — 한 문장 전송
 * @param {(message:string, code:string)=>void} [opts.onError]
 * @param {(state:'listening'|'committed'|'stopped'|'blocked')=>void} [opts.onState]
 * @param {()=>boolean} [opts.isBlocked] AI 발화 중 등 결과를 버려야 할 때
 * @param {number} [opts.silenceMs] 말 끝으로 보는 침묵 시간
 * @param {number} [opts.maxMs] 한 발화 최대 시간
 * @returns {{start:()=>boolean, stop:()=>void, flush:()=>void, abort:()=>void, holdStart:()=>void,
 *   holdEnd:()=>void, isHolding:()=>boolean, getText:()=>string, isActive:()=>boolean}}
 */
export function createUtteranceListener({
  lang = 'ko-KR',
  silenceMs = UTTERANCE_SILENCE_MS,
  maxMs = UTTERANCE_MAX_MS,
  isBlocked = null,
  onPartial,
  onCommit,
  onError,
  onState,
} = {}) {
  let stopped = true;
  let rec = null;
  let carry = '';        // 앞 인식 세션에서 이어받은 말
  let sessionText = '';   // 지금 세션에서 들린 말
  let lastWasFinal = false;
  let silenceTimer = 0;
  let restartTimer = 0;
  let stallTimer = 0;
  let maxTimer = 0;
  let restartStreak = 0;
  let hardErrorStreak = 0;
  let holding = false;      // [누르고 말하기] — 누르고 있는 동안은 절대 자동 전송하지 않는다
  let deferredCommit = false;

  const currentText = () => joinSpoken(carry, sessionText);

  const clearTimer = (id) => {
    const next = Number(id) || 0;
    if (next) clearTimeout(next);
    return 0;
  };

  const clearAllTimers = () => {
    silenceTimer = clearTimer(silenceTimer);
    restartTimer = clearTimer(restartTimer);
    stallTimer = clearTimer(stallTimer);
    maxTimer = clearTimer(maxTimer);
  };

  const detach = () => {
    const r = rec;
    rec = null;
    if (!r) return;
    try {
      r.onend = null;
      r.onerror = null;
      r.onresult = null;
      r.abort();
    } catch (e) {
      /* noop */
    }
  };

  const finish = (reason) => {
    clearAllTimers();
    holding = false;
    detach();
    onState?.(reason);
  };

  const commit = () => {
    if (stopped) return;
    // 누르고 말하는 중에는 손을 떼기 전까지 절대 보내지 않는다
    if (holding) {
      silenceTimer = clearTimer(silenceTimer);
      return;
    }
    // AI 가 말하는 중이면(스피커 잔향 위험) 보내지 않고 잠시 기다린다
    if (typeof isBlocked === 'function' && isBlocked()) {
      armSilence();
      return;
    }
    // 브라우저가 인식기를 다시 켜는 아주 짧은 틈(rec 없음)에 잘라 보내면
    // 그 틈에 이어 말한 앞부분이 사라진다 — 새 세션이 열릴 때까지 한 번만 미룬다
    if (!rec && restartTimer && !deferredCommit) {
      deferredCommit = true;
      silenceTimer = clearTimer(silenceTimer);
      silenceTimer = setTimeout(() => {
        silenceTimer = 0;
        commit();
      }, UTTERANCE_RESTART_GAP_MS + 240);
      return;
    }
    const text = currentText();
    stopped = true;
    finish('committed');
    if (text) onCommit?.(text);
  };

  const armSilence = () => {
    silenceTimer = clearTimer(silenceTimer);
    if (holding) return; // 누르고 있는 동안은 침묵 타이머를 돌리지 않는다
    // 말이 끝난 모양이면 조금 짧게, 아직 이어 말하는 중이면 넉넉히 — 그래도 1.6초 아래로는 자르지 않는다
    const delay = settleDelayFor(currentText(), lastWasFinal, silenceMs);
    silenceTimer = setTimeout(() => {
      silenceTimer = 0;
      commit();
    }, delay);
  };

  const armStall = () => {
    stallTimer = clearTimer(stallTimer);
    stallTimer = setTimeout(() => {
      stallTimer = 0;
      if (stopped) return;
      // 20초 동안 아무 결과도 없음 — 들은 말은 유지한 채 인식 세션만 새로 연다
      carry = currentText();
      sessionText = '';
      openSession();
    }, UTTERANCE_STALL_MS);
  };

  const scheduleRestart = (delay) => {
    restartTimer = clearTimer(restartTimer);
    restartTimer = setTimeout(() => {
      restartTimer = 0;
      openSession();
    }, delay);
  };

  const handleResult = (delta, isFinal, info) => {
    if (stopped) return;
    restartStreak = 0;
    hardErrorStreak = 0;
    deferredCommit = false;
    // 세션 안에서 결과 배열이 비워져도 앞말을 지킨다(덮어쓰지 않고 병합)
    sessionText = mergeHeardText(sessionText, squeezeText(info?.full ?? delta));
    if (typeof info?.lastFinal === 'boolean') lastWasFinal = info.lastFinal;
    else lastWasFinal = !!isFinal;
    const shown = currentText();
    armStall();
    if (!shown) return;
    onPartial?.(shown);
    armSilence();
  };

  const handleEnd = () => {
    rec = null;
    if (stopped) return;
    // 브라우저가 스스로 인식을 끝냈다 → 들은 말을 이어받아 다시 켠다(말이 사라지지 않는다)
    carry = mergeHeardText(carry, sessionText);
    sessionText = '';
    restartStreak += 1;
    scheduleRestart(Math.min(UTTERANCE_RESTART_GAP_MS * restartStreak, 1200));
  };

  const handleError = (message, code) => {
    if (stopped) return;
    if (code === 'aborted') return;
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      stopped = true;
      finish('blocked');
      onError?.(message, code);
      return;
    }
    // 조용해서 끝난 경우(no-speech)는 오류가 아니다 — onend 가 다시 듣기를 맡는다
    if (code === 'no-speech') return;
    hardErrorStreak += 1;
    // 같은 오류를 계속 띄우지 않는다(두 번까지). 계속 실패하면 멈추고 한 번만 알린다.
    if (hardErrorStreak <= 2) onError?.(message, code);
    if (hardErrorStreak >= 5) {
      stopped = true;
      finish('stopped');
    }
  };

  function openSession() {
    if (stopped) return;
    detach();
    if (typeof isBlocked === 'function' && isBlocked()) {
      scheduleRestart(300);
      return;
    }
    const next = createRecognizer({
      lang,
      continuous: true,
      isBlocked,
      onResult: handleResult,
      onEnd: handleEnd,
      onError: handleError,
    });
    if (!next) {
      stopped = true;
      finish('stopped');
      onError?.('이 브라우저는 음성 인식을 지원하지 않아요. 아래 입력창에 한국어로 써 주세요.', 'unsupported');
      return;
    }
    rec = next;
    try {
      rec.start();
      onState?.('listening');
      armStall();
    } catch (e) {
      scheduleRestart(400);
    }
  }

  return {
    start: () => {
      if (!recognitionSupported()) {
        onError?.('이 브라우저는 음성 인식을 지원하지 않아요. 아래 입력창에 한국어로 써 주세요.', 'unsupported');
        return false;
      }
      if (!stopped) return true;
      stopped = false;
      carry = '';
      sessionText = '';
      lastWasFinal = false;
      restartStreak = 0;
      hardErrorStreak = 0;
      deferredCommit = false;
      maxTimer = setTimeout(() => {
        maxTimer = 0;
        commit();
      }, maxMs);
      openSession();
      return true;
    },
    /** 말이 끝났다고 보고 지금까지 들린 말을 바로 보낸다 */
    flush: () => {
      if (stopped) {
        // 이미 자동 전송됐거나 멈춘 상태 — 아무것도 하지 않는다
        return;
      }
      const wasHolding = holding;
      holding = false;
      if (!currentText()) {
        holding = wasHolding; // 들린 말이 없으면 계속 듣는다
        return;
      }
      commit();
    },
    /** [누르고 말하기] 시작 — 누르고 있는 동안 침묵 타이머가 돌지 않는다 */
    holdStart: () => {
      holding = true;
      silenceTimer = clearTimer(silenceTimer);
    },
    /** [누르고 말하기] 손을 뗌 — 0초 대기로 바로 보낸다 */
    holdEnd: () => {
      holding = false;
      if (stopped) return;
      silenceTimer = clearTimer(silenceTimer);
      if (!currentText()) return; // 아직 아무 말도 없으면 계속 듣는다
      commit(); // 손을 떼는 순간 = 말이 끝난 순간 — 기다리지 않고 바로 보낸다
    },
    isHolding: () => holding,
    /** 보내지 않고 취소 */
    stop: () => {
      if (stopped) {
        detach();
        return;
      }
      stopped = true;
      finish('stopped');
    },
    /** 옛 호출부 호환 — abort 는 stop 과 같다 */
    abort: () => {
      if (stopped) { detach(); return; }
      stopped = true;
      finish('stopped');
    },
    getText: () => currentText(),
    isActive: () => !stopped,
  };
}
