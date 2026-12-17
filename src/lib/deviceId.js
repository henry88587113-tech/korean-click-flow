/**
 * deviceId.js — 이 기기를 가리키는 고유 ID (문자(비용) 0원 "1기기 1계정" 가입 제한용)
 *
 * 왜 SMS 본인인증 대신 기기 ID 인가
 *  · 성헌님 지시: 문자(SMS) 인증은 건당 비용이 들어간다 → 비용 0원으로 같은 폰의 중복 가입만 막는다.
 *  · localStorage 에 무작위 ID 를 만들어 두고, 가입할 때 그 ID 를 서버(device_signups)에 남긴다.
 *  · 브라우저 저장소를 지우면 우회할 수 있으므로 '강한 본인확인'이 아니라 '무료 중복가입 방지' 장치다.
 *  · 관리자·QA 테스트 기기는 관리자 코드로 잠금을 풀 수 있다(ADMIN_UNLOCK_CODE).
 */

const DEVICE_KEY = 'kcf_device_id_v1';
const BYPASS_KEY = 'kcf_device_limit_bypass_v1';

// 말문클릭 본사 PIN 과 같은 코드 — 관리자·테스트 기기 해제용
export const ADMIN_UNLOCK_CODE = '88587113';

function randomId() {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    /* noop */
  }
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 32; i += 1) out += hex[Math.floor(Math.random() * 16)];
  return out;
}

/** 이 기기의 고유 ID (처음 호출할 때 만들어 저장한다) */
export function getDeviceId() {
  if (typeof window === 'undefined') return 'server';
  try {
    const saved = window.localStorage.getItem(DEVICE_KEY);
    if (saved && saved.length >= 8) return saved;
    const created = randomId();
    window.localStorage.setItem(DEVICE_KEY, created);
    return created;
  } catch {
    // 저장소가 막힌 브라우저(사생활 보호 모드)에서는 세션 단위 ID로 동작한다.
    return randomId();
  }
}

/** 관리자·테스트 기기로 잠금을 푼 상태인가 */
export function isDeviceLimitBypassed() {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(BYPASS_KEY);
    if (!raw) return false;
    const obj = JSON.parse(raw);
    return !!obj?.enabled && obj?.deviceId === getDeviceId();
  } catch {
    return false;
  }
}

/** 관리자 코드 확인 — 맞으면 이 기기의 잠금을 푼다 */
export function unlockDeviceLimit(code) {
  if (String(code || '').trim() !== ADMIN_UNLOCK_CODE) return false;
  try {
    window.localStorage.setItem(BYPASS_KEY, JSON.stringify({ enabled: true, deviceId: getDeviceId(), at: new Date().toISOString() }));
    return true;
  } catch {
    return false;
  }
}

/** 잠금을 다시 건다(테스트 뒤 원복) */
export function relockDeviceLimit() {
  try {
    window.localStorage.removeItem(BYPASS_KEY);
    return true;
  } catch {
    return false;
  }
}
