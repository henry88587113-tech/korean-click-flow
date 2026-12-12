import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { fetchApplicantEligibility, snapshotGraceApplies } from '../../shared/studentCardRecheck.ts';

/**
 * 관리자 전용: 학생증 신청 심사(상태 전이 강화).
 * approve 시 서버 재검증: snapshot grace(30일) 내면 허용, 초과 시 재계산 후 차단 가능.
 * 허용 전이:
 *   submitted -> under_review
 *   under_review -> approved | rejected | under_review
 * 차단:
 *   submitted -> approved | rejected | issued
 *   approved -> (review 불가, issue 전용)
 *   rejected -> 모든 변경
 *   issued -> 모든 변경
 * action: 'approve' | 'reject' | 'under_review'
 */
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  submitted: ['under_review'],
  under_review: ['approve', 'reject', 'under_review'],
  approved: [],
  rejected: [],
  issued: [],
  withdrawn: [],
};

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const applicationId = typeof body?.application_id === 'string' ? body.application_id : '';
    const action = typeof body?.action === 'string' ? body.action : '';
    const rejectionReason =
      typeof body?.rejection_reason === 'string' ? body.rejection_reason.slice(0, 500) : undefined;
    const adminNote =
      typeof body?.admin_note === 'string' ? body.admin_note.slice(0, 500) : undefined;
    if (!applicationId || !['approve', 'reject', 'under_review'].includes(action)) {
      return Response.json({ error: 'invalid_params' }, { status: 400 });
    }

    const application = await base44.entities.StudentCardApplication.get(applicationId);
    if (!application) return Response.json({ error: 'application_not_found' }, { status: 404 });

    const allowed = ALLOWED_TRANSITIONS[application.status] || [];
    if (!allowed.includes(action)) {
      return Response.json({ error: 'invalid_transition', from: application.status, action }, { status: 400 });
    }

    const nowDate = new Date();
    const now = nowDate.toISOString();
    const update: Record<string, unknown> = {
      reviewed_at: now,
      reviewed_by: user.id,
    };
    if (adminNote !== undefined) update.admin_note = adminNote;
    if (action === 'approve') {
      // 서버 재검증: snapshot grace(30일) 내면 허용, 초과 시 재계산
      if (!snapshotGraceApplies(application, nowDate)) {
        const recheck = await fetchApplicantEligibility(base44, application.owner_user_id, nowDate);
        if (!recheck.gatePassed) {
          return Response.json({ error: 'eligibility_changed', reason: 'gate_locked', missing: recheck.missingRequirements.map((r) => r.label) }, { status: 400 });
        }
        if (!recheck.allRequirementsMet) {
          return Response.json({ error: 'eligibility_changed', reason: 'learning_in_progress', missing: recheck.missingRequirements.map((r) => r.label) }, { status: 400 });
        }
      }
      update.status = 'approved';
    } else if (action === 'reject') {
      update.status = 'rejected';
      if (rejectionReason !== undefined) update.rejection_reason = rejectionReason;
    } else {
      update.status = 'under_review';
    }

    await base44.entities.StudentCardApplication.update(applicationId, update);
    return Response.json({ ok: true, status: update.status });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}