/**
 * 영업사원 추천코드(?ref=) 캡처 — 말문클릭 안에서 어느 화면을 보든 90일간 기억한다.
 * 통합 영업센터(영업사원 전용 링크)가 https://…/korean-click-flow/#/apply?ref=코드 로 보낸다.
 */
const REF_KEY = "malmoon_sales_ref_v1";
const REF_KEEP_MS = 90 * 24 * 60 * 60 * 1000;

function readFromUrl() {
  try {
    const direct = new URLSearchParams(window.location.search).get("ref");
    if (direct) return direct.trim();
    const hash = window.location.hash || "";
    const qi = hash.indexOf("?");
    if (qi >= 0) {
      const fromHash = new URLSearchParams(hash.slice(qi + 1)).get("ref");
      if (fromHash) return fromHash.trim();
    }
  } catch (e) { /* 무시 */ }
  return "";
}

export function captureSalesRef() {
  const code = readFromUrl();
  if (!code) return getSalesRef();
  try {
    localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }));
  } catch (e) { /* 저장 실패해도 진행 */ }
  return code;
}

export function getSalesRef() {
  try {
    const saved = JSON.parse(localStorage.getItem(REF_KEY) || "null");
    if (saved && saved.code && Date.now() - Number(saved.at || 0) < REF_KEEP_MS) return saved.code;
  } catch (e) { /* 무시 */ }
  return "";
}
