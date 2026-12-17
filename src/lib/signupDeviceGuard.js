/**
 * signupDeviceGuard.js — 문자 비용 0원 "1기기 1계정" 가입 제한
 *
 * 성헌님 지시(2026-12-17): "문자(SMS) 비용 0원으로, 이메일 1계정 + 같은 폰(기기)에서 추가 가입 차단.
 *                          전부 가입해야 함 (단, 관리자/테스트 기기 예외)"
 *
 * 동작
 *  1) 가입 직전  : 이 기기 ID 로 이미 가입한 계정이 있는지 device_signups 에서 본다 → 있으면 가입 중단
 *  2) 가입 성공後: device_signups 에 { device_id, user_id, email_masked } 1건을 남긴다
 *  3) 관리자/QA  : 관리자 코드로 이 기기의 잠금을 풀면 그 기기에서는 여러 계정을 만들 수 있다
 *
 * 안전장치
 *  · Firestore 를 읽지 못하는 상황(규칙·네트워크)에서는 가입을 막지 않는다(정상 가입자 피해 방지).
 *  · 이메일은 그대로 저장하지 않고 가린 형태(a***@d***.com)만 남긴다.
 */
import { collection, getDocs, addDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { getDeviceId, isDeviceLimitBypassed } from '@/lib/deviceId';

const COLLECTION = 'device_signups';

function maskEmail(email) {
  const [id, domain] = String(email || '').split('@');
  if (!domain) return '';
  const head = id.slice(0, 1);
  return `${head}${'*'.repeat(Math.max(2, id.length - 1))}@${domain.slice(0, 1)}***`;
}

/**
 * 이 기기에서 새 계정을 만들 수 있는지 확인.
 * @returns {Promise<{allowed:boolean, reason?:string, message?:string, bypassed?:boolean}>}
 */
export async function checkDeviceSignupAllowed({ email = '' } = {}) {
  if (isDeviceLimitBypassed()) return { allowed: true, bypassed: true };
  const deviceId = getDeviceId();
  let rows = [];
  try {
    const snap = await getDocs(collection(db, COLLECTION));
    rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    // 읽기 실패 → 막지 않는다(정상 사용자가 가입하지 못하는 피해가 더 크다).
    return { allowed: true, reason: 'unverified' };
  }
  const hit = rows.find((r) => r && r.device_id === deviceId && r.status !== 'deleted');
  if (!hit) return { allowed: true };
  return {
    allowed: false,
    reason: 'device_already_used',
    message:
      '이 기기에서는 이미 계정을 만들었어요. 같은 폰으로는 1개 계정만 가입할 수 있습니다.\n' +
      '기존 계정으로 로그인해 주세요. (관리자·테스트 기기는 로그인 화면 아래 "관리자·테스트 기기 해제"에서 코드를 입력하세요.)',
    existingEmail: hit.email_masked || '',
  };
}

/** 가입 성공 뒤 이 기기에 계정이 생겼다고 기록한다. */
export async function recordDeviceSignup({ email = '', userId = '', channel = 'email' } = {}) {
  try {
    await addDoc(collection(db, COLLECTION), {
      device_id: getDeviceId(),
      user_id: userId || '',
      email_masked: maskEmail(email),
      channel,
      status: 'active',
      created_at: new Date().toISOString(),
    });
    return { ok: true };
  } catch (e) {
    // 기록 실패해도 가입 자체는 유지한다(다음 로그인 때 다시 시도).
    return { ok: false, error: e?.message || 'write_failed' };
  }
}

/** 구글 가입도 같은 기기에서 이미 계정을 만든 적이 있으면 막는다(로그인은 그대로 허용). */
export async function checkDeviceSignupAllowedForGoogle() {
  return checkDeviceSignupAllowed({});
}
