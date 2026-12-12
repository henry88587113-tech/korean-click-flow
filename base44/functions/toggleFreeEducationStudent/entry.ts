import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

/**
 * 관리자 전용: 무료 교육 학생 승인 토글.
 * - 승인 상태(free_education_student, free_education_approved_at)는 UserAccountStatus에 저장.
 * - 관리자 내부 메모(note)와 승인자 ID(approved_by)는 FreeEducationAdminNote(관리자 전용 Entity)에 저장.
 *   → 학생이 UserAccountStatus를 SDK로 직접 조회해도 관리자 메모/승인자가 노출되지 않는다.
 * - 승인 해제 시 메모 기록은 삭제하지 않고 최신 상태로 갱신(approved_by=null, approved_at=null, note 유지).
 * - 일반 사용자 호출 403 유지.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const ownerUserId = typeof body?.owner_user_id === 'string' ? body.owner_user_id : '';
    const enable = !!body?.enable;
    const note = typeof body?.note === 'string' ? body.note.slice(0, 500) : undefined;
    if (!ownerUserId) return Response.json({ error: 'owner_user_id required' }, { status: 400 });

    const now = new Date().toISOString();

    // 1. UserAccountStatus: 승인 상태 + 승인 일시(학생 노출 허용 필드)
    const existing = await base44.entities.UserAccountStatus.filter({ owner_user_id: ownerUserId });
    const list = Array.isArray(existing) ? existing : [];
    if (list.length === 0) {
      await base44.entities.UserAccountStatus.create({
        owner_user_id: ownerUserId,
        current_level: 'beginner',
        premium_status: 'free',
        schema_version: 1,
        level_updated_at: now,
        free_education_student: enable,
        free_education_approved_at: enable ? now : null,
      });
    } else {
      const rec = list[0];
      await base44.entities.UserAccountStatus.update(rec.id, {
        free_education_student: enable,
        free_education_approved_at: enable ? now : null,
      });
    }

    // 2. FreeEducationAdminNote upsert: 관리자 메모 + 승인자 ID(관리자 전용)
    const noteExisting = await base44.entities.FreeEducationAdminNote.filter({ owner_user_id: ownerUserId });
    const noteList = Array.isArray(noteExisting) ? noteExisting : [];
    const notePayload: Record<string, unknown> = {
      approved_by: enable ? user.id : null,
      approved_at: enable ? now : null,
      updated_at: now,
    };
    if (note !== undefined) notePayload.note = note;

    if (noteList.length === 0) {
      await base44.entities.FreeEducationAdminNote.create({
        owner_user_id: ownerUserId,
        note: note !== undefined ? note : null,
        approved_by: enable ? user.id : null,
        approved_at: enable ? now : null,
        updated_at: now,
      });
    } else {
      await base44.entities.FreeEducationAdminNote.update(noteList[0].id, notePayload);
    }

    return Response.json({ ok: true, enabled: enable });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}