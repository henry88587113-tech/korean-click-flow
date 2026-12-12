import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 파트너 본인 대시보드 데이터.
 * - 클릭 통계: PartnerClickLog 기반 오늘/이번달/누적(clicks_total은 StudentPartner.total_clicks).
 * - 회원 통계: PartnerReferral + UserAccountStatus 기반 무료/유료 회원 수.
 * - 수익은 Phase 1 미제공(프론트엔드에서 Coming Soon 표시).
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const partnerRes = await base44.asServiceRole.entities.StudentPartner.filter(
      { owner_user_id: user.id }, '-created_at', 5, 0
    );
    const partnerList = Array.isArray(partnerRes) ? partnerRes : [];
    if (partnerList.length === 0) return Response.json({ ok: true, is_partner: false });
    const partner = partnerList[0];

    const referralsRes = await base44.asServiceRole.entities.PartnerReferral.filter(
      { partner_user_id: user.id }, '-created_at', 200, 0
    );
    const referrals = Array.isArray(referralsRes) ? referralsRes : [];

    const refUserIds = Array.from(new Set(referrals.map((r: any) => String(r.owner_user_id || '')).filter(Boolean)));
    const refUsersMap: Record<string, any> = {};
    if (refUserIds.length > 0) {
      const uRes = await base44.asServiceRole.entities.User.filter({ id: { $in: refUserIds } }, '-created_date', 500, 0, ['id', 'email', 'full_name']);
      for (const u of (Array.isArray(uRes) ? uRes : [])) refUsersMap[String(u.id)] = u;
    }

    let paidCount = 0;
    const referralDtos = [];
    for (const r of referrals) {
      let premiumStatus = 'free';
      try {
        const statusRes = await base44.asServiceRole.entities.UserAccountStatus.filter(
          { owner_user_id: r.owner_user_id }, '-created_date', 1, 0, ['premium_status', 'premium_expires_at']
        );
        const sList = Array.isArray(statusRes) ? statusRes : [];
        if (sList.length > 0) {
          const ps = sList[0].premium_status;
          if (ps === 'premium') {
            const exp = sList[0].premium_expires_at;
            if (!exp || new Date(exp).getTime() > Date.now()) { premiumStatus = 'premium'; }
            else premiumStatus = 'expired';
          } else if (ps === 'expired') premiumStatus = 'expired';
        }
      } catch {}
      if (premiumStatus === 'premium') paidCount++;
      const u = refUsersMap[String(r.owner_user_id || '')];
      const rEmail = u?.email || '';
      const rFullName = u?.full_name || '';
      const referredName = rFullName || (rEmail ? rEmail.split('@')[0] : '—');
      referralDtos.push({ referred_user_name: referredName, referred_user_email: rEmail || '—', signup_at: r.signup_at, status: r.status, premium_status: premiumStatus });
    }

    // 클릭 통계 (PartnerClickLog 기준, created_at ISO 범위 조회)
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(); startOfMonth.setDate(1); startOfMonth.setHours(0, 0, 0, 0);
    const todayQ = await base44.asServiceRole.entities.PartnerClickLog.filter(
      { partner_user_id: user.id, created_at: { $gte: startOfToday.toISOString() } }, '-created_at', 10000, 0, ['id']
    );
    const monthQ = await base44.asServiceRole.entities.PartnerClickLog.filter(
      { partner_user_id: user.id, created_at: { $gte: startOfMonth.toISOString() } }, '-created_at', 10000, 0, ['id']
    );
    const clicksToday = Array.isArray(todayQ) ? todayQ.length : 0;
    const clicksMonth = Array.isArray(monthQ) ? monthQ.length : 0;
    const clicksTotal = Number(partner.total_clicks || 0);

    return Response.json({
      ok: true,
      is_partner: true,
      partner: {
        partner_code: String(partner.partner_code),
        partner_status: String(partner.partner_status),
        approved_at: partner.approved_at,
        country_code: partner.country_code || '',
        country_name: partner.country_name || '',
      },
      stats: {
        clicks_today: clicksToday,
        clicks_month: clicksMonth,
        clicks_total: clicksTotal,
        signups: Number(partner.total_signups || 0),
        free_members: referrals.length - paidCount,
        paid_members: paidCount,
      },
      referrals: referralDtos,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}