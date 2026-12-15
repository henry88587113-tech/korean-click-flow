/**
 * lipSync.js — 0원 실시간 립싱크 엔진 (Web Audio API AnalyserNode) (말문클릭판)
 *
 *  아바타가 읽는 음성(성우 MP3 = <audio>)의 **실제 파형**을 매 프레임 읽어
 *  입 벌림 정도(0~1)를 만든다. 외부 영상통화 API 없이 브라우저 안에서만 계산하므로 비용 0원.
 *
 *  · attachLipSync(el)   — 공용 <audio> 를 AudioContext 에 연결(최초 1회)
 *        el → MediaElementSource → Analyser → destination(스피커)
 *  · readLipSyncLevel() — 지금 음량 → 입 벌림(0~1). 분석기가 없으면 -1.
 *  · syntheticLipSyncLevel(t) — 브라우저 내장 음성처럼 소리를 읽을 수 없을 때의 대체 파형.
 *
 *  안전 원칙: AudioContext 가 running 이 아니면(자동재생 잠금) MediaElementSource 를 만들지 않는다.
 *  소리가 조용해지는 회귀를 막기 위해서다. 그때는 대체 파형으로 입이 움직인다.
 */

const ATTACK = 0.55;
const RELEASE = 0.16;
const NOISE_FLOOR = 0.008;
const FULL_SCALE = 0.22;

let ctx = null;
let analyser = null;
let timeData = null;
let freqData = null;
let linkedEl = null;
let sourceNode = null;
let failed = false;
let level = 0;

function clamp01(n) {
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

export function getLipSyncAudioContext() {
  if (ctx) return ctx;
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  try {
    ctx = new Ctx();
  } catch (e) {
    failed = true;
    return null;
  }
  return ctx;
}

export function resumeLipSyncAudio() {
  const context = getLipSyncAudioContext();
  if (!context) return;
  try {
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      context.resume().catch(() => {});
    }
  } catch (e) {
    /* noop */
  }
}

export function hasLipSyncAnalyser() {
  return !!analyser;
}

export function attachLipSync(el) {
  if (!el) return false;
  if (analyser && linkedEl === el) return true;
  if (failed || typeof window === 'undefined') return false;

  const context = getLipSyncAudioContext();
  if (!context) return false;

  try {
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      context.resume().catch(() => {});
    }
    if (context.state !== 'running') return false; // 잠긴 상태로 연결하면 소리가 사라진다
    if (!sourceNode) {
      const node = context.createMediaElementSource(el);
      const an = context.createAnalyser();
      an.fftSize = 1024;
      an.smoothingTimeConstant = 0.55;
      node.connect(an);
      an.connect(context.destination);
      sourceNode = node;
      analyser = an;
      timeData = new Uint8Array(an.fftSize);
      freqData = new Uint8Array(an.frequencyBinCount);
    }
    linkedEl = el;
    return true;
  } catch (e) {
    failed = true;
    return false;
  }
}

export function readLipSyncLevel() {
  if (!analyser || !timeData) return -1;

  analyser.getByteTimeDomainData(timeData);
  let sum = 0;
  for (let i = 0; i < timeData.length; i += 1) {
    const v = (timeData[i] - 128) / 128;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / timeData.length);

  let target = 0;
  if (rms > NOISE_FLOOR) {
    target = clamp01(Math.pow(clamp01((rms - NOISE_FLOOR) / FULL_SCALE), 0.75) * 1.08);
  }

  let jitter = 0;
  if (target > 0.05 && freqData) {
    analyser.getByteFrequencyData(freqData);
    const half = Math.max(2, Math.floor(freqData.length * 0.18));
    let low = 0;
    let high = 0;
    for (let i = 1; i < half; i += 1) low += freqData[i];
    for (let i = half; i < freqData.length; i += 1) high += freqData[i];
    low /= Math.max(1, half - 1);
    high /= Math.max(1, freqData.length - half);
    const bright = clamp01(high / Math.max(1, low * 2.4 + high));
    jitter = (bright - 0.5) * 0.14 * target;
  }

  const smoothed = clamp01(target + jitter);
  const k = smoothed > level ? ATTACK : RELEASE;
  level += (smoothed - level) * k;
  return clamp01(level);
}

export function resetLipSync() {
  level = 0;
}

/** 분석기를 못 쓸 때의 대체 파형 — 사람 말소리처럼 오르내린다. */
export function syntheticLipSyncLevel(t) {
  const time = Number(t) || 0;
  const syllable = 0.42 + 0.34 * Math.sin(time * 9.4) + 0.16 * Math.sin(time * 21.7 + 0.6);
  const phrase = 0.78 + 0.22 * Math.sin(time * 2.3 + 1.1);
  const rest = Math.sin(time * 0.83 + 0.4) > 0.9 ? 0.15 : 1;
  return clamp01(Math.max(0, syllable) * phrase * rest);
}
