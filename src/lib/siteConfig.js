/**
 * 말문클릭 외부 공개 사이트 공식 도메인(중앙 설정).
 * 외부 사용자에게 공유되는 모든 URL(설문 링크 등)은 이 origin을 기준으로 생성한다.
 * window.location.origin 은 Base44 Editor/Preview/기본 앱 주소일 수 있으므로
 * 외부 공유 링크 생성에는 사용하지 않는다.
 */
export const PUBLIC_SITE_ORIGIN = "https://malmoonclick.com";

/** 설문 외부 공유 URL 생성 */
export function buildSurveyShareUrl(slug) {
  return `${PUBLIC_SITE_ORIGIN}/survey?slug=${encodeURIComponent(slug)}`;
}