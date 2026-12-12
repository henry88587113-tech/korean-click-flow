import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 서버 권위 가격 데이터 조회 (결제 금액 보안).
 * 클라이언트가 가격을 조작할 수 없도록 country_code → tier → plan → server price 순서로
 * 서버에서 재계산한 가격만 반환한다.
 * 인증 불필요 (비가입자도 가격 확인 가능). country_code는 클라이언트에서 전달.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);

    const body = await req.json().catch(() => ({}));
    const countryCode = typeof body?.country_code === 'string' ? body.country_code.trim().toUpperCase() : '';

    // 1. 국가 → 가격 그룹 매핑 조회
    let tierCode = '';
    let isFallback = false;

    if (countryCode) {
      const direct = await base44.asServiceRole.entities.CountryPricingMapping.filter(
        { country_code: countryCode, is_fallback: false },
        'sort_order',
        10,
        0,
        ['tier_code']
      );
      const directList = Array.isArray(direct) ? direct : [];
      if (directList.length > 0) {
        tierCode = String(directList[0].tier_code || '');
      }
    }

    // 매핑되지 않은 국가 → fallback 그룹
    if (!tierCode) {
      isFallback = true;
      const fallback = await base44.asServiceRole.entities.CountryPricingMapping.filter(
        { is_fallback: true },
        'sort_order',
        5,
        0,
        ['tier_code']
      );
      const fallbackList = Array.isArray(fallback) ? fallback : [];
      if (fallbackList.length > 0) {
        tierCode = String(fallbackList[0].tier_code || '');
      }
    }

    if (!tierCode) {
      return Response.json({ ok: false, error: 'no_pricing_tier_configured' }, { status: 500 });
    }

    // 2. 가격 그룹 → 플랜 가격 조회
    const tierResult = await base44.asServiceRole.entities.PricingTier.filter(
      { tier_code: tierCode, is_active: true },
      'sort_order',
      5,
      0,
      ['tier_code', 'tier_name', 'currency', 'currency_symbol', 'plan_1m_code', 'plan_1m_label', 'plan_1m_price', 'plan_6m_code', 'plan_6m_label', 'plan_6m_price', 'plan_12m_code', 'plan_12m_label', 'plan_12m_price']
    );
    const tierList = Array.isArray(tierResult) ? tierResult : [];
    if (tierList.length === 0) {
      return Response.json({ ok: false, error: 'tier_not_active' }, { status: 500 });
    }
    const tier = tierList[0];

    const DURATION = { '1m': 1, '6m': 6, '12m': 12 };

    const plans = [
      { code: String(tier.plan_1m_code || '1m'), label: String(tier.plan_1m_label || '1개월'), price: Number(tier.plan_1m_price || 0), duration_months: DURATION['1m'] },
      { code: String(tier.plan_6m_code || '6m'), label: String(tier.plan_6m_label || '6개월'), price: Number(tier.plan_6m_price || 0), duration_months: DURATION['6m'] },
      { code: String(tier.plan_12m_code || '12m'), label: String(tier.plan_12m_label || '12개월'), price: Number(tier.plan_12m_price || 0), duration_months: DURATION['12m'] },
    ];

    return Response.json({
      ok: true,
      tier_code: String(tier.tier_code || tierCode),
      tier_name: String(tier.tier_name || ''),
      currency: String(tier.currency || ''),
      currency_symbol: String(tier.currency_symbol || '$'),
      fallback: isFallback,
      plans,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}