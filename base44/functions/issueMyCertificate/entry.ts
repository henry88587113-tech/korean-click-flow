import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { computeCertMetrics, evaluateCertificateConditions, generateVerificationCode, generateCertificateNumber, deriveGrade, isTemplateUsable, isCertificatePremiumEligible } from '../../shared/certificateUtils.ts';
import { resolveFlagUrl, normalizeCountryToIso2 } from '../../shared/countryFlags.ts';

const SESSION_BATCH_SIZE = 500;
const SESSION_MAX_PAGES = 100;

/**
 * 학생 본인용 수료증 발급(서버 권위).
 * - 템플릿 파일이 없으면 발급 금지.
 * - 발급 조건을 서버에서 재계산(클라이언트 값 미신뢰).
 * - 동일 템플릿 active 기록이 이미 있으면 중복 발급 차단.
 * - requireAdminApproval=true 템플릿은 학생 직접 발급 불가(관리자 승인 경로 필요).
 * - verification_code 고유값 재생성 보장(중복 시 재시도).
 * - 발급 후 CertificateRecord 생성. PDF/PNG 합성은 클라이언트 렌더러 담당.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const templateId = typeof body?.template_id === 'string' ? body.template_id : '';
    if (!templateId) return Response.json({ error: 'template_id required' }, { status: 400 });

    const template = await base44.entities.CertificateTemplate.get(templateId);
    if (!template) return Response.json({ error: 'template_not_found' }, { status: 404 });
    if (!isTemplateUsable(template)) {
      return Response.json({ error: 'template_not_usable', reason: 'file_or_status' }, { status: 400 });
    }
    if (template.requireAdminApproval) {
      return Response.json({ error: 'admin_approval_required' }, { status: 400 });
    }

    // 중복 발급 차단
    const existing = await base44.entities.CertificateRecord.filter({ owner_user_id: user.id, template_id: templateId });
    const existingArr = Array.isArray(existing) ? existing : [];
    if (existingArr.some((r: any) => r.status === 'active')) {
      return Response.json({ error: 'already_issued' }, { status: 400 });
    }

    // 본인 LearningSession 전체 조회
    const allSessions: any[] = [];
    const seenIds = new Set<string>();
    let skip = 0;
    for (let page = 0; page < SESSION_MAX_PAGES; page++) {
      const batch = await base44.entities.LearningSession.filter({}, 'created_date', SESSION_BATCH_SIZE, skip);
      const arr = Array.isArray(batch) ? batch : [];
      for (const r of arr) { if (r?.id && !seenIds.has(r.id)) { seenIds.add(r.id); allSessions.push(r); } }
      if (arr.length < SESSION_BATCH_SIZE) break;
      skip += SESSION_BATCH_SIZE;
    }

    const [assessments, profiles, statuses] = await Promise.all([
      base44.entities.LevelAssessment.list('-created_date', 100),
      base44.entities.UserProfile.list('-created_date', 10),
      base44.entities.UserAccountStatus.list('-created_date', 10),
    ]);
    const profile = Array.isArray(profiles) && profiles.length ? profiles[0] : null;
    const accountStatus = Array.isArray(statuses) && statuses.length ? statuses[0] : null;

    // 수료증 프리미엄 회원 자격 게이트(무료교육 승인만으로는 발급 불가)
    if (!isCertificatePremiumEligible(accountStatus, user.role === 'admin')) {
      return Response.json({ error: 'premium_required' }, { status: 403 });
    }

    const metrics = computeCertMetrics({
      sessions: allSessions,
      assessments: assessments || [],
      profile,
      accountStatus,
      userCreatedAt: user.created_date,
      isOwnerAdmin: user.role === 'admin',
    });

    const cond = evaluateCertificateConditions(template, metrics);
    if (!cond.met) {
      return Response.json({ error: 'conditions_not_met', missing: cond.missing }, { status: 400 });
    }

    const holderName = profile?.nickname || profile?.english_name || user.full_name || user.email || '학생';
    const englishName = (profile?.english_name || '').trim();
    const countryCode = normalizeCountryToIso2(profile?.country_code) || String(profile?.country_code || '').toUpperCase();
    const nationalityLabel = profile?.country_name || profile?.nationality_label || countryCode || '';
    const flagUrl = resolveFlagUrl(countryCode || nationalityLabel, template?.defaultFlagUrl || '');
    const now = new Date();

    // verification_code 고유 보장(최대 6회 재시도)
    let verificationCode = '';
    for (let i = 0; i < 6; i++) {
      const cand = generateVerificationCode('MCERT');
      const dup = await base44.entities.CertificateRecord.filter({ verification_code: cand });
      if ((Array.isArray(dup) ? dup : []).length === 0) { verificationCode = cand; break; }
    }
    if (!verificationCode) return Response.json({ error: 'verification_code_failed' }, { status: 500 });

    // certificate_number 고유 보장(중복 시 재생성, 최대 6회)
    let certNumber = '';
    for (let i = 0; i < 6; i++) {
      const yearCount = await base44.entities.CertificateRecord.filter({}).catch(() => []);
      const cand = generateCertificateNumber((Array.isArray(yearCount) ? yearCount : []).length + 1 + i);
      const dup = await base44.entities.CertificateRecord.filter({ certificate_number: cand }).catch(() => []);
      if ((Array.isArray(dup) ? dup : []).length === 0) { certNumber = cand; break; }
    }
    if (!certNumber) return Response.json({ error: 'certificate_number_failed' }, { status: 500 });

    // verification_url: 발급 시점 공개 검증 URL(호스트를 요청 헤더에서 추정, owner_user_id/이메일 미포함)
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || '';
    const proto = (req.headers.get('x-forwarded-proto') || 'https').split(',')[0].trim();
    const origin = host ? `${proto}://${host}` : new URL(req.url).origin;
    const verificationUrl = `${origin}/verify/certificate/${verificationCode}`;

    // representative_results_snapshot: 발급 당시 대표 성과 JSON snapshot(공개/상세 성적표 원천)
    const representativeResultsJson = JSON.stringify({
      level: accountStatus?.current_level || '',
      completedGames: metrics.completedGames,
      totalQuestions: metrics.totalQuestions,
      avgAccuracy: metrics.avgAccuracy,
      learningDays: metrics.learningDays,
      totalLearningMinutes: Math.round(metrics.totalSeconds / 60),
      hasLevelAssessment: metrics.hasLevelAssessment,
      gameTypes: metrics.gameTypeSet,
      grade: template.completionLevel || deriveGrade(metrics),
    });

    const record = await base44.entities.CertificateRecord.create({
      owner_user_id: user.id,
      template_id: templateId,
      holder_name: holderName,
      english_name: englishName,
      course_name: template.courseName,
      grade: template.completionLevel || deriveGrade(metrics),
      completion_level: template.completionLevel || deriveGrade(metrics),
      affiliation: template.affiliationLabel || '코리언클릭 국제교육원',
      education_period: template.educationPeriodLabel || '',
      nationality_code: countryCode || '',
      nationality_label: nationalityLabel || '',
      flag_url: flagUrl || '',
      language: template.language || 'ko',
      issued_at: now.toISOString(),
      verification_code: verificationCode,
      certificate_number: certNumber,
      status: 'active',
      total_learning_seconds: metrics.totalSeconds,
      total_questions: metrics.totalQuestions,
      avg_accuracy: metrics.avgAccuracy,
      completed_games: metrics.completedGames,
      verification_url: verificationUrl,
      representative_results_snapshot: representativeResultsJson,
      issued_by: 'auto',
      issue_mode: 'auto',
      schema_version: 2,
    });

    return Response.json({ ok: true, record });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}