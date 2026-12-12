import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// 필수 약관 동의 기록 함수.
// 클라이언트는 consent_source만 전달할 수 있고, owner_user_id / agreed_at /
// terms_version / privacy_version은 서버에서만 결정되어 위조할 수 없다.
// 동일 사용자 + 동일 정책 버전의 중복 레코드는 생성하지 않는다(기존 기록 반환).
const TERMS_VERSION = "2026-10-18";
const PRIVACY_VERSION = "2026-10-18";
const ALLOWED_SOURCES = ["email_signup", "google_signup"];

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const source = ALLOWED_SOURCES.includes(body?.consent_source) ? body.consent_source : null;
    if (!source) return Response.json({ error: 'Invalid consent_source' }, { status: 400 });

    // Entity RLS상 일반 사용자는 create 불가 → 서비스 역할로만 생성한다.
    const service = base44.asServiceRole;
    const existing = await service.entities.UserConsent.filter(
      {
        owner_user_id: user.id,
        terms_version: TERMS_VERSION,
        privacy_version: PRIVACY_VERSION,
      },
      { limit: 1 }
    );
    if (existing.items && existing.items.length > 0) {
      return Response.json({ ok: true, duplicate: true, consent: existing.items[0] });
    }

    const created = await service.entities.UserConsent.create({
      owner_user_id: user.id,
      terms_agreed: true,
      privacy_agreed: true,
      terms_version: TERMS_VERSION,
      privacy_version: PRIVACY_VERSION,
      agreed_at: new Date().toISOString(),
      consent_source: source,
      schema_version: 1,
    });
    return Response.json({ ok: true, duplicate: false, consent: created });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}