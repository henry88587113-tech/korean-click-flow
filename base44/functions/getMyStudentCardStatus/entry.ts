import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { computeStudentCardEligibility } from '../../shared/studentCardEligibility.ts';
import { resolveCardLevel, resolveCountry } from '../../shared/studentCardLevel.ts';

const SESSION_BATCH_SIZE = 500;
const SESSION_MAX_PAGES = 100;

/**
 * 학생 본인용 학생증 자격·신청·카드 상태 조회(서버 권위 + 개인정보 마스킹).
 * - free_education_note / free_education_approved_by 는 학생에게 반환하지 않는다.
 * - 학생에게 노출되는 계정 상태: premium_status, free_education_student, free_education_approved_at, current_level.
 * - 자격은 서버에서 LearningSession·평가·프로필·상태를 재조회해 계산(클라이언트 eligibility 미신뢰).
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // 1. 본인 LearningSession 전체 조회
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

    // 2. 병렬 조회
    const [assessments, profiles, statuses, applications, cards] = await Promise.all([
      base44.entities.LevelAssessment.list('-created_date', 100),
      base44.entities.UserProfile.list('-created_date', 10),
      base44.entities.UserAccountStatus.list('-created_date', 10),
      base44.entities.StudentCardApplication.list('-created_date', 50),
      base44.entities.StudentCard.list('-created_date', 50),
    ]);

    const profile = Array.isArray(profiles) && profiles.length ? profiles[0] : null;
    const accountStatusRaw = Array.isArray(statuses) && statuses.length ? statuses[0] : null;
    const appList = Array.isArray(applications) ? applications : [];
    const cardList = Array.isArray(cards) ? cards : [];

    // 3. 자격 계산
    const activeCard = cardList.find((c: any) => c.status === 'active') || null;
    const anyCard = cardList.length > 0;
    const pendingApp =
      appList.find((a: any) => ['submitted', 'under_review', 'approved'].includes(a.status)) || null;

    const eligibility = computeStudentCardEligibility({
      sessions: allSessions,
      assessments: assessments || [],
      profile,
      accountStatus: accountStatusRaw,
      userCreatedAt: user.created_date,
      isOwnerAdmin: user.role === 'admin',
      existingState: {
        applicationStatus: pendingApp?.status || null,
        cardStatus: activeCard?.status || (anyCard ? 'revoked' : null),
        cardExpiresAt: activeCard?.expires_at || null,
      },
    });

    // 4. 개인정보 마스킹: 학생에게 노출되는 계정 상태(노트/승인자 제외)
    const accountStatusSafe = accountStatusRaw
      ? {
          premium_status: accountStatusRaw.premium_status ?? null,
          free_education_student: !!accountStatusRaw.free_education_student,
          free_education_approved_at: accountStatusRaw.free_education_approved_at ?? null,
          current_level: accountStatusRaw.current_level ?? null,
        }
      : null;

    // 신청 안전 서브셋(admin_note 제외)
    const applicationSafe = pendingApp
      ? {
          id: pendingApp.id,
          status: pendingApp.status,
          submitted_at: pendingApp.submitted_at ?? null,
          reviewed_at: pendingApp.reviewed_at ?? null,
          rejection_reason: pendingApp.rejection_reason ?? null,
          eligibility_version: pendingApp.eligibility_version ?? null,
        }
      : null;

    // 카드 snapshot(소유자 본인용 전체 표시값 — 렌더러 원천)
    const cardSafe = activeCard
      ? {
          id: activeCard.id,
          card_serial: activeCard.card_serial ?? null,
          status: activeCard.status,
          issued_at: activeCard.issued_at ?? null,
          expires_at: activeCard.expires_at ?? null,
          design_version: activeCard.design_version ?? null,
          holder_name: activeCard.holder_name ?? null,
          nationality_code: activeCard.nationality_code ?? null,
          nationality_label: activeCard.nationality_label ?? null,
          flag_url: activeCard.flag_url ?? null,
          level_code: activeCard.level_code ?? null,
          level_label: activeCard.level_label ?? null,
          photo_url: activeCard.photo_url ?? null,
          download_count: activeCard.download_count ?? 0,
          last_downloaded_at: activeCard.last_downloaded_at ?? null,
          revoked_at: activeCard.revoked_at ?? null,
        }
      : null;

    // 레벨평가 완료 여부(신청 게이트) + 학생증 표시용 레벨/국가 확정값
    const assessmentList = Array.isArray(assessments) ? assessments : [];
    const completedAssessment =
      assessmentList.find(
        (a: any) => a.completion_status === 'completed' && a.final_level_code && a.final_level_code !== 'pending'
      ) || null;
    const hasLevelAssessment = !!completedAssessment;
    const cardLevel = completedAssessment ? resolveCardLevel(completedAssessment.final_level_code) : null;
    const cardCountry = resolveCountry(profile?.country_code ?? null);

    // 프로필 안전 서브셋(영문이름·국가 — 신청 게이트 및 표시용)
    const profileSafe = profile
      ? {
          id: profile.id ?? null,
          english_name: profile.english_name ?? null,
          country_code: profile.country_code ?? null,
          profile_image_url: profile.profile_image_url ?? null,
          profile_completed: !!profile.profile_completed,
        }
      : null;

    // 신청 안전 서브셋에 photo_url 추가(본인 사진)
    const applicationWithPhoto = pendingApp
      ? {
          ...applicationSafe,
          photo_url: pendingApp.photo_url ?? null,
        }
      : null;

    return Response.json({
      ok: true,
      eligibility,
      accountStatus: accountStatusSafe,
      application: applicationWithPhoto,
      card: cardSafe,
      hasAnyCard: anyCard,
      profile: profileSafe,
      hasLevelAssessment,
      level: cardLevel ? { code: cardLevel.level_code, label: cardLevel.level_label } : null,
      country: { code: cardCountry.nationality_code, label: cardCountry.nationality_label },
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}