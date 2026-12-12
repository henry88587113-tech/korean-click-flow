import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 관리자 전용: 추천 귀속 변경(평생 귀속의 예외 처리).
 * - referral을 다른 파트너(new_partner_id)로 귀속 변경.
 * - status=reassigned, 변경 일시/관리자/사유 기록.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const referralId = typeof body?.referral_id === 'string' ? body.referral_id : '';
    const newPartnerId = typeof body?.new_partner_id === 'string' ? body.new_partner_id : '';
    const reason = typeof body?.reason === 'string' ? body.reason.slice(0, 500) : '';
    if (!referralId || !newPartnerId) {
      return Response.json({ error: 'referral_id and new_partner_id required' }, { status: 400 });
    }

    const referral = await base44.asServiceRole.entities.PartnerReferral.get(referralId);
    if (!referral) return Response.json({ error: 'referral_not_found' }, { status: 404 });

    const newPartner = await base44.asServiceRole.entities.StudentPartner.get(newPartnerId);
    if (!newPartner) return Response.json({ error: 'partner_not_found' }, { status: 404 });

    const previousPartnerId = String(referral.partner_id || '');
    const previousPartnerCode = String(referral.partner_code || '');
    const targetUserId = String(referral.owner_user_id || '');

    const now = new Date().toISOString();
    await base44.asServiceRole.entities.PartnerReferral.update(referralId, {
      partner_id: String(newPartner.id),
      partner_user_id: String(newPartner.owner_user_id),
      partner_code: String(newPartner.partner_code),
      status: 'reassigned',
      reassigned_at: now,
      reassigned_by: String(user.id),
      reassign_reason: reason,
    });

    // 감사로그: 기존 파트너 정보가 사라지지 않도록 변경 전후를 append-only로 보존.
    await base44.asServiceRole.entities.PartnerReassignAudit.create({
      referral_id: referralId,
      target_user_id: targetUserId,
      previous_partner_id: previousPartnerId,
      previous_partner_code: previousPartnerCode,
      new_partner_id: String(newPartner.id),
      new_partner_code: String(newPartner.partner_code),
      changed_by_admin_id: String(user.id),
      changed_by_admin_name: String(user.full_name || user.email || ''),
      reason,
      changed_at: now,
    });

    return Response.json({ ok: true, status: 'reassigned' });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}