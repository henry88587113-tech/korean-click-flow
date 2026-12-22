/**
 * fromTag.js — ?from= / ?ref= 유입 꼬리표 (90일 기억)
 *
 * QR·링크 주소에 붙인 `?from=qr_yt` 같은 꼬리표를 읽어 localStorage 에 90일 기억하고,
 * 방문(site_visits) · 실시간 활동(live_activity) · 앱 설치(app_installs) 문서에 `from` 필드로 함께 남긴다.
 *  · 값은 영문·숫자·-·_ 만 남기고 소문자로 맞춘 뒤 최대 40자로 자른다. 예) qr_yt, ig_reels, wadiz_qr
 *  · 사이트마다 따로 기억한다(같은 github.io 주소를 쓰는 다른 사이트의 꼬리표가 섞이지 않게).
 *  · `?from=` 이 없으면 `?ref=` 를 같은 규칙으로 읽는다. 해시 라우팅(#/route?from=…)도 인식한다.
 *  · 저장소가 막힌 브라우저에서도 오류 없이 이번 주소의 꼬리표만 임시로 쓴다.
 *  · QA·로봇 제외(?me=1 등)는 각 카운터의 isAutomatedOrExcluded 가 그대로 담당한다 —
 *    제외 대상이면 이 파일을 불러도 문서를 보내지 않는다.
 */

const FROM_KEY = 'bmn_from_v1_';
const FROM_KEEP_MS = 90 * 24 * 60 * 60 * 1000; // 90일

const memoryFrom = {};

/** 꼬리표 정리 — 영문·숫자·-·_ 만 남기고 소문자, 최대 40자 */
export function sanitizeFrom(v) {
  return String(v == null ? '' : v)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40);
}

/** 지금 주소의 ?from= (없으면 ?ref=) 꼬리표 — 쿼리와 해시 라우팅(#/route?from=…) 둘 다 */
export function readFromUrl() {
  try {
    const sp = new URLSearchParams(location.search || '');
    let v = sp.get('from') || sp.get('ref') || '';
    const hash = location.hash || '';
    const qi = hash.indexOf('?');
    if (!v && qi >= 0) {
      const hs = new URLSearchParams(hash.slice(qi + 1));
      v = hs.get('from') || hs.get('ref') || '';
    }
    return sanitizeFrom(v);
  } catch (e) {
    return '';
  }
}

/** 이 사이트에 대해 90일 안에 기억한 꼬리표 (없으면 '') */
export function getFrom(site) {
  const key = FROM_KEY + (site || 'common');
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && saved.v && Date.now() - Number(saved.at || 0) < FROM_KEEP_MS) return sanitizeFrom(saved.v);
  } catch (e) {
    /* 무시 */
  }
  const mem = memoryFrom[key];
  if (mem && Date.now() - mem.at < FROM_KEEP_MS) return mem.v;
  return '';
}

/**
 * 지금 주소의 꼬리표를 읽어 90일 기억하고 그 값을 돌려준다.
 * 지금 주소에 없으면 기억해 둔 꼬리표를 돌려준다.
 */
export function captureFrom(site) {
  const key = FROM_KEY + (site || 'common');
  const v = readFromUrl();
  if (!v) return getFrom(site);
  const at = Date.now();
  memoryFrom[key] = { v, at };
  try {
    localStorage.setItem(key, JSON.stringify({ v, at }));
  } catch (e) {
    /* 무시 */
  }
  return v;
}
