import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { computeCertMetrics, evaluateCertificateConditions, isTemplateUsable, isCertificatePremiumEligible } from '../../shared/certificateUtils.ts';

const SESSION_BATCH_SIZE = 500;
const SESSION_MAX_PAGES = 100;

/**
 * 학생 본인용 수료증 현황 조회(서버 권위).
 * - active CertificateTemplate 목록 + 본인 CertificateRecord 목록 반환.
 * - 각 템플릿별 발급 조건을 서버에서 재계산하여 충족 여부/부족 항목 반환.
 * - 템플릿 파일이 없는 과정은 eligible=false, 이유='template_no_file'.
 * - 클라이언트 계산값은 신뢰하지 않는다.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // 본인 LearningSession 전체 조회
    const allSessions: any[] = [];
    const seenIds = new Set<string>();
    let skip = 0;
    let reachedMax = false;
    for (let page = 0; page < SESSION_MAX_PAGES; page++) {
      const batch = await base44.entities.LearningSession.filter({}, 'created_date', SESSION_BATCH_SIZE, skip);
      const arr = Array.isArray(batch) ? batch : [];
      for (const r of arr) {
        if (r?.id && !seenIds.has(r.id)) { seenIds.add(r.id); allSessions.push(r); }
      }
      if (arr.length < SESSION_BATCH_SIZE) break;
      skip += SESSION_BATCH_SIZE;
      if (page === SESSION_MAX_PAGES - 1) reachedMax = true;
    }
    if (reachedMax) return Response.json({ error: 'too_many_sessions' }, { status: 400 });

    const [assessments, profiles, statuses, templates, records] = await Promise.all([
      base44.entities.LevelAssessment.list('-created_date', 100),
      base44.entities.UserProfile.list('-created_date', 10),
      base44.entities.UserAccountStatus.list('-created_date', 10),
      base44.entities.CertificateTemplate.filter({ status: 'active' }, 'courseName', 100),
      base44.entities.CertificateRecord.filter({ owner_user_id: user.id }, '-created_date', 100),
    ]);

    const profile = Array.isArray(profiles) && profiles.length ? profiles[0] : null;
    const accountStatus = Array.isArray(statuses) && statuses.length ? statuses[0] : null;
    const templateList = Array.isArray(templates) ? templates : [];
    const recordList = Array.isArray(records) ? records : [];

    const metrics = computeCertMetrics({
      sessions: allSessions,
      assessments: assessments || [],
      profile,
      accountStatus,
      userCreatedAt: user.created_date,
      isOwnerAdmin: user.role === 'admin',
    });

    // 수료증 프리미엄 회원 자격 게이트(무료교육 승인만으로는 발급 불가)
    const premiumOk = isCertificatePremiumEligible(accountStatus, user.role === 'admin');

    const templatesOut = templateList.map((t: any) => {
      const usable = isTemplateUsable(t);
      const cond = evaluateCertificateConditions(t, metrics);
      const myRecord = recordList.find((r: any) => r.template_id === t.id && r.status === 'active') || null;
      const myRecords = recordList.filter((r: any) => r.template_id === t.id);
      let eligibilityStatus = 'not_eligible';
      if (myRecord) eligibilityStatus = 'issued';
      else if (!premiumOk) eligibilityStatus = 'premium_required';
      else if (!usable) eligibilityStatus = 'template_no_file';
      else if (t.requireAdminApproval) eligibilityStatus = cond.met ? 'application_available' : 'not_eligible';
      else eligibilityStatus = cond.met ? 'eligible' : 'not_eligible';
      return {
        id: t.id,
        name: t.name,
        courseName: t.courseName,
        language: t.language || 'ko',
        orientation: t.orientation || 'landscape',
        fileUrl: t.fileUrl || '',
        fileType: t.fileType || '',
        requireAdminApproval: !!t.requireAdminApproval,
        conditionResult: cond,
        usable,
        eligibilityStatus,
        myRecord: myRecord ? {
          id: myRecord.id,
          verification_code: myRecord.verification_code,
          certificate_number: myRecord.certificate_number,
          status: myRecord.status,
          issued_at: myRecord.issued_at,
          grade: myRecord.grade,
          course_name: myRecord.course_name,
          holder_name: myRecord.holder_name,
          english_name: myRecord.english_name,
          language: myRecord.language,
        } : null,
        myRecordCount: myRecords.length,
      };
    });

    return Response.json({
      ok: true,
      premiumRequired: !premiumOk,
      templates: templatesOut,
      records: recordList.map((r: any) => ({
        id: r.id, template_id: r.template_id, verification_code: r.verification_code,
        certificate_number: r.certificate_number, status: r.status, issued_at: r.issued_at,
        grade: r.grade, course_name: r.course_name, holder_name: r.holder_name,
        english_name: r.english_name, language: r.language,
        revoked_at: r.revoked_at, revoked_reason: r.revoked_reason,
      })),
      metrics: { completedGames: metrics.completedGames, totalQuestions: metrics.totalQuestions, avgAccuracy: metrics.avgAccuracy, learningDays: metrics.learningDays, totalSeconds: metrics.totalSeconds },
    });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}