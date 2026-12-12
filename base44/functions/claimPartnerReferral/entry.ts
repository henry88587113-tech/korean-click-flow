import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { normalizePartnerCode } from '../../shared/partnerUtils.ts';

/**
 * 로그인 사용자: ref 코드로 추천 귀속 생성(평생 1회).
 * - 이미 귀속된 추천이 있으면 멱등 OK 반환(재생성 안 함).
 * - 파트너 코드 검증, 비활성 파트너 차단, 자기 추천 차단.
 * - 성공 시 PartnerReferral 생성 + StudentPartner.total_signups 증가.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const refCode = normalizePartnerCode(body?.ref_code);
    if (!refCode) return Response.json({ ok: false, reason: 'invalid_code_format' });

    const existing = await base44.asServiceRole.entities.PartnerReferral.filter(
      { owner_user_id: user.id }, '-created_at', 5, 0, ['id']
    );
    if (Array.isArray(existing) && existing.length > 0) {
      return Response.json({ ok: true, reason: 'already_referred', idempotent: true });
    }

    const partnerRes = await base44.asServiceRole.entities.StudentPartner.filter(
      { partner_code: refCode }, '-created_at', 5, 0, ['id', 'owner_user_id', 'partner_code', 'partner_status', 'total_signups']
    );
    const partnerList = Array.isArray(partnerRes) ? partnerRes : [];
    if (partnerList.length === 0) return Response.json({ ok: false, reason: 'invalid_code' });
    const partner = partnerList[0];
    if (partner.partner_status !== 'active') return Response.json({ ok: false, reason: 'partner_inactive' });
    if (String(partner.owner_user_id) === String(user.id)) return Response.json({ ok: false, reason: 'self_referral' });

    // 가입 전 클릭 증거 검증(기존 30분 created_date 게이트 대체).
    // 기존 PartnerClickLog 재사용: partner_code + visitor_key 로 해당 방문자의 클릭을 찾고,
    // 그 클릭이 가입(created_date) 이전에 비인증(is_authenticated=false) 상태로 발생했을 때만 귀속 허용.
    // - 비회원 링크 유입 → 가입 → 40분/다음날 claim 도 허용(시간 제한 없음).
    // - 기존회원이 나중에 링크 클릭 → click.created_at > created_date 또는 is_authenticated=true → 차단.
    // - visitor_key 없음/created_date 없음 → fail-closed 차단.
    const visitorKey = typeof body?.visitor_key === 'string' ? body.visitor_key.trim().slice(0, 64) : '';
    const userCreatedMs = user.created_date ? new Date(user.created_date).getTime() : 0;
    let preSignupVerified = false;
    if (visitorKey && userCreatedMs) {
      const clickRes = await base44.asServiceRole.entities.PartnerClickLog.filter(
        { partner_code: refCode, visitor_key: visitorKey }, 'created_at', 10, 0,
        ['id', 'partner_code', 'visitor_key', 'is_authenticated', 'created_at']
      );
      const clicks = Array.isArray(clickRes) ? clickRes : [];
      preSignupVerified = clicks.some((c) =>
        String(c.partner_code) === refCode &&
        String(c.visitor_key) === visitorKey &&
        c.is_authenticated === false &&
        !!c.created_at &&
        new Date(c.created_at).getTime() <= userCreatedMs
      );
    }
    if (!preSignupVerified) {
      return Response.json({ ok: false, reason: 'pre_signup_click_not_verified' });
    }

    const now = new Date().toISOString();
    await base44.asServiceRole.entities.PartnerReferral.create({
      owner_user_id: String(user.id),
      partner_id: String(partner.id),
      partner_user_id: String(partner.owner_user_id),
      partner_code: String(partner.partner_code),
      referral_code_used: refCode,
      locked: true,
      status: 'active',
      signup_at: now,
      created_at: now,
    });

    const nextSignups = Number(partner.total_signups || 0) + 1;
    await base44.asServiceRole.entities.StudentPartner.update(partner.id, { total_signups: nextSignups });

    return Response.json({ ok: true, reason: 'created' });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}