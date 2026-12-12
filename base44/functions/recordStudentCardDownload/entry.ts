import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 학생증 다운로드 이력 기록(서버 권위).
 * - 호출자가 카드 소유자이거나 관리자여야 한다.
 * - format: 'png' | 'pdf'. download_count 증가, 해당 포맷 생성 시각·최근 다운로드 시각 갱신.
 * - StudentCard.update RLS가 admin-only이므로 asServiceRole로 기록(감사 목적, 값 검증 후).
 * - 기록 실패해도 클라이언트 다운로드는 동작하도록 best-effort.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const cardId = typeof body?.card_id === 'string' ? body.card_id : '';
    const format = typeof body?.format === 'string' ? body.format : '';
    if (!cardId || !['png', 'pdf'].includes(format)) {
      return Response.json({ error: 'invalid_params' }, { status: 400 });
    }

    // 소유권 확인: 카드 조회(user RLS - 소유자 또는 admin 읽기 허용)
    const card = await base44.entities.StudentCard.get(cardId);
    if (!card) return Response.json({ error: 'card_not_found' }, { status: 404 });
    const isOwner = card.owner_user_id === user.id;
    const isAdmin = user.role === 'admin';
    if (!isOwner && !isAdmin) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const nowIso = new Date().toISOString();
    const update: Record<string, unknown> = {
      last_downloaded_at: nowIso,
    };
    if (format === 'png') update.png_generated_at = nowIso;
    else update.pdf_generated_at = nowIso;

    try {
      const svc = (base44 as any).asServiceRole?.entities?.StudentCard;
      if (svc?.update) {
        await svc.update(cardId, update);
      } else {
        // fallback: 관리자인 경우 user 컨텍스트로 갱신 가능
        if (isAdmin) await base44.entities.StudentCard.update(cardId, update);
      }
      // download_count 증가(별도 updateMany)
      const svcMany = (base44 as any).asServiceRole?.entities?.StudentCard;
      if (svcMany?.updateMany) {
        await svcMany.updateMany({ id: cardId }, { $inc: { download_count: 1 } });
      } else if (isAdmin) {
        await base44.entities.StudentCard.updateMany({ id: cardId }, { $inc: { download_count: 1 } });
      }
    } catch {
      // best-effort: 기록 실패 무시
    }

    return Response.json({ ok: true });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}