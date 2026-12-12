import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 관리자 전용: Premium 권한 수동 부여.
 * - 기존 UserAccountStatus의 premium_status/premium_started_at/premium_expires_at을 갱신 (Entity schema 변경 없음).
 * - 독립 감사 레이어 PremiumEntitlement에 부여 출처(admin)/사유/부여자를 기록.
 * - 관리자 부여와 향후 결제 부여가 동일한 Premium 권한 체계를 사용한다.
 * - 일반 사용자 호출 403.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const ownerUserId = typeof body?.owner_user_id === 'string' ? body.owner_user_id.trim() : '';
    const durationMonths = Number(body?.duration_months);
    const reason = typeof body?.reason === 'string' ? body.reason.slice(0, 500) : '';
    if (!ownerUserId) return Response.json({ error: 'owner_user_id required' }, { status: 400 });
    if (!Number.isFinite(durationMonths) || durationMonths < 1 || durationMonths > 120) {
      return Response.json({ error: 'duration_months must be 1~120' }, { status: 400 });
    }

    const now = new Date();
    const startedAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + durationMonths * 30 * 24 * 60 * 60 * 1000).toISOString();

    // 1. UserAccountStatus: premium_status + 기간 갱신 (기존 Entity schema 유지)
    const existing = await base44.asServiceRole.entities.UserAccountStatus.filter(
      { owner_user_id: ownerUserId },
      '-created_date',
      5,
      0,
      ['id']
    );
    const list = Array.isArray(existing) ? existing : [];
    if (list.length === 0) {
      await base44.asServiceRole.entities.UserAccountStatus.create({
        owner_user_id: ownerUserId,
        current_level: 'beginner',
        premium_status: 'premium',
        schema_version: 1,
        level_updated_at: startedAt,
        premium_started_at: startedAt,
        premium_expires_at: expiresAt,
      });
    } else {
      await base44.asServiceRole.entities.UserAccountStatus.update(list[0].id, {
        premium_status: 'premium',
        premium_started_at: startedAt,
        premium_expires_at: expiresAt,
      });
    }

    // 2. PremiumEntitlement: 독립 감사 레이어에 부여 기록
    await base44.asServiceRole.entities.PremiumEntitlement.create({
      owner_user_id: ownerUserId,
      premium_source: 'admin',
      premium_started_at: startedAt,
      premium_expires_at: expiresAt,
      duration_months: durationMonths,
      premium_granted_by: String(user.id),
      premium_reason: reason,
      active: true,
      created_at: startedAt,
    });

    return Response.json({
      ok: true,
      premium_status: 'premium',
      premium_started_at: startedAt,
      premium_expires_at: expiresAt,
      duration_months: durationMonths,
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}