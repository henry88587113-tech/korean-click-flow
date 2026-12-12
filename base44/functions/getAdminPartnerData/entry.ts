import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 관리자 전용: Student Partner 관리 데이터 통합 조회.
 * - tab=applications: 신청 목록(status 필터)
 * - tab=partners: 파트너 목록 + Premium 전환/예상 수익 포함 DTO
 * - tab=referrals: 추천 귀속 전체 목록
 * - tab=country_stats: 국가별 파트너/클릭/가입 집계
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const tab = typeof body?.tab === 'string' ? body.tab : 'applications';

    if (tab === 'applications') {
      const status = typeof body?.status === 'string' ? body.status : 'pending';
      const filter: any = {};
      if (status !== 'all') filter.status = status;
      const apps = await base44.asServiceRole.entities.PartnerApplication.filter(filter, '-created_at', 100, 0);
      return Response.json({ ok: true, tab, applications: Array.isArray(apps) ? apps : [] });
    }

    if (tab === 'partners') {
      const partners = await base44.asServiceRole.entities.StudentPartner.filter({}, '-created_at', 200, 0);
      const partnerList = Array.isArray(partners) ? partners : [];
      // 파트너명 표시용: 승인된 신청서를 한 번에 조회해 application_id 기반 매핑(기존 로직 변경 없음)
      const appsRes = await base44.asServiceRole.entities.PartnerApplication.filter({ status: 'approved' }, '-created_at', 500, 0, ['id', 'applicant_name', 'applicant_email']);
      const appMap: Record<string, any> = {};
      for (const a of (Array.isArray(appsRes) ? appsRes : [])) { appMap[String(a.id)] = a; }
      const dtos = [];
      for (const p of partnerList) {
        const refs = await base44.asServiceRole.entities.PartnerReferral.filter(
          { partner_user_id: p.owner_user_id }, '-created_at', 500, 0, ['owner_user_id']
        );
        const refList = Array.isArray(refs) ? refs : [];
        let premiumCount = 0;
        for (const r of refList) {
          try {
            const st = await base44.asServiceRole.entities.UserAccountStatus.filter(
              { owner_user_id: r.owner_user_id }, '-created_date', 1, 0, ['premium_status', 'premium_expires_at']
            );
            const sList = Array.isArray(st) ? st : [];
            if (sList.length > 0 && sList[0].premium_status === 'premium') {
              const exp = sList[0].premium_expires_at;
              if (!exp || new Date(exp).getTime() > Date.now()) premiumCount++;
            }
          } catch {}
        }
        const appRef = p.application_id ? appMap[String(p.application_id)] : null;
        dtos.push({
          id: p.id,
          owner_user_id: p.owner_user_id,
          partner_code: p.partner_code,
          partner_status: p.partner_status,
          country_code: p.country_code || '',
          country_name: p.country_name || '',
          applicant_name: appRef?.applicant_name || '',
          applicant_email: appRef?.applicant_email || '',
          approved_at: p.approved_at,
          total_clicks: Number(p.total_clicks || 0),
          total_signups: Number(p.total_signups || 0),
          real_referral_count: refList.length,
          premium_conversions: premiumCount,
          commission_rate: Number(p.commission_rate || 0),
          estimated_earnings: premiumCount * Number(p.commission_rate || 0),
        });
      }
      return Response.json({ ok: true, tab, partners: dtos });
    }

    if (tab === 'referrals') {
      const referrals = await base44.asServiceRole.entities.PartnerReferral.filter({}, '-created_at', 200, 0);
      return Response.json({ ok: true, tab, referrals: Array.isArray(referrals) ? referrals : [] });
    }

    if (tab === 'country_stats') {
      const partners = await base44.asServiceRole.entities.StudentPartner.filter(
        {}, '-created_at', 500, 0, ['country_code', 'country_name', 'total_clicks', 'total_signups']
      );
      const partnerList = Array.isArray(partners) ? partners : [];
      const map: Record<string, any> = {};
      for (const p of partnerList) {
        const key = p.country_code || 'unknown';
        if (!map[key]) map[key] = { country_code: key, country_name: p.country_name || '', partners: 0, clicks: 0, signups: 0 };
        map[key].partners += 1;
        map[key].clicks += Number(p.total_clicks || 0);
        map[key].signups += Number(p.total_signups || 0);
      }
      const stats = Object.values(map).sort((a: any, b: any) => b.partners - a.partners);
      return Response.json({ ok: true, tab, country_stats: stats });
    }

    if (tab === 'referral_members') {
      const partnerId = typeof body?.partner_id === 'string' ? body.partner_id.trim() : '';
      const rfilter: any = {};
      if (partnerId) rfilter.partner_id = partnerId;
      const referrals = await base44.asServiceRole.entities.PartnerReferral.filter(rfilter, '-signup_at', 500, 0);
      const refList = Array.isArray(referrals) ? referrals : [];

      const referredUserIds = Array.from(new Set(refList.map((r: any) => String(r.owner_user_id || '')).filter(Boolean)));
      const partnerIds = Array.from(new Set(refList.map((r: any) => String(r.partner_id || '')).filter(Boolean)));

      const usersMap: Record<string, any> = {};
      if (referredUserIds.length > 0) {
        const usersRes = await base44.asServiceRole.entities.User.filter({ id: { $in: referredUserIds } }, '-created_date', 500, 0, ['id', 'email', 'full_name']);
        for (const u of (Array.isArray(usersRes) ? usersRes : [])) usersMap[String(u.id)] = u;
      }
      const statusMap: Record<string, any> = {};
      if (referredUserIds.length > 0) {
        const stRes = await base44.asServiceRole.entities.UserAccountStatus.filter({ owner_user_id: { $in: referredUserIds } }, '-created_date', 500, 0, ['owner_user_id', 'premium_status', 'premium_expires_at']);
        for (const s of (Array.isArray(stRes) ? stRes : [])) statusMap[String(s.owner_user_id)] = s;
      }
      const partnerMap: Record<string, any> = {};
      if (partnerIds.length > 0) {
        const pRes = await base44.asServiceRole.entities.StudentPartner.filter({ id: { $in: partnerIds } }, '-created_at', 500, 0, ['id', 'partner_code', 'country_name', 'country_code', 'owner_user_id', 'application_id']);
        for (const p of (Array.isArray(pRes) ? pRes : [])) partnerMap[String(p.id)] = p;
      }
      const appIds = Array.from(new Set(Object.values(partnerMap).map((p: any) => p.application_id).filter(Boolean)));
      const appMap: Record<string, any> = {};
      if (appIds.length > 0) {
        const aRes = await base44.asServiceRole.entities.PartnerApplication.filter({ id: { $in: appIds } }, '-created_at', 500, 0, ['id', 'applicant_name']);
        for (const a of (Array.isArray(aRes) ? aRes : [])) appMap[String(a.id)] = a;
      }

      const nowMs = Date.now();
      const dtos = refList.map((r: any) => {
        const uid = String(r.owner_user_id || '');
        const u = usersMap[uid];
        const email = u?.email || '';
        const fullName = u?.full_name || '';
        const referredName = fullName || (email ? email.split('@')[0] : '알 수 없음');
        const st = statusMap[uid];
        let premiumLabel = 'Free';
        let isPremiumActive = false;
        if (st) {
          const ps = st.premium_status;
          if (ps === 'premium') {
            const exp = st.premium_expires_at;
            if (!exp || new Date(exp).getTime() > nowMs) { premiumLabel = 'Premium'; isPremiumActive = true; }
            else premiumLabel = '만료';
          } else if (ps === 'expired') premiumLabel = '만료';
        }
        const p = partnerMap[String(r.partner_id || '')];
        const appRef = p?.application_id ? appMap[String(p.application_id)] : null;
        const partnerName = appRef?.applicant_name || (p?.partner_code || '');
        return {
          id: r.id,
          referred_user_name: referredName,
          referred_user_email: email || '—',
          partner_name: partnerName,
          partner_code: r.partner_code || '',
          country: p?.country_name || p?.country_code || '—',
          signup_at: r.signup_at,
          member_status: isPremiumActive ? '유료회원' : '무료회원',
          premium_status_label: premiumLabel,
          referral_status: r.status,
          locked: r.locked,
          owner_user_id: uid,
        };
      });
      return Response.json({ ok: true, tab, referral_members: dtos });
    }

    return Response.json({ error: 'invalid_tab' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}