import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { maskName } from '../../shared/certificateUtils.ts';

/**
 * 수료증 공개 진위 확인 + 본인 상세 성적표(발급 기록 단일 원천 보안).
 * - verification_code 로 CertificateRecord 한 건만 서버 조회(클라이언트 user_id/이메일/이름 미사용).
 * - 기록 없음 → not_found. 여러 건 → 데이터 무결성 오류로 차단.
 * - revoked → 무효 표시, 상세 성과 숨김.
 * - 공개 요약은 발급 당시 snapshot 필드만 사용(실시간 LearningSession 재조회 금지).
 * - detail=true 요청 시 인증 사용자 == CertificateRecord.owner_user_id 또는 admin만 상세 성적표 제공, 불일치 403.
 */
export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const url = new URL(req.url);
    const code = (body?.code || url.searchParams.get('code') || '').trim();
    const wantDetail = body?.detail === true || url.searchParams.get('detail') === 'true';
    if (!code) return Response.json({ valid: false, reason: 'no_code' });

    // verification_code 로 단일 조회(클라이언트 식별자 미사용)
    let records: any[] = [];
    try {
      const byCode = await svc.entities.CertificateRecord.filter({ verification_code: code });
      records = Array.isArray(byCode) ? byCode : [];
    } catch {}
    if (records.length === 0) return Response.json({ valid: false, reason: 'not_found' });
    if (records.length > 1) {
      // 데이터 무결성 위반: 동일 verification_code 다건 → 차단
      return Response.json({ valid: false, reason: 'integrity_error' }, { status: 500 });
    }
    const record = records[0];

    const isActive = record.status === 'active';
    const isRevoked = record.status === 'revoked';

    // 대표 성과 snapshot 파싱(발급 당시 고정값)
    let rep: any = null;
    try {
      rep = record.representative_results_snapshot ? JSON.parse(record.representative_results_snapshot) : null;
    } catch {}

    const totalLearningMinutes = rep?.totalLearningMinutes ?? (record.total_learning_seconds ? Math.round(record.total_learning_seconds / 60) : 0);
    const completedGames = record.completed_games ?? (rep?.completedGames ?? 0);
    const completedQuestions = record.total_questions ?? (rep?.totalQuestions ?? 0);
    const avgAccuracy = record.avg_accuracy ?? (rep?.avgAccuracy ?? 0);

    // 공개 요약(이메일/user_id/상세 게임 기록/오답/결제·문의 정보 미노출)
    // 비활성(revoked/superseded/expired) 시 상세 성과 숨김
    const publicSummary: any = {
      valid: isActive,
      type: 'certificate',
      status: record.status,
      certificate_number: record.certificate_number || '',
      holder_name_masked: maskName(record.holder_name),
      course_name: record.course_name || '',
      grade: record.grade || (rep?.grade || ''),
      completion_level: record.completion_level || '',
      issued_at: record.issued_at || '',
      issuer: record.affiliation || '코리언클릭 국제교육원',
      total_learning_minutes: isActive ? totalLearningMinutes : 0,
      completed_games: isActive ? completedGames : 0,
      completed_questions: isActive ? completedQuestions : 0,
      avg_accuracy: isActive ? avgAccuracy : 0,
      representative_results: isActive && rep ? {
        level: rep.level || '',
        grade: rep.grade || record.grade || '',
        completedGames: rep.completedGames ?? completedGames,
        totalQuestions: rep.totalQuestions ?? completedQuestions,
        avgAccuracy: rep.avgAccuracy ?? avgAccuracy,
        totalLearningMinutes,
        hasLevelAssessment: !!rep.hasLevelAssessment,
      } : null,
      revoked_at: record.revoked_at || null,
      revoked_reason: record.revoked_reason || null,
    };

    // 상세 성적표: 인증 사용자 == owner 또는 admin만
    if (wantDetail) {
      if (!isActive || isRevoked) {
        return Response.json({ ...publicSummary, detail: false, reason: 'revoked_no_detail' }, { status: 403 });
      }
      let user: any = null;
      try { user = await base44.auth.me(); } catch {}
      if (!user) return Response.json({ valid: false, reason: 'login_required' }, { status: 401 });
      const isOwner = user.id === record.owner_user_id;
      const isAdmin = user.role === 'admin';
      if (!isOwner && !isAdmin) {
        return Response.json({ valid: false, reason: 'forbidden' }, { status: 403 });
      }
      return Response.json({
        ...publicSummary,
        detail: true,
        holder_name: record.holder_name,
        english_name: record.english_name,
        nationality_label: record.nationality_label || '',
        education_period: record.education_period || '',
        representative_results_detail: rep ? {
          ...rep,
          learningDays: rep.learningDays ?? 0,
          gameTypes: Array.isArray(rep.gameTypes) ? rep.gameTypes : [],
        } : null,
      });
    }

    return Response.json(publicSummary);
  } catch (error) {
    return Response.json({ valid: false, reason: 'error', error: (error as Error).message });
  }
}