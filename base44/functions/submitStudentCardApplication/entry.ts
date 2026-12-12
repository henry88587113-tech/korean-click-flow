import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { computeStudentCardEligibility, ELIGIBILITY_VERSION } from '../../shared/studentCardEligibility.ts';
import { photoTransformJsonForSave } from '../../shared/photoTransform.ts';

const SESSION_BATCH_SIZE = 500;
const SESSION_MAX_PAGES = 100;

/**
 * 학생 본인 학생증 신청 생성(서버 권위).
 * - 클라이언트 eligibility/owner 값 미신뢰, 서버 재계산.
 * - 최초 무료 발급 1회 강제: 기존 StudentCard(상태 무관) 존재 시 차단.
 * - 중복 신청(submitted/under_review/approved) 차단.
 * - request_key 멱등: 동일 key 재요청 시 기존 신청 반환.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const requestKey =
      typeof body?.request_key === 'string' && body.request_key.trim()
        ? body.request_key.trim().slice(0, 100)
        : '';
    const photoUrl =
      typeof body?.photo_url === 'string' && body.photo_url.trim()
        ? body.photo_url.trim().slice(0, 1000)
        : '';
    // 사진 미세 조정값: 클라이언트 원문 저장 금지 — 서버 parse→validate→normalize 후 저장.
    // 미제공/invalid/범위 초과는 저장하지 않음(기존 신청·카드 호환: 렌더러 기본값 사용).
    const photoTransformInput = body?.photo_transform_json;
    const hasPhotoTransformInput =
      (typeof photoTransformInput === 'string' && photoTransformInput.trim().length > 0) ||
      (photoTransformInput && typeof photoTransformInput === 'object' && !Array.isArray(photoTransformInput));
    const photoTransformJson = hasPhotoTransformInput
      ? photoTransformJsonForSave(photoTransformInput)
      : '';

    // 0. 기본 템플릿 준비 여부 확인(미준비 시 신청 차단 — 흰 기본 카드 발급 방지)
    const tmplArr0 = await base44.entities.StudentCardTemplate.filter({ isDefault: true });
    if (!(Array.isArray(tmplArr0) ? tmplArr0 : []).length) {
      return Response.json({ error: 'no_default_template' }, { status: 400 });
    }

    // 1. 본인 LearningSession 전체 조회 (페이지네이션, 읽기 전용)
    const allSessions: any[] = [];
    const seenIds = new Set<string>();
    let skip = 0;
    let reachedMax = false;
    for (let page = 0; page < SESSION_MAX_PAGES; page++) {
      const batch = await base44.entities.LearningSession.filter({}, 'created_date', SESSION_BATCH_SIZE, skip);
      const arr = Array.isArray(batch) ? batch : [];
      for (const r of arr) {
        if (r?.id && !seenIds.has(r.id)) {
          seenIds.add(r.id);
          allSessions.push(r);
        }
      }
      if (arr.length < SESSION_BATCH_SIZE) break;
      skip += SESSION_BATCH_SIZE;
      if (page === SESSION_MAX_PAGES - 1) reachedMax = true;
    }
    if (reachedMax) return Response.json({ error: 'too_many_sessions' }, { status: 400 });

    // 2. 병렬 조회: 평가·프로필·상태·기존 신청·기존 카드
    const [assessments, profiles, statuses, applications, cards] = await Promise.all([
      base44.entities.LevelAssessment.list('-created_date', 100),
      base44.entities.UserProfile.list('-created_date', 10),
      base44.entities.UserAccountStatus.list('-created_date', 10),
      base44.entities.StudentCardApplication.list('-created_date', 50),
      base44.entities.StudentCard.list('-created_date', 50),
    ]);

    const profile = Array.isArray(profiles) && profiles.length ? profiles[0] : null;
    const accountStatus = Array.isArray(statuses) && statuses.length ? statuses[0] : null;
    const appList = Array.isArray(applications) ? applications : [];
    const cardList = Array.isArray(cards) ? cards : [];

    // request_key 멱등: 동일 key 신청 존재 시 기존 반환
    if (requestKey) {
      const existing = appList.find((a: any) => a.request_key === requestKey);
      if (existing) {
        return Response.json({ ok: true, application: existing, status: 'application_submitted', idempotent: true });
      }
    }

    // 3. 자격 계산 (서버 권위)
    const eligibility = computeStudentCardEligibility({
      sessions: allSessions,
      assessments: assessments || [],
      profile,
      accountStatus,
      userCreatedAt: user.created_date,
      isOwnerAdmin: user.role === 'admin',
      existingState: { applicationStatus: null, cardStatus: null, cardExpiresAt: null },
    });

    if (!eligibility.gatePassed) {
      return Response.json({ error: 'not_eligible', reason: '대상 자격 미충족(프리미엄 또는 무료 교육 학생 승인 필요)' }, { status: 400 });
    }
    if (!eligibility.allRequirementsMet) {
      return Response.json({ error: 'learning_in_progress', reason: '학습 자격조건 미충족' }, { status: 400 });
    }

    // NAME 원천: 영문 이름 필수. PHOTO: 승인 대상 사진 업로드 필수.
    const englishName = String(profile?.english_name || '').trim();
    if (!englishName) {
      return Response.json({ error: 'english_name_required' }, { status: 400 });
    }
    if (!photoUrl) {
      return Response.json({ error: 'photo_required' }, { status: 400 });
    }

    // 4. 최초 무료 발급 1회 강제: 기존 카드(상태 무관) 존재 시 차단
    if (cardList.length > 0) {
      return Response.json({ error: 'student_card_already_issued' }, { status: 400 });
    }

    // 5. 중복 신청 차단
    const pendingApp = appList.find((a: any) =>
      ['submitted', 'under_review', 'approved'].includes(a.status)
    );
    if (pendingApp) {
      return Response.json({ error: 'application_already_exists' }, { status: 400 });
    }

    // 6. 생성 직전 재조회(동시성 완화)
    const recheckApps = await base44.entities.StudentCardApplication.list('-created_date', 50);
    const recheckAppArr = Array.isArray(recheckApps) ? recheckApps : [];
    if (recheckAppArr.find((a: any) => ['submitted', 'under_review', 'approved'].includes(a.status))) {
      return Response.json({ error: 'application_already_exists' }, { status: 400 });
    }
    const recheckCards = await base44.entities.StudentCard.list('-created_date', 50);
    if ((Array.isArray(recheckCards) ? recheckCards : []).length > 0) {
      return Response.json({ error: 'student_card_already_issued' }, { status: 400 });
    }

    // 7. 신청 생성 (service-role 저장 — B-5B: 클라이언트는 직접 create 불가 구조)
    const now = new Date().toISOString();
    const created = await base44.asServiceRole.entities.StudentCardApplication.create({
      owner_user_id: user.id,
      eligibility_snapshot_json: JSON.stringify(eligibility),
      eligibility_version: ELIGIBILITY_VERSION,
      ...(requestKey ? { request_key: requestKey } : {}),
      photo_url: photoUrl,
      ...(photoTransformJson ? { photo_transform_json: photoTransformJson } : {}),
      status: 'submitted',
      submitted_at: now,
      schema_version: 2,
    });

    return Response.json({ ok: true, application: created, status: 'application_submitted' });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}