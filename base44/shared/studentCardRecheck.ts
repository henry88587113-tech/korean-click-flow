/**
 * 학생증 발급 서버 재검증 헬퍼 (shared).
 * reviewStudentCardApplication(approve) 및 issueStudentCard(issue)에서 호출.
 *
 * 정책:
 * - 신청 시 eligibility snapshot이 충족(allRequirementsMet=true)이었다면
 *   승인·발급은 신청 후 30일 이내까지 snapshot 기준 허용(재검증 생략).
 * - 30일 초과 시 서버 재검증 필수.
 * - 재검증 시 gatePassed && allRequirementsMet 모두 충족해야 통과.
 *
 * 릴레이/LearningSession 쓰기/랭킹/학습이력은 수정하지 않는다(읽기 전용).
 */
import { computeStudentCardEligibility } from "./studentCardEligibility.ts";

export async function fetchApplicantEligibility(base44, ownerUserId, now = new Date()) {
  // 소유자 스코프 dual-filter: legacy(created_by_id) + new(owner_user_id) 세션을
  // 모두 페이징 조회한다(service-role, owner-scoped 쿼리라 데이터 누출 없음).
  const sessions: any[] = [];
  const seenSessionIds = new Set<string>();
  for (const ownerField of ["created_by_id", "owner_user_id"] as const) {
    let skip = 0;
    for (let page = 0; page < 100; page++) {
      const batch = await base44.asServiceRole.entities.LearningSession.filter(
        { [ownerField]: ownerUserId },
        "created_date",
        500,
        skip
      );
      const arr = Array.isArray(batch) ? batch : [];
      for (const item of arr) {
        if (item?.id && !seenSessionIds.has(item.id)) {
          seenSessionIds.add(item.id);
          sessions.push(item);
        }
      }
      if (arr.length < 500) break;
      skip += 500;
    }
  }

  const [assessments, profiles, statuses] = await Promise.all([
    base44.entities.LevelAssessment.filter({ created_by_id: ownerUserId }),
    base44.entities.UserProfile.filter({ created_by_id: ownerUserId }),
    base44.entities.UserAccountStatus.filter({ owner_user_id: ownerUserId }),
  ]);

  const profile = (Array.isArray(profiles) ? profiles : [])[0] || null;
  const accountStatus = (Array.isArray(statuses) ? statuses : [])[0] || null;

  let userCreatedAt: string | undefined;
  let isOwnerAdmin = false;
  try {
    const user = await base44.entities.User.get(ownerUserId);
    userCreatedAt = user?.created_date;
    isOwnerAdmin = user?.role === "admin";
  } catch {
    // User 조회 실패 시 signupDays=null(데이터 부족) 처리
  }

  return computeStudentCardEligibility({
    sessions,
    assessments: Array.isArray(assessments) ? assessments : [],
    profile,
    accountStatus,
    userCreatedAt,
    isOwnerAdmin,
    now,
  });
}

/**
 * snapshot grace: 신청 시 충족했고 신청 후 30일 이내면 재검증 생략 허용.
 */
export function snapshotGraceApplies(application: any, now = new Date()): boolean {
  if (!application?.submitted_at) return false;
  let snapshot: any = null;
  try {
    snapshot = application.eligibility_snapshot_json
      ? JSON.parse(application.eligibility_snapshot_json)
      : null;
  } catch {
    return false;
  }
  if (!snapshot || snapshot.allRequirementsMet !== true) return false;
  const submittedMs = new Date(application.submitted_at).getTime();
  if (!submittedMs) return false;
  const ageDays = (now.getTime() - submittedMs) / 86400000;
  return ageDays <= 30;
}