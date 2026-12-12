import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { normalizeCountryToIso2 } from '../../shared/countryFlags.ts';

/**
 * 일반 사용자: Student Partner 신청 생성.
 * - 본인 기준 pending/approved 신청이 이미 있으면 중복 방지(409).
 * - 이미 파트너인 경우도 차단.
 * - 이메일/이름은 서버가 auth.me()로 고정(클라이언트 값 신뢰 안 함).
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const motivation = typeof body?.motivation === 'string' ? body.motivation.slice(0, 1000) : '';
    // country_code: 신청자가 폼에서 선택한 값(ISO alpha-2)을 서버가 정규화해 필수 저장(클라이언트 값은 정규화 후 신뢰).
    const rawCountry = typeof body?.country_code === 'string' ? body.country_code : '';
    const rawCountryName = typeof body?.country_name === 'string' ? body.country_name.slice(0, 64) : '';
    // OTHER(기타 국가): 임의 ISO 코드 추측 금지. country_code = "OTHER"로 저장하고 country_name 필수.
    const isOtherCountry = rawCountry.trim().toUpperCase() === 'OTHER';
    const countryCode = isOtherCountry ? 'OTHER' : (normalizeCountryToIso2(rawCountry) || '');
    if (!countryCode) {
      return Response.json({ ok: false, error: 'country_code_required' }, { status: 400 });
    }
    const countryName = rawCountryName;
    if (isOtherCountry && countryName.trim().length < 2) {
      return Response.json({ ok: false, error: 'country_name_required' }, { status: 400 });
    }

    const promotionChannel = typeof body?.promotion_channel === 'string'
      ? body.promotion_channel.trim().slice(0, 64)
      : '';
    const promotionChannelInfo = typeof body?.promotion_channel_info === 'string'
      ? body.promotion_channel_info.trim().slice(0, 500)
      : '';
    const allowedChannels = new Set(['instagram', 'tiktok', 'youtube', 'facebook', 'naver_cafe', 'community', 'other']);
    if (!allowedChannels.has(promotionChannel)) {
      return Response.json({ ok: false, error: 'promotion_channel_required' }, { status: 400 });
    }
    if (promotionChannelInfo.length < 2) {
      return Response.json({ ok: false, error: 'promotion_channel_info_required' }, { status: 400 });
    }

    const existing = await base44.asServiceRole.entities.PartnerApplication.filter(
      { owner_user_id: user.id }, '-created_at', 10, 0, ['id', 'status']
    );
    const list = Array.isArray(existing) ? existing : [];
    const hasOpen = list.some(r => r.status === 'pending' || r.status === 'approved');
    if (hasOpen) return Response.json({ ok: false, error: 'already_applied' }, { status: 409 });

    const partner = await base44.asServiceRole.entities.StudentPartner.filter(
      { owner_user_id: user.id }, '-created_at', 5, 0, ['id']
    );
    if (Array.isArray(partner) && partner.length > 0) {
      return Response.json({ ok: false, error: 'already_partner' }, { status: 409 });
    }

    const now = new Date().toISOString();
    await base44.asServiceRole.entities.PartnerApplication.create({
      owner_user_id: String(user.id),
      applicant_email: String(user.email || ''),
      applicant_name: String(user.full_name || ''),
      country_code: countryCode,
      country_name: countryName,
      promotion_channel: promotionChannel,
      promotion_channel_info: promotionChannelInfo,
      motivation,
      status: 'pending',
      created_at: now,
    });

    return Response.json({ ok: true, status: 'pending' });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}