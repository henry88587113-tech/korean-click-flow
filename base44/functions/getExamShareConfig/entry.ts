import { secrets } from 'base44:runtime';

// 시험 공유 설정 — 카카오 JavaScript 키가 등록된 경우에만 값을 내려준다.
// 미등록(빈 값)이면 화면은 URL 복사·기기 기본 공유로 동작한다.
// 카카오 JavaScript 키는 도메인 제한이 걸리는 공개용 키이며, 시크릿(Admin 키)은 절대 내려주지 않는다.
export default async function (req: Request): Promise<Response> {
  if (req.method !== 'POST') {
    return Response.json({ error: 'method_not_allowed' }, { status: 405 });
  }
  let kakaoKey = '';
  try {
    kakaoKey = String(secrets.get('KAKAO_JAVASCRIPT_KEY') || '');
  } catch {
    kakaoKey = '';
  }
  return Response.json({ kakao_javascript_key: kakaoKey, kakao_enabled: Boolean(kakaoKey) });
}