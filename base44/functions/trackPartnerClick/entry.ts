import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { normalizePartnerCode } from '../../shared/partnerUtils.ts';

/**
 * 추천 링크 클릭 수 증가(인증 불필요, 방문자).
 * - ref 코드 검증 후 활성 파트너의 total_clicks +1.
 * - 서버측 중복 집계 방지: partner_id + visitor_key + 24시간 버킷.
 *   동일 브라우저(visitor_key)가 24시간 내 같은 파트너 링크를 반복 클릭해도 1회만 집계.
 *   개인정보 원문 IP 미저장, 비식별 hash/token만 사용.
 */
function hashStr(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const refCode = normalizePartnerCode(body?.ref_code);
    if (!refCode) return Response.json({ ok: false, reason: 'invalid_code_format' });

    const partnerRes = await base44.asServiceRole.entities.StudentPartner.filter(
      { partner_code: refCode }, '-created_at', 1, 0, ['id', 'owner_user_id', 'partner_status', 'total_clicks']
    );
    const partnerList = Array.isArray(partnerRes) ? partnerRes : [];
    if (partnerList.length === 0) return Response.json({ ok: false, reason: 'invalid_code' });
    const partner = partnerList[0];
    if (partner.partner_status !== 'active') return Response.json({ ok: false, reason: 'partner_inactive' });

    // 서버측 dedup 키: 클라이언트 visitor_token 우선, 없으면 UA 해시 fallback(비식별).
    const clientKey = typeof body?.visitor_key === 'string' ? body.visitor_key.slice(0, 64) : '';
    const uaKey = hashStr(req.headers.get('user-agent') || '').slice(0, 64);
    const visitorKey = clientKey || uaKey;
    if (visitorKey) {
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const recent = await base44.asServiceRole.entities.PartnerClickLog.filter(
        { partner_id: String(partner.id), visitor_key: visitorKey, created_at: { $gte: cutoff } },
        '-created_at', 1, 0, ['id']
      );
      if (Array.isArray(recent) && recent.length > 0) {
        return Response.json({ ok: true, deduped: true });
      }
    }

    const next = Number(partner.total_clicks || 0) + 1;
    await base44.asServiceRole.entities.StudentPartner.update(partner.id, { total_clicks: next });

    const isAuth = !!body?.is_authenticated;
    const now = new Date().toISOString();
    await base44.asServiceRole.entities.PartnerClickLog.create({
      partner_id: String(partner.id),
      partner_code: refCode,
      partner_user_id: String(partner.owner_user_id),
      ref_code: refCode,
      visitor_key: visitorKey,
      is_authenticated: isAuth,
      created_at: now,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}