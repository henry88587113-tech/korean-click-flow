import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { nextPartnerCode } from '../../shared/partnerUtils.ts';
import { normalizeCountryToIso2 } from '../../shared/countryFlags.ts';

/**
 * 관리자 전용: 파트너 신청 승인/거절.
 * - approve: 고유 partner_code 생성(충돌 재시도) 후 StudentPartner 생성, 신청 상태 approved.
 *   이미 파트너가 존재하면 신청만 approved 처리.
 * - reject: 신청 상태 rejected + 거절 사유.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const applicationId = typeof body?.application_id === 'string' ? body.application_id : '';
    const action = typeof body?.action === 'string' ? body.action : '';
    const note = typeof body?.review_note === 'string' ? body.review_note.slice(0, 1000) : '';
    if (!applicationId || (action !== 'approve' && action !== 'reject')) {
      return Response.json({ error: 'invalid_params' }, { status: 400 });
    }

    const app = await base44.asServiceRole.entities.PartnerApplication.get(applicationId);
    if (!app) return Response.json({ error: 'not_found' }, { status: 404 });
    if (app.status !== 'pending') return Response.json({ ok: false, error: 'already_reviewed' }, { status: 409 });

    const now = new Date().toISOString();
    const reviewedBy = String(user.id);
    const reviewedByName = String(user.full_name || user.email || '');

    if (action === 'reject') {
      await base44.asServiceRole.entities.PartnerApplication.update(applicationId, {
        status: 'rejected',
        reviewed_by: reviewedBy,
        reviewed_by_name: reviewedByName,
        reviewed_at: now,
        review_note: note,
      });
      return Response.json({ ok: true, status: 'rejected' });
    }

    // approve
    const existingPartner = await base44.asServiceRole.entities.StudentPartner.filter(
      { owner_user_id: app.owner_user_id }, '-created_at', 5, 0, ['id']
    );
    if (Array.isArray(existingPartner) && existingPartner.length > 0) {
      await base44.asServiceRole.entities.PartnerApplication.update(applicationId, {
        status: 'approved',
        reviewed_by: reviewedBy,
        reviewed_by_name: reviewedByName,
        reviewed_at: now,
        review_note: note || '이미 파트너 존재',
      });
      return Response.json({ ok: true, status: 'approved', partner_id: existingPartner[0].id, partner_code: '' });
    }

    // country_code: 신청 스냅샷을 정규화. 유효한 ISO alpha-2가 아니면 파트너 생성/승인 차단(XX fallback 폐지).
    // OTHER(기타 국가)은 자동 파트너 코드 생성/자동 승인 대상이 아님 → 관리자 확인 대상.
    if (app.country_code === 'OTHER') {
      return Response.json({ ok: false, error: 'other_country_requires_manual' }, { status: 422 });
    }
    const appCountryCode = normalizeCountryToIso2(app.country_code) || '';
    if (!appCountryCode) {
      return Response.json({ ok: false, error: 'country_code_required' }, { status: 422 });
    }
    if (appCountryCode === 'XX') {
      return Response.json({ ok: false, error: 'country_code_required' }, { status: 422 });
    }
    const prefix = appCountryCode;
    const existingCodesRes = await base44.asServiceRole.entities.StudentPartner.filter(
      {}, '-created_at', 500, 0, ['partner_code']
    );
    const existingCodes = (Array.isArray(existingCodesRes) ? existingCodesRes : []).map(r => String(r.partner_code || ''));
    let partnerCode = '';
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = nextPartnerCode(prefix, existingCodes);
      const dup = await base44.asServiceRole.entities.StudentPartner.filter(
        { partner_code: candidate }, '-created_at', 1, 0, ['id']
      );
      if (!Array.isArray(dup) || dup.length === 0) { partnerCode = candidate; break; }
      existingCodes.push(candidate);
    }
    if (!partnerCode) return Response.json({ error: 'code_generation_failed' }, { status: 500 });

    const created = await base44.asServiceRole.entities.StudentPartner.create({
      owner_user_id: String(app.owner_user_id),
      partner_code: partnerCode,
      partner_status: 'active',
      country_code: appCountryCode,
      country_name: app.country_name || '',
      application_id: applicationId,
      approved_by: reviewedBy,
      approved_at: now,
      total_clicks: 0,
      total_signups: 0,
      commission_rate: 5000,
      created_at: now,
    });

    await base44.asServiceRole.entities.PartnerApplication.update(applicationId, {
      status: 'approved',
      reviewed_by: reviewedBy,
      reviewed_by_name: reviewedByName,
      reviewed_at: now,
      review_note: note,
    });

    return Response.json({ ok: true, status: 'approved', partner_id: created.id, partner_code: partnerCode });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}