/**
 * 이미지 URL 검증 유틸리티.
 * javascript:/data:/file:/http(비보안)/HTML 태그 입력을 차단하고 https 이미지 URL만 허용한다.
 * 실제 로드 가능 여부는 <img> 미리보기 onError로 최종 확인한다(CDN 등 확장자 없는 URL 대응).
 */

const MAX_LEN = 2000;

export function isAllowedImageUrl(url) {
  if (!url || typeof url !== "string") return false;
  const raw = url.trim();
  if (!raw) return false;
  if (/<\s*|javascript:|data:|file:/i.test(raw)) return false;
  if (!/^https:\/\//i.test(raw)) return false;
  if (raw.length > MAX_LEN) return false;
  return true;
}

export function sanitizeImageUrl(url) {
  if (!isAllowedImageUrl(url)) return "";
  return url.trim();
}

export function findDuplicateImageUrls(urls) {
  const seen = new Set();
  const dups = new Set();
  urls.forEach((u) => {
    if (!u) return;
    const key = u.trim();
    if (seen.has(key)) dups.add(key);
    else seen.add(key);
  });
  return dups;
}