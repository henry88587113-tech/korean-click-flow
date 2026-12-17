/**
 * voiceTts.js — 성우급 음성(Edge-TTS) 재생 엔진.  (말문클릭판)
 *
 *   GET https://younggo-voice-api.vercel.app/api/tts?text=...&voice=ko-KR-SunHiNeural
 *   → audio/mpeg (MP3) 를 받아 Audio 엘리먼트로 재생한다.
 *
 * 설계 메모 (영고 speak-young-go/src/lib/voiceTts.js 에서 검증된 구현을 그대로 가져왔다)
 *  · 한 개의 공용 <audio> 엘리먼트를 계속 재사용한다.
 *    (안드로이드 크롬·iOS 사파리는 "사용자 제스처 안에서 한 번 재생에 성공한 엘리먼트"를
 *     이후에도 계속 재생할 수 있게 해 주기 때문에, 매번 new Audio() 하면 자동재생이 막힌다)
 *  · 서버 제한은 500자지만 Edge-TTS 는 문장을 다 합성한 뒤에야 응답한다 → 120자(첫 덩어리는 56자) 단위로
 *    나누어 첫소리를 빨리 낸다. 뒤 문장은 재생되는 동안 미리 병렬로 받아 두어(prefetch) 사이 공백을 줄인다.
 *  · 받은 MP3 는 Blob 으로 메모리에 조금 캐시해 두어 같은 문장을 다시 들을 때 즉시 재생한다.
 *  · 실패(네트워크·타임아웃·HTTP 오류·재생 오류)는 onError 로 알린다.
 *    호출한 쪽(koreanSpeech)이 브라우저 내장 음성으로 즉시 폴백한다.
 */

import { attachLipSync, hasLipSyncAnalyser, readLipSyncLevel, resetLipSync, resumeLipSyncAudio, syntheticLipSyncLevel } from './lipSync.js';
import { toSpokenKorean } from './koreanSpeechNumber.js';

export const VOICE_API_BASE = 'https://younggo-voice-api.vercel.app/api/tts';

const MAX_CHARS = 120;
/**
 * 첫 덩어리는 더 짧게 끊는다.
 *  · Edge-TTS 는 문장을 다 합성한 뒤에야 MP3 를 돌려준다 → 첫 덩어리가 길수록 첫소리가 늦다.
 *  · 120자 → 56자로 줄이면 첫 MP3 응답이 대략 절반으로 빨라지고, 남은 문장은 뒤에서 합쳐(prefetch) 들린다.
 */
export const FIRST_CHUNK_CHARS = 48;
/** 첫 문장은 이 시간 안에 받지 못하면 실패로 보고 즉시 폴백한다 */
export const FIRST_TIMEOUT_MS = 4500;
/** 뒤 문장은 재생되는 동안 미리 받으므로 여유를 둔다 */
export const NEXT_TIMEOUT_MS = 20000;
const PREFETCH_MAX = 5;
const CACHE_LIMIT = 24;

const HANGUL = /[\uac00-\ud7a3]/;
const LATIN = /[A-Za-z]/;

/** 말문클릭 아바타 성우 */
export const VOICES = {
  ko: 'ko-KR-SunHiNeural', // 선희 · 여성 — 예비(아바타는 남자 선생님이라 기본은 인준을 쓴다)
  koMale: 'ko-KR-InJoonNeural', // 인준 · 남성 — 아바타 '민준' 남자 선생님
  en: 'en-US-JennyNeural', // Jenny · 영어 문장 (Ava 는 이 서버에서 첫 응답이 6초 가까이 걸려 Jenny 로 바꿨다)
};

const blobCache = new Map(); // key → Blob
const inflight = new Map(); // key → Promise<Blob>

let audioEl = null;
let silentUrl = null;
let audioCtx = null;
let seq = 0;
let current = null; // 진행 중인 재생 상태

/* ────────────────────────────── 공용 오디오 엘리먼트 ────────────────────────────── */

function getAudioEl() {
  if (audioEl) return audioEl;
  const el = new Audio();
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  audioEl = el;
  return el;
}

/** 무음 WAV(0.25초) — 사용자 제스처 안에서 재생해 오디오 잠금을 푸는 용도 */
function silentWavUrl() {
  if (silentUrl) return silentUrl;
  const sr = 8000;
  const n = Math.floor(sr * 0.25);
  const buf = new ArrayBuffer(44 + n);
  const view = new DataView(buf);
  const put = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  put(0, 'RIFF');
  view.setUint32(4, 36 + n, true);
  put(8, 'WAVE');
  put(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sr, true);
  view.setUint32(28, sr, true);
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // 8bit
  put(36, 'data');
  view.setUint32(40, n, true);
  const bytes = new Uint8Array(buf);
  bytes.fill(128, 44); // 8bit 무음
  silentUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
  return silentUrl;
}

/**
 * 사용자 제스처(통화 시작·전송·마이크) 안에서 부른다.
 * AudioContext 를 깨우고 공용 Audio 엘리먼트의 자동재생 잠금을 풀어 둔다.
 */
export function unlockAudioPlayback() {
  // 1) AudioContext (안드로이드 크롬·iOS)
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    }
  } catch (e) {
    /* noop */
  }

  // 1-b) 립싱크 분석기가 쓸 AudioContext 도 같은 제스처 안에서 깨워 둔다
  resumeLipSyncAudio();

  // 2) 공용 엘리먼트 — 재생 중이면 건드리지 않는다
  try {
    if (current && current.playing) return;
    const el = getAudioEl();
    if (el.dataset.unlocked === '1') {
      try { el.play().catch(() => {}); } catch (e) { /* noop */ }
      return;
    }
    el.loop = true;
    el.src = silentWavUrl();
    const p = el.play();
    if (p && typeof p.then === 'function') {
      p.then(() => {
        el.dataset.unlocked = '1';
        // 잠금 해제는 됐으니 1.2초 뒤에는 조용히 멈춘다(미디어 세션이 계속 잡히지 않게)
        setTimeout(() => {
          if (current && current.playing) return;
          try { el.pause(); } catch (e) { /* noop */ }
        }, 1200);
      }).catch(() => {});
    }
  } catch (e) {
    /* noop */
  }
}

/* ────────────────────────────── 문장 나누기 ────────────────────────────── */

/** 120자 이하 Chunk 로 나눈다 (문장 → 절 → 단어 → 글자 순) */
export function splitText(text, max = MAX_CHARS) {
  const clean = String(text || '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim();
  if (!clean) return [];
  if (clean.length <= max) return [clean];

  const sentences = clean.match(/[^.!?。！？\n]+[.!?。！？]*\s*|\n+/g) || [clean];
  const out = [];
  let buf = '';
  const flush = () => {
    if (buf.trim()) out.push(buf.trim());
    buf = '';
  };

  for (const raw of sentences) {
    const s = raw;
    if (!s.trim()) continue;
    if (s.length > max) {
      flush();
      // 절 → 단어 → 글자 순으로 자른다
      let rest = s.trim();
      while (rest.length > max) {
        let cut = -1;
        const window = rest.slice(0, max);
        for (const mark of [', ', '; ', ' — ', ' - ', ': ']) {
          const at = window.lastIndexOf(mark);
          if (at > cut) cut = at + mark.length;
        }
        if (cut < max * 0.4) {
          const space = window.lastIndexOf(' ');
          cut = space > max * 0.4 ? space + 1 : max;
        }
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
      }
      if (rest) out.push(rest);
      continue;
    }
    if ((buf + s).trim().length > max) flush();
    buf += s;
  }
  flush();
  return out.filter(Boolean);
}

/* ────────────────────────────── 성우 선택 ────────────────────────────── */

/**
 * 발화용 분할 — 길이 분할(120자) 결과를 다시 '성우가 바뀌는 지점'에서 나눈다.
 *  · 한국어 문장 사이에 '온전한 영어 문장'이 있으면 그 문장만 영어 성우가 읽게 따로 떼어낸다.
 *    (K-pop, TOPIK 처럼 한국어 문장 속 낱말은 한국어 성우가 그대로 읽는다)
 *  · 첫 덩어리는 firstMax(56자) 이하로 한 번 더 자른다 — 첫소리가 나오는 시간을 줄인다.
 */
export function splitForSpeech(text, max = MAX_CHARS, firstMax = FIRST_CHUNK_CHARS) {
  const base = splitText(text, max);
  const voiced = [];
  for (const chunk of base) {
    const sentences = (chunk.match(/[^.!?。！？\n]+[.!?。！？]*\s*|\n+/g) || [chunk])
      .map((s) => s.trim())
      .filter(Boolean);
    const segs = [];
    for (const s of sentences) {
      const hangul = (s.match(/[\uac00-\ud7a3]/g) || []).length;
      const latin = (s.match(/[A-Za-z]/g) || []).length;
      const lang = hangul === 0 && latin >= 6 ? 'en' : 'ko';
      const last = segs[segs.length - 1];
      if (last && last.lang === lang) last.text += ' ' + s;
      else segs.push({ text: s, lang });
    }
    if (segs.length <= 1) voiced.push(chunk);
    else segs.forEach((seg) => voiced.push(seg.text.trim()));
  }
  const out = voiced.filter(Boolean);
  if (!out.length || !(firstMax > 0) || out[0].length <= firstMax) return out;

  // 첫 덩어리만 더 잘게 — 남은 조각은 다시 max 로 합쳐 요청 횟수를 늘리지 않는다
  const pieces = splitText(out[0], firstMax);
  if (pieces.length <= 1) return out;
  const head = pieces.shift();
  let tail = '';
  const tailChunks = [];
  for (const piece of pieces) {
    const merged = (tail + ' ' + piece).trim();
    if (tail && merged.length > max) {
      tailChunks.push(tail);
      tail = piece;
    } else {
      tail = merged;
    }
  }
  if (tail) tailChunks.push(tail);
  return [head, ...tailChunks, ...out.slice(1)].filter(Boolean);
}

/**
 * 문장(Chunk) 하나에 쓸 성우를 고른다.
 *  · 한국어 문장 → ko-KR-SunHiNeural (한국어 기본 성우)
 *  · 영어뿐인 문장/구절 → en-US-JennyNeural
 *  · 아바타 '민준'(남자 선생님)은 opts.voice 로 ko-KR-InJoonNeural 을 넘긴다
 */
function pickVoice(text, lang, override) {
  if (override) return override;
  const base = String(lang || '').slice(0, 2).toLowerCase();
  const hangul = (text.match(/[\uac00-\ud7a3]/g) || []).length;
  const latin = (text.match(/[A-Za-z]/g) || []).length;

  if (base === 'ko') {
    // 완전히 영어인 문장은 영어 성우(Jenny)가 자연스럽다. (K-pop, TOPIK 같은 낱말은 선희가 그대로 읽는다)
    if (hangul === 0 && latin > 0) return VOICES.en;
    return VOICES.ko;
  }
  if (HANGUL.test(text)) {
    // 영어 발화 안에 한국어가 절반 이상이면 한국어 성우
    if (hangul * 2 >= latin + hangul) return VOICES.ko;
  }
  return VOICES.en;
}

/** 대략적인 발화 시간(ms) — UI 진행 표시용. 한국어는 글자 수가 안정적이다 */
export function estimateVoiceMs(text) {
  const s = String(text || '').trim();
  if (!s) return 0;
  const words = s.split(/\s+/).filter(Boolean).length;
  const hangul = (s.match(/[\uac00-\ud7a3]/g) || []).length;
  const byWords = words * 330 + 600;
  const byChars = hangul * 180 + 400;
  return Math.max(900, Math.min(30000, Math.max(byWords, byChars)));
}

/* ────────────────────────────── 요청·캐시 ────────────────────────────── */

function cacheKey(text, voice, rate) {
  return `${voice}|${rate}|${text}`;
}

function remember(key, blob) {
  if (blobCache.size >= CACHE_LIMIT) {
    const oldest = blobCache.keys().next().value;
    blobCache.delete(oldest);
  }
  blobCache.set(key, blob);
}

function buildUrl(text, voice, rate) {
  const params = new URLSearchParams();
  params.set('text', text);
  params.set('voice', voice);
  if (rate) params.set('rate', rate);
  return `${VOICE_API_BASE}?${params.toString()}`;
}

/** 문장 하나를 MP3 Blob 으로 받는다 (타임아웃·같은 문장은 캐시) */
function fetchClip(text, lang, voiceOverride, rate, timeoutMs = FIRST_TIMEOUT_MS) {
  const voice = pickVoice(text, lang, voiceOverride);
  const key = cacheKey(text, voice, rate);
  const cached = blobCache.get(key);
  if (cached) {
    // 최근 사용으로 올려 둔다
    blobCache.delete(key);
    blobCache.set(key, cached);
    return Promise.resolve(cached);
  }
  const running = inflight.get(key);
  if (running) return running;

  const task = (async () => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(buildUrl(text, voice, rate), {
        mode: 'cors',
        signal: ctrl.signal,
        headers: { Accept: 'audio/mpeg' },
      });
      if (!res.ok) {
        const err = new Error(`tts_http_${res.status}`);
        err.status = res.status;
        throw err;
      }
      const blob = await res.blob();
      if (!blob || blob.size < 256) throw new Error('tts_empty');
      remember(key, blob);
      return blob;
    } finally {
      clearTimeout(timer);
      inflight.delete(key);
    }
  })();

  inflight.set(key, task);
  task.catch(() => {}); // 미리 받기 실패는 조용히 무시
  return task;
}

/** 다음 문장 미리 받기 (재생 사이 공백을 줄인다) */
function prefetch(text, lang, voiceOverride, rate) {
  if (!text) return;
  fetchClip(text, lang, voiceOverride, rate, NEXT_TIMEOUT_MS).catch(() => {});
}

/**
 * 첫 구절 전용 — 앞 구절이 이만큼 늦으면 같은 문장을 한 번 더 동시에 요청해 먼저 오는 소리를 쓴다.
 *  · Edge-TTS 합성은 서버 사정에 따라 0.3~2초로 들쭉날쭉하다(실측).
 *  · 통화에서 첫 소리는 한 번 늦으면 대화가 끊긴 것처럼 느껴지므로, 한 번 더 던져 두고 빠른 쪽을 쓴다.
 *    두 요청 모두 무료이고, 같은 문장은 캐시에 남겨 다음에 즉시 재생된다.
 */
const FIRST_HEDGE_MS = 700;

/** 캐시·중복요청 공유 없이 한 번 받아 온다(hedge 두 번째 요청용) */
function fetchClipDirect(text, voice, rate, timeoutMs) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : 0;
  return fetch(buildUrl(text, voice, rate), {
    mode: 'cors',
    signal: ctrl?.signal,
    headers: { Accept: 'audio/mpeg' },
  }).then(async (res) => {
    if (!res.ok) throw new Error(`tts_http_${res.status}`);
    const blob = await res.blob();
    if (!blob || blob.size < 256) throw new Error('tts_empty');
    return blob;
  }).finally(() => { if (timer) clearTimeout(timer); });
}

/** 첫 구절: 700ms 안에 안 오면 한 번 더 요청해 빠른 쪽을 쓴다 */
async function fetchFirstClip(text, lang, voiceOverride, rate, timeoutMs = FIRST_TIMEOUT_MS, hedgeAfterMs = FIRST_HEDGE_MS) {
  const voice = pickVoice(text, lang, voiceOverride);
  const key = cacheKey(text, voice, rate);
  const cached = blobCache.get(key);
  if (cached) return cached;

  let settled = false;
  const primary = fetchClip(text, lang, voiceOverride, rate, timeoutMs);
  const hedge = new Promise((resolve, reject) => {
    setTimeout(() => {
      if (settled) return;
      fetchClipDirect(text, voice, rate, timeoutMs)
        .then((blob) => { remember(key, blob); resolve(blob); })
        .catch(reject);
    }, hedgeAfterMs);
  });
  try {
    const blob = await Promise.race([primary, hedge]);
    settled = true;
    return blob;
  } catch (err) {
    settled = true;
    throw err;
  }
}

/* ────────────────────────────── 재생 ────────────────────────────── */

function playBlob(blob, state, onEnergy) {
  return new Promise((resolve, reject) => {
    const el = state.el;
    let url = '';
    let raf = 0;
    let settled = false;

    const cleanup = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      try { URL.revokeObjectURL(url); } catch (e) { /* noop */ }
      if (state.url === url) state.url = '';
      el.onended = null;
      el.onerror = null;
      el.onplaying = null;
    };

    const finish = (ok, err) => {
      if (settled) return;
      settled = true;
      cleanup();
      resetLipSync();
      onEnergy?.(0);
      state.playing = false;
      state.resolve = null;
      if (ok) resolve(true);
      else reject(err);
    };

    // 취소(stop) 시에도 재생 루프를 빠져나올 수 있게 열어 둔다
    state.resolve = () => finish(true);
    state.playing = true;

    el.loop = false;
    el.onended = () => finish(true);
    el.onerror = () => finish(false, new Error('audio_play_error'));
    el.onplaying = () => {
      // 재생이 시작된 순간(사용자 제스처 흐름 안)에 실제 파형 분석을 붙인다.
      attachLipSync(el);
      const tick = () => {
        if (settled) return;
        // AudioContext 가 늦게 열리는 기기(자동재생 잠금 해제 직후)도 놓치지 않게 매 프레임 재시도
        if (!hasLipSyncAnalyser()) attachLipSync(el);
        const t = el.currentTime || 0;
        const edge = t < 0.1 || (el.duration && el.duration - t < 0.1);
        // 실제 음성 파형(AnalyserNode)에서 입 벌림을 읽는다 — 0원 실시간 립싱크.
        const real = readLipSyncLevel();
        const energy = real >= 0 ? real : syntheticLipSyncLevel(t);
        onEnergy?.(edge ? energy * 0.5 : energy);
        raf = requestAnimationFrame(tick);
      };
      tick();
    };

    try {
      url = URL.createObjectURL(blob);
      state.url = url;
      el.src = url;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => { state.playing = true; }).catch((err) => finish(false, err));
      }
    } catch (err) {
      finish(false, err);
    }
  });
}

/**
 * 성우 음성으로 읽는다.
 * @param {object} opts
 * @param {string} opts.text
 * @param {string} [opts.lang='ko-KR']
 * @param {string} [opts.voice] 성우 이름 강제 지정
 * @param {string} [opts.rate='-4%'] 속도 ('-4%', '+0%' …)
 * @param {(energy:number)=>void} [opts.onEnergy]
 * @param {(chunk:string)=>void} [opts.onChunk] 지금 재생하는 문장(자막용)
 * @param {()=>void} [opts.onEnd] 끝까지 재생됨
 * @param {(err:Error, info:{index:number, chunk:string, remaining:string})=>void} [opts.onError] 실패 → 폴백용
 */
export function speakVoiceApi({ text, lang = 'ko-KR', voice, rate = '-4%', onEnergy, onChunk, onEnd, onError }) {
  const value = String(text || '').trim();
  const chunks = splitForSpeech(value);
  /**
   * 숫자 읽기 교정 (#37532) — `4,500원` 을 성우가 "네 천오백 원" 으로 읽던 문제.
   * 화면·자막에는 원문(chunks)을 그대로 쓰고, **성우에게 보내는 글자만** `사천오백 원` 으로 바꾼다.
   * 문장을 나눈 뒤에 바꾸므로 자막 조각과 소리 조각이 어긋나지 않는다.
   */
  const spokenChunks = chunks.map((chunk) => toSpokenKorean(chunk));
  const durationMs = estimateVoiceMs(spokenChunks.join(' ') || value);

  if (!chunks.length) {
    onEnd?.();
    return { durationMs: 0, cancel() {}, get active() { return false; } };
  }

  stopVoiceAudio(); // 이전 재생 취소

  const token = ++seq;
  const state = {
    token,
    el: getAudioEl(),
    url: '',
    playing: false,
    cancelled: false,
    resolve: null,
  };
  current = state;

  const cancelled = () => state.cancelled || current !== state || seq !== token;

  // 뒤에 올 문장은 미리 병렬로 받아 둔다 — 첫소리가 나는 동안 다음 소리가 준비된다
  for (let k = 1; k < chunks.length && k <= PREFETCH_MAX; k += 1) {
    prefetch(spokenChunks[k], lang, voice, rate);
  }

  (async () => {
    for (let i = 0; i < chunks.length; i += 1) {
      if (cancelled()) return;
      const chunk = chunks[i];
      const spokenChunk = spokenChunks[i];
      let blob;
      try {
        blob = i === 0
          ? await fetchFirstClip(spokenChunk, lang, voice, rate, FIRST_TIMEOUT_MS)
          : await fetchClip(spokenChunk, lang, voice, rate, NEXT_TIMEOUT_MS);
      } catch (err) {
        if (cancelled()) return;
        onError?.(err, { index: i, chunk, remaining: chunks.slice(i).join(' ') });
        return;
      }
      if (cancelled()) return;
      try {
        onChunk?.(chunk);
        await playBlob(blob, state, onEnergy);
      } catch (err) {
        if (cancelled()) return;
        onError?.(err, { index: i, chunk, remaining: chunks.slice(i).join(' ') });
        return;
      }
    }
    if (cancelled()) return;
    current = null;
    onEnd?.();
  })();

  return {
    durationMs,
    get active() { return !state.cancelled && current === state; },
    cancel: () => {
      if (state.token === seq) stopVoiceAudio();
      else state.cancelled = true;
    },
  };
}

/**
 * 성우 서버와의 연결을 미리 열어 둔다(첫 발화의 TLS·콜드스타트 지연 감소).
 *  · 같은 주소는 Vercel 이 캐시하므로 두 번째부터는 거의 즉시 끝난다. 실패는 조용히 무시.
 *  · 사용자 제스처(통화 시작·마이크·전송) 안에서 한 번만 부른다.
 */
let warmPromise = null;
export function warmVoiceApi() {
  if (warmPromise) return warmPromise;
  warmPromise = (async () => {
    try {
      await fetch(buildUrl('안녕', VOICES.koMale, '-4%'), { mode: 'cors', headers: { Accept: 'audio/mpeg' } });
    } catch (e) {
      /* 네트워크가 없어도 대화는 계속된다 */
    }
  })();
  return warmPromise;
}

/** 재생 중인 성우 음성을 즉시 멈춘다 */
export function stopVoiceAudio() {
  seq += 1;
  const state = current;
  current = null;
  if (!state) return;
  state.cancelled = true;
  const el = state.el;
  const resume = state.resolve;
  state.resolve = null;
  try { el.pause(); } catch (e) { /* noop */ }
  try { if (state.url) URL.revokeObjectURL(state.url); } catch (e) { /* noop */ }
  state.url = '';
  try {
    el.onended = null;
    el.onerror = null;
    el.onplaying = null;
    el.removeAttribute('src');
    el.load();
  } catch (e) {
    /* noop */
  }
  state.playing = false;
  resume?.(); // 대기 중인 재생 루프를 정상 종료로 풀어 준다
}
