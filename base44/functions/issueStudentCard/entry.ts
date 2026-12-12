import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveCardLevel, resolveCountry, DESIGN_VERSION } from '../../shared/studentCardLevel.ts';
import { ELIGIBILITY_VERSION } from '../../shared/studentCardEligibility.ts';
import { resolveFlagUrl } from '../../shared/countryFlags.ts';
import { photoTransformJsonForSave } from '../../shared/photoTransform.ts';
import { fetchApplicantEligibility, snapshotGraceApplies } from '../../shared/studentCardRecheck.ts';
import { generateVerificationCode } from '../../shared/certificateUtils.ts';

/**
 * 관리자 전용: 학생증 발급(서버 권위).
 * - 신청 상태 approved인 경우에만 발급.
 * - 최초 무료 발급 1회 강제: 기존 StudentCard(상태 무관) 존재 시 차단.
 * - NAME: UserProfile.english_name(영문 이름 없으면 발급 차단).
 * - NATL: UserProfile.country_code → 국가명 매핑, 발급 시점 snapshot.
 * - LEVEL: LevelAssessment 공식 결과(final_level_code) → 6단계. 평가 미완료 시 차단.
 * - PHOTO: StudentCardApplication.photo_url(승인 대상 사진). 없으면 차단.
 * - ID: StudentCardSequence 연도별 원자 증가(MC-YYYY-NNNNNN). CAS + 중복 재조회.
 * - ISSUE DATE: 서버 발급 시각. EXP. DATE: 발급 후 365일. 클라이언트 입력 무시.
 * 발급 후 신청 issued_card_id/status 갱신. PNG/PDF 합성은 클라이언트 렌더러 담당.
 */

function pad6(n: number): string {
  return String(n).padStart(6, '0');
}

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const applicationId = typeof body?.application_id === 'string' ? body.application_id : '';
    if (!applicationId) return Response.json({ error: 'application_id required' }, { status: 400 });

    const application = await base44.entities.StudentCardApplication.get(applicationId);
    if (!application) return Response.json({ error: 'application_not_found' }, { status: 404 });
    if (application.status !== 'approved') {
      return Response.json({ error: 'application_not_approved' }, { status: 400 });
    }

    // 최초 무료 발급 1회 강제
    const existingCards = await base44.entities.StudentCard.filter({ owner_user_id: application.owner_user_id });
    if ((Array.isArray(existingCards) ? existingCards : []).length > 0) {
      return Response.json({ error: 'free_issue_limit_reached' }, { status: 400 });
    }

    // 서버 재검증: snapshot grace(30일) 내면 허용, 초과 시 재계산
    const nowDate0 = new Date();
    if (!snapshotGraceApplies(application, nowDate0)) {
      const recheck = await fetchApplicantEligibility(base44, application.owner_user_id, nowDate0);
      if (!recheck.gatePassed) {
        return Response.json({ error: 'eligibility_changed', reason: 'gate_locked', missing: recheck.missingRequirements.map((r) => r.label) }, { status: 400 });
      }
      if (!recheck.allRequirementsMet) {
        return Response.json({ error: 'eligibility_changed', reason: 'learning_in_progress', missing: recheck.missingRequirements.map((r) => r.label) }, { status: 400 });
      }
    }

    // 발급값 원천 조회: 신청자 본인 프로필(영문이름·국가) + 본인 완료된 레벨평가
    const [profiles, assessments] = await Promise.all([
      base44.entities.UserProfile.filter({ created_by_id: application.owner_user_id }),
      base44.entities.LevelAssessment.filter({ created_by_id: application.owner_user_id }),
    ]);
    const profile = (Array.isArray(profiles) ? profiles : [])[0] || null;
    const assessmentList = Array.isArray(assessments) ? assessments : [];
    const completedAssessment =
      assessmentList.find(
        (a: any) => a.completion_status === 'completed' && a.final_level_code && a.final_level_code !== 'pending'
      ) || null;

    const englishName = String(profile?.english_name || '').trim();
    if (!englishName) {
      return Response.json({ error: 'english_name_required' }, { status: 400 });
    }
    if (!completedAssessment) {
      return Response.json({ error: 'level_assessment_required' }, { status: 400 });
    }
    const level = resolveCardLevel(completedAssessment.final_level_code);
    if (!level) {
      return Response.json({ error: 'invalid_level_code' }, { status: 400 });
    }
    const country = resolveCountry(profile?.country_code);

    // 기본 템플릿의 기본 국기(default_flag_url) 조회 후 학생 국적별 국기 URL 확정(서버 권위 스냅샷)
    const tmplArr = await base44.entities.StudentCardTemplate.filter({ isDefault: true });
    const defaultTemplate = (Array.isArray(tmplArr) ? tmplArr : [])[0] || null;
    if (!defaultTemplate) {
      return Response.json({ error: 'no_default_template' }, { status: 400 });
    }
    const defaultFlagUrl = defaultTemplate?.default_flag_url || null;
    const flagUrl = resolveFlagUrl(country.nationality_code || country.nationality_label, defaultFlagUrl);

    const photoUrl = String(application.photo_url || '').trim();
    if (!photoUrl) {
      return Response.json({ error: 'photo_required' }, { status: 400 });
    }

    // 사진 조정값: Application snapshot을 서버에서 재검증·정규화 후 카드에 복사.
    // 미제공/invalid/범위 초과는 저장하지 않음(렌더러 기본값 렌더, backfill 불필요).
    const savedPhotoTransformJson =
      typeof application.photo_transform_json === 'string' && application.photo_transform_json.trim()
        ? photoTransformJsonForSave(application.photo_transform_json)
        : '';

    // 원자적 순번: CAS(updateMany 조건부) + card_serial 중복 재조회. 최대 6회 재시도.
    const year = new Date().getFullYear();
    let cardSerial = '';
    for (let attempt = 0; attempt < 6; attempt++) {
      const seqArr = await base44.entities.StudentCardSequence.filter({ year });
      const seq = (Array.isArray(seqArr) ? seqArr : [])[0] || null;
      const current = seq ? Number(seq.last_sequence) || 0 : 0;
      const next = current + 1;
      const nowIso = new Date().toISOString();
      if (seq) {
        await base44.entities.StudentCardSequence.updateMany(
          { year, last_sequence: current },
          { $set: { last_sequence: next, updated_at: nowIso } }
        );
      } else {
        try {
          await base44.entities.StudentCardSequence.create({ year, last_sequence: next, updated_at: nowIso });
        } catch {
          // 동시 첫 생성 경쟁: 다른 요청이 먼저 만듦 → 재시도
          continue;
        }
      }
      const candidate = `MC-${year}-${pad6(next)}`;
      const dup = await base44.entities.StudentCard.filter({ card_serial: candidate });
      if ((Array.isArray(dup) ? dup : []).length === 0) {
        cardSerial = candidate;
        break;
      }
    }
    if (!cardSerial) {
      return Response.json({ error: 'student_card_sequence_failed' }, { status: 500 });
    }

    // verification_code 고유 보장(최대 6회 재시도)
    let verificationCode = '';
    for (let i = 0; i < 6; i++) {
      const cand = generateVerificationCode('SC');
      const dup = await base44.entities.StudentCard.filter({ verification_code: cand });
      if ((Array.isArray(dup) ? dup : []).length === 0) { verificationCode = cand; break; }
    }
    if (!verificationCode) return Response.json({ error: 'verification_code_failed' }, { status: 500 });

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 365 * 86400000);
    const card = await base44.entities.StudentCard.create({
      owner_user_id: application.owner_user_id,
      application_id: application.id,
      card_serial: cardSerial,
      verification_code: verificationCode,
      status: 'active',
      issued_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      eligibility_snapshot_json: application.eligibility_snapshot_json,
      eligibility_version: application.eligibility_version || ELIGIBILITY_VERSION,
      design_version: DESIGN_VERSION,
      holder_name: englishName,
      nationality_code: country.nationality_code,
      nationality_label: country.nationality_label,
      flag_url: flagUrl,
      level_code: level.level_code,
      level_label: level.level_label,
      photo_url: photoUrl,
      ...(savedPhotoTransformJson ? { photo_transform_json: savedPhotoTransformJson } : {}),
      issued_by: user.id,
      download_count: 0,
      schema_version: 2,
    });

    await base44.entities.StudentCardApplication.update(application.id, {
      status: 'issued',
      issued_card_id: card.id,
      reviewed_at: now.toISOString(),
      reviewed_by: user.id,
    });

    return Response.json({ ok: true, card });
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}