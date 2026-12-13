/**
 * hqAuth.js — 본사 접속 번호(PIN)와 가맹점 코드 로그인
 *
 * · 본사 PIN '88587113' 은 코드에 평문으로 두지 않고 SHA-256 해시만 비교한다.
 * · 관리자(henry88587113@gmail.com 등)로 로그인한 경우에는 PIN 없이 들어갈 수 있다.
 * · 세션은 이 브라우저에만 남고(12시간), 화면의 '나가기'로 즉시 지울 수 있다.
 */
import { HQ_SESSION_KEY, HQ_SESSION_HOURS, ACADEMY_SESSION_KEY } from './constants';

/** '88587113' 의 SHA-256 — 입력값의 해시만 대조한다. */
const HQ_PIN_SHA256 = 'c5a8342a0d74f2761e15d3498931aa4b54430b5efbdb3fce4ad257015fbadbc6';
export const HQ_PIN_LENGTH = 8;

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** WebCrypto 가 없는 환경(http 배포 등)을 위한 최소 SHA-256 */
function sha256Fallback(text) {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const withPad = new Uint8Array((((bytes.length + 9) >> 6) + 1) << 6);
  withPad.set(bytes);
  withPad[bytes.length] = 0x80;
  const view = new DataView(withPad.buffer);
  view.setUint32(withPad.length - 4, bitLen >>> 0);
  view.setUint32(withPad.length - 8, Math.floor(bitLen / 0x100000000));

  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let i = 0; i < withPad.length; i += 64) {
    const W = new Array(64);
    for (let t = 0; t < 16; t += 1) W[t] = view.getUint32(i + t * 4);
    for (let t = 16; t < 64; t += 1) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[t] + W[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }
  return H.map((x) => x.toString(16).padStart(8, '0')).join('');
}

export async function sha256Hex(text) {
  const value = String(text ?? '');
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
      return toHex(buf);
    }
  } catch (e) {
    /* 아래 fallback 사용 */
  }
  return sha256Fallback(value);
}

/** 입력한 PIN 이 본사 접속 번호인지 확인 */
export async function verifyHqPin(input) {
  const pin = String(input ?? '').replace(/\D/g, '');
  if (pin.length !== HQ_PIN_LENGTH) return false;
  return (await sha256Hex(pin)) === HQ_PIN_SHA256;
}

/* ───────────────────────────── 본사 세션 ───────────────────────────── */

export function openHqSession(by = 'pin') {
  try {
    localStorage.setItem(HQ_SESSION_KEY, JSON.stringify({ at: Date.now(), by }));
    return true;
  } catch (e) {
    return false;
  }
}

export function readHqSession() {
  try {
    const raw = localStorage.getItem(HQ_SESSION_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.at) return null;
    if (Date.now() - Number(data.at) > HQ_SESSION_HOURS * 3600 * 1000) return null;
    return data;
  } catch (e) {
    return null;
  }
}

export function closeHqSession() {
  try {
    localStorage.removeItem(HQ_SESSION_KEY);
  } catch (e) {
    /* 무시 */
  }
}

/* ───────────────────────────── 가맹점 세션 ───────────────────────────── */

export function normalizeCode(input) {
  const raw = String(input ?? '').trim().toUpperCase().replace(/\s+/g, '');
  if (!raw) return '';
  if (/^\d{1,3}$/.test(raw)) return `KMC-${raw.padStart(3, '0')}`;
  const m = /^KMC-?(\d{1,4})$/.exec(raw);
  if (m) return `KMC-${m[1].padStart(3, '0')}`;
  return raw;
}

export function readAcademySession() {
  try {
    const raw = localStorage.getItem(ACADEMY_SESSION_KEY);
    if (!raw) return '';
    const data = JSON.parse(raw);
    return data?.code || '';
  } catch (e) {
    return '';
  }
}

export function openAcademySession(code) {
  try {
    localStorage.setItem(ACADEMY_SESSION_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch (e) {
    /* 저장 실패 시 이번 화면에서만 사용 */
  }
}

export function closeAcademySession() {
  try {
    localStorage.removeItem(ACADEMY_SESSION_KEY);
  } catch (e) {
    /* 무시 */
  }
}
