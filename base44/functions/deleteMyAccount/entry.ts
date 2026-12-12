import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// C-4A 회원탈퇴(계정삭제) — 부분삭제 안전장치 적용.
// 본인확인: auth.me() 기준으로만 현재 로그인 사용자를 확정한다(클라이언트의 id/email/owner 전달은 받지 않는다).
//
// PRE-FLIGHT: 데이터 purge를 단 1건도 시작하기 전에 아래를 모두 확인한다.
//   1) 인증 사용자 + uid
//   2) User 레코드 존재 및 접근 가능
//   3) 삭제 불가 계정(앱 owner/builder 등 플랫폼 협업자 계정) 여부
//      실측 근거: builder 계정은 User 레코드에 collaborator_role('editor' 등)이 있고 direct_role이 null.
//      일반 가입자는 collaborator_role=null, direct_role='user'. 협업자 계정은 User.delete가
//      플랫폼 가드("You cannot delete the owner of the app")로 차단되므로 purge 전에 차단한다.
//      (email 하드코딩 없음 — 서버가 읽은 실제 권한 필드만 사용)
//      참고: User.delete의 사이드이펙트 없는 dry-run은 제공되지 않으므로, 플랫폼 가드에 걸리는
//      알려진 계정군(협업자)을 필드 기반으로 선별 차단하는 것이 실질 pre-flight다.
// 삭제 불가 계정: purge 0건, UserConsent 포함 어떤 데이터도 삭제하지 않고
//   { ok:false, error:'account_not_deletable' } 를 반환한다(화면에는 일반 안내만 노출).
// 모든 deleteMany는 명시적 owner 조건을 갖는다(owner 조건 없는 전체 삭제 금지).
// 데이터 정리 단계가 하나라도 실패하면 Auth 계정을 삭제하지 않고 실패 응답(재시도 가능, 단계는 멱등).
// 최종 단계: 서비스 역할로 User 레코드를 삭제한다 — Base44 공식 사용자 삭제 경로
// (서비스 역할의 User.delete는 앱 사용자 auth 계정을 완전 삭제한다. 삭제 계정에는 휴지통이 없다).
//
// 원자성: Base44는 DB purge + Auth delete를 하나의 transaction으로 묶는 공식 기능을 제공하지 않는다.
// 임의 transaction을 만들지 않고, purge 각 단계는 멱등, Auth 삭제 실패 시 재시도 가능 상태를 유지한다.

const NOT_DELETABLE = { ok: false, error: 'account_not_deletable' };

export default async function (req) {
  const base44 = createClientFromRequest(req);
  const user = await base44.auth.me();
  if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

  const uid = user.id;
  const service = base44.asServiceRole;

  // ===== PRE-FLIGHT (여기서 실패하면 purge 0건) =====
  let userRecord = null;
  try {
    userRecord = await service.entities.User.get(uid);
  } catch {
    userRecord = null;
  }
  if (!userRecord) {
    // User 레코드를 읽지 못하면 삭제 가능 여부를 판별할 수 없으므로 안전 쪽으로 차단한다.
    return Response.json(NOT_DELETABLE, { status: 403 });
  }
  const isNotDeletable = Boolean(
    userRecord.collaborator_role || userRecord.collaborator_source
  );
  if (isNotDeletable) {
    return Response.json(NOT_DELETABLE, { status: 403 });
  }

  // ===== DATA PURGE (owner 조건 있는 삭제만) =====
  const cleaned = [];
  const failures = [];

  const purge = async (name, filter) => {
    try {
      await service.entities[name].deleteMany(filter);
      cleaned.push(name);
    } catch (e) {
      failures.push({ entity: name, message: String(e?.message || e) });
    }
  };

  // 1) 개인정보/계정 부수 데이터
  await purge('UserConsent', { owner_user_id: uid });
  await purge('UserAccountStatus', { owner_user_id: uid });
  await purge('UserProfile', { created_by_id: uid });
  await purge('PremiumEntitlement', { owner_user_id: uid });
  await purge('CertificateRecord', { owner_user_id: uid });
  await purge('StudentCardApplication', { owner_user_id: uid });
  await purge('StudentCard', { owner_user_id: uid });

  // 2) 파트너/문의/후기
  await purge('PartnerApplication', { owner_user_id: uid });
  await purge('StudentPartner', { owner_user_id: uid });
  await purge('PartnerReferral', { owner_user_id: uid });
  await purge('SupportInquiry', { requester_user_id: uid });
  await purge('BugReport', { owner_user_id: uid });
  // 후기(Review)는 공개 데이터지만 본문이 작성자가 직접 입력한 텍스트라 익명화 대신 본인 기록을 삭제한다.
  await purge('Review', { owner_user_id: uid });
  await purge('ReviewReport', { reporter_user_id: uid });
  await purge('ReviewHelpfulVote', { voter_user_id: uid });

  // 3) 학습/게임 기록 (owner_user_id 우선, legacy created_by_id 병행)
  const ownership = { $or: [{ owner_user_id: uid }, { created_by_id: uid }] };
  await purge('GameAttempt', { owner_user_id: uid });
  await purge('VerificationAudit', { owner_user_id: uid });
  await purge('LearningSession', ownership);
  await purge('GameSession', ownership);
  await purge('GameAnswer', ownership);
  await purge('LevelAssessment', { created_by_id: uid });

  // LevelAssessmentAnswer는 assessment_id 연결이라 본인 평가 ID로만 삭제한다.
  const assessments = await service.entities.LevelAssessment.filter(
    { created_by_id: uid },
    { fields: ['id'] }
  );
  const assessmentIds = (assessments.items || []).map((r) => r.id);
  if (assessmentIds.length > 0) {
    await purge('LevelAssessmentAnswer', { assessment_id: { $in: assessmentIds } });
  } else {
    cleaned.push('LevelAssessmentAnswer');
  }

  // 4) 문제 노출/발급 이력
  await purge('QuestionSeen', { owner_user_id: uid });
  await purge('QuestionIssueReport', { reporter_user_id: uid });
  await purge('ImageWordTypingSeen', { owner_user_id: uid });
  await purge('ImageWordTypingCycle', { owner_user_id: uid });
  await purge('ImageWordTypingIssuance', { owner_user_id: uid });
  await purge('SentenceOrderCycle', { owner_user_id: uid });
  await purge('SentenceOrderIssuance', { owner_user_id: uid });
  await purge('SentenceChainWrongNote', { owner_user_id: uid });
  await purge('WordRushSession', { owner_user_id: uid });
  await purge('WordRushEntry', { owner_user_id: uid });

  // 5) 교재 학습기록
  await purge('TextbookStudySession', { owner_user_id: uid });
  await purge('TextbookLearningProgress', { owner_user_id: uid });
  await purge('TextbookBookmark', { owner_user_id: uid });
  await purge('TextbookLike', { owner_user_id: uid });
  await purge('TextbookComment', { owner_user_id: uid });
  await purge('TextbookView', { owner_user_id: uid });

  // 6) 분석/방문/알림 읽음
  await purge('AnalyticsUserTag', { owner_user_id: uid });
  await purge('UserSignupAttribution', { owner_user_id: uid });
  await purge('VisitorSession', { user_id: uid });
  await purge('VisitorPresence', { user_id: uid });
  await purge('NotificationRead', { created_by_id: uid });
  await purge('FreeEducationAdminNote', { owner_user_id: uid });

  if (failures.length > 0) {
    // 부분 실패: Auth 계정은 삭제하지 않는다. 사용자는 재시도할 수 있고(멱등), 실패 내역은 로그로만 남긴다.
    console.error('deleteMyAccount data cleanup failures:', JSON.stringify(failures));
    return Response.json({ ok: false, stage: 'data_cleanup' }, { status: 500 });
  }

  // ===== AUTH ACCOUNT DELETE (Base44 공식 경로) =====
  try {
    await service.entities.User.delete(uid);
  } catch (e) {
    // 성공 응답 금지. 이미 삭제된 데이터를 복구했다고 보고하지 않는다.
    console.error('deleteMyAccount account deletion failed:', String(e?.message || e));
    return Response.json({ ok: false, stage: 'account_delete' }, { status: 500 });
  }

  return Response.json({ ok: true, cleaned });
}