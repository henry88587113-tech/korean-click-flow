import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { computeStudentCardEligibility } from "@/lib/studentCardEligibility";
import { effectiveOwnerId } from "@/lib/ownerId";

const SESSION_BATCH_SIZE = 500;
const SESSION_MAX_PAGES = 100;

/**
 * 관리자 전용: 학생별 학생증 자격(eligibility) 계산 훅 (읽기 전용).
 * computeStudentCardEligibility(shared 엔진)로 학생별 자격을 계산한다.
 *
 * 조회 대상 (기존 Entity, 읽기 전용):
 * - LearningSession / LevelAssessment / UserProfile / User
 * - UserAccountStatus / StudentCardApplication / StudentCard
 *
 * 반환: { students: [{ userId, nickname, isOwnerAdmin, eligibility }], loading, error, refetch }
 *  - eligibility.status: gate_locked | learning_in_progress | eligible | submitted | under_review | issued | expired | revoked
 *  - eligibility.metCount / totalRequirements / missingRequirements
 */
export function useAdminStudentCardEligibility() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const allSessions = [];
      const seenIds = new Set();
      let skip = 0;
      let reachedMax = false;
      for (let page = 0; page < SESSION_MAX_PAGES; page++) {
        const batch = await base44.entities.LearningSession.filter({}, "created_date", SESSION_BATCH_SIZE, skip);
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
      if (reachedMax) {
        setError(true);
        setLoading(false);
        return;
      }

      const [assessments, profiles, users, accountStatuses, applications, cards] = await Promise.all([
        base44.entities.LevelAssessment.list("-created_date", 500),
        base44.entities.UserProfile.list("-created_date", 500),
        base44.entities.User.list("-created_date", 500),
        base44.entities.UserAccountStatus.list("-created_date", 500),
        base44.entities.StudentCardApplication.list("-created_date", 500),
        base44.entities.StudentCard.list("-created_date", 500),
      ]);

      const groupByOwner = (arr, key) => {
        const m = new Map();
        for (const r of arr || []) {
          const uid = r[key];
          if (!uid) continue;
          if (!m.has(uid)) m.set(uid, []);
          m.get(uid).push(r);
        }
        return m;
      };

      const sessionsByUser = groupByOwner(
        allSessions.map((s) => ({ ...s, __owner_id: effectiveOwnerId(s) })),
        "__owner_id"
      );
      const assessmentsByUser = groupByOwner(assessments, "created_by_id");
      const profileByUser = groupByOwner(profiles, "created_by_id");
      const statusByUser = groupByOwner(accountStatuses, "owner_user_id");
      const appsByUser = groupByOwner(applications, "owner_user_id");
      const cardsByUser = groupByOwner(cards, "owner_user_id");

      const userMap = new Map();
      for (const u of users || []) userMap.set(u.id, u);

      // 대상 사용자: 세션/프로필/계정상태/신청/카드 중 하나라도 있는 사용자
      const candidateIds = new Set();
      for (const uid of sessionsByUser.keys()) candidateIds.add(uid);
      for (const uid of profileByUser.keys()) candidateIds.add(uid);
      for (const uid of statusByUser.keys()) candidateIds.add(uid);
      for (const uid of appsByUser.keys()) candidateIds.add(uid);
      for (const uid of cardsByUser.keys()) candidateIds.add(uid);

      const list = [];
      for (const userId of candidateIds) {
        const u = userMap.get(userId) || {};
        const profile = profileByUser.get(userId)?.[0] || null;
        const accountStatus = statusByUser.get(userId)?.[0] || null;
        const userApps = appsByUser.get(userId) || [];
        const userCards = cardsByUser.get(userId) || [];
        const pendingApp =
          userApps.find((a) => ["submitted", "under_review", "approved"].includes(a.status)) || null;
        const activeCard = userCards.find((c) => c.status === "active") || null;
        const anyCard = userCards.length > 0;

        const eligibility = computeStudentCardEligibility({
          sessions: sessionsByUser.get(userId) || [],
          assessments: assessmentsByUser.get(userId) || [],
          profile,
          accountStatus,
          userCreatedAt: u.created_date,
          isOwnerAdmin: u.role === "admin",
          existingState: {
            applicationStatus: pendingApp?.status || null,
            cardStatus: activeCard?.status || (anyCard ? "revoked" : null),
            cardExpiresAt: activeCard?.expires_at || null,
          },
        });

        list.push({
          userId,
          nickname: profile?.nickname || "닉네임 미설정",
          isOwnerAdmin: u.role === "admin",
          eligibility,
        });
      }

      // 충족 조건 수 내림차순, 관리자는 하단
      list.sort((a, b) => {
        if (a.isOwnerAdmin !== b.isOwnerAdmin) return a.isOwnerAdmin ? 1 : -1;
        return (b.eligibility?.metCount || 0) - (a.eligibility?.metCount || 0);
      });

      setStudents(list);
    } catch (e) {
      setError(true);
      setStudents([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return { students, loading, error, refetch: fetchAll };
}