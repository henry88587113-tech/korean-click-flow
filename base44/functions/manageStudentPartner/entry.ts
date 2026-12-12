import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 관리자 전용: 파트너 관리(suspend/activate/update_commission).
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const partnerId = typeof body?.partner_id === 'string' ? body.partner_id : '';
    const action = typeof body?.action === 'string' ? body.action : '';
    if (!partnerId) return Response.json({ error: 'partner_id required' }, { status: 400 });

    const partner = await base44.asServiceRole.entities.StudentPartner.get(partnerId);
    if (!partner) return Response.json({ error: 'not_found' }, { status: 404 });

    const now = new Date().toISOString();
    const adminId = String(user.id);

    if (action === 'suspend') {
      const reason = typeof body?.reason === 'string' ? body.reason.slice(0, 500) : '';
      await base44.asServiceRole.entities.StudentPartner.update(partnerId, {
        partner_status: 'suspended',
        suspended_at: now,
        suspended_by: adminId,
        suspend_reason: reason,
      });
      return Response.json({ ok: true, status: 'suspended' });
    }
    if (action === 'activate') {
      await base44.asServiceRole.entities.StudentPartner.update(partnerId, {
        partner_status: 'active',
        suspended_at: null,
        suspended_by: null,
        suspend_reason: '',
      });
      return Response.json({ ok: true, status: 'active' });
    }
    if (action === 'update_commission') {
      const rate = Number(body?.commission_rate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 1000000) {
        return Response.json({ error: 'invalid_commission_rate' }, { status: 400 });
      }
      await base44.asServiceRole.entities.StudentPartner.update(partnerId, { commission_rate: rate });
      return Response.json({ ok: true, commission_rate: rate });
    }
    return Response.json({ error: 'invalid_action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}