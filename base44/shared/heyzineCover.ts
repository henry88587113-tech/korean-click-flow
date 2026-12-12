/**
 * Heyzine 공식 oEmbed 엔드포인트에서 flipbook 대표 이미지(thumbnail_url)를 가져오는 helper.
 * 공식 문서(https://heyzine.com/developers): GET /api1/oembed?url=<flipbook>&format=json
 * 실패 시 항상 빈 문자열을 반환하며, 호출부는 등록/수정을 실패시키지 않는다.
 */

const HEYZINE_HOSTS = new Set(["heyzine.com", "www.heyzine.com"]);

export function isHeyzineFlipbookUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (!HEYZINE_HOSTS.has(parsed.hostname)) return false;
    return parsed.pathname.startsWith("/flip-book/") && parsed.pathname.length > "/flip-book/".length;
  } catch {
    return false;
  }
}

export function buildHeyzineOembedUrl(embedUrl: string): string {
  return `https://heyzine.com/api1/oembed?url=${encodeURIComponent(embedUrl)}&format=json`;
}

export async function fetchHeyzineCoverImage(embedUrl: string, timeoutMs = 8000): Promise<string> {
  if (!isHeyzineFlipbookUrl(embedUrl)) return "";
  try {
    const resp = await fetch(buildHeyzineOembedUrl(embedUrl), { signal: AbortSignal.timeout(timeoutMs) });
    if (!resp.ok) return "";
    const json: any = await resp.json();
    const thumb = typeof json?.thumbnail_url === "string" ? json.thumbnail_url : "";
    return /^https:\/\//.test(thumb) ? thumb : "";
  } catch {
    return "";
  }
}