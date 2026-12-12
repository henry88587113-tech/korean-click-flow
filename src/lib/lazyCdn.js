/**
 * lazyCdn.js — 무거운 라이브러리를 필요할 때 CDN ESM 으로 가져온다.
 *
 * GitHub Pages 정적 빌드에서 번들 크기·빌드 메모리를 줄이기 위해
 * PDF 내보내기(jsPDF), 엑셀 내보내기(SHEETJS) 같은 관리자·결과물 기능만
 * 클릭 시점에 불러온다. 네트워크가 없으면 안내 문구와 함께 실패한다.
 */
const cache = new Map();

export async function loadEsm(url) {
  if (cache.has(url)) return cache.get(url);
  const promise = import(/* @vite-ignore */ url);
  cache.set(url, promise);
  try {
    return await promise;
  } catch (err) {
    cache.delete(url);
    throw new Error('외부 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');
  }
}

export const CDN = {
  jsPDF: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm',
};

export async function loadJsPDF() {
  const mod = await loadEsm(CDN.jsPDF);
  return mod.default || mod.jsPDF || mod;
}

export async function loadXLSX() {
  return loadEsm(CDN.xlsx);
}
