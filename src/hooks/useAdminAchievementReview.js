import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { computeAchievementStats } from "@/lib/achievementStats";
import { effectiveOwnerId } from "@/lib/ownerId";

const SESSION_BATCH_SIZE = 500;
const SESSION_MAX_PAGES = 100;

/**
 * 관리자 전용 학생별 학습 성취 현황 조회 훅 (읽기 전용).
 * AdminRoute를 통과한 관리자 화면에서만 사용.
 *
 * 조회 대상 (기존 Entity 재사용, 읽기 전용):
 * - LearningSession (전체, 페이지네이션)
 * - LevelAssessment (전체)
 * - UserProfile (전체, nickname + timezone)
 * - User (전체, role 확인용)
 *
 * 사용자별로 AchievementStats를 계산하여 반환.
 * 관리자 역할의 사용자는 isOwnerAdmin=true로 전달하여
 * 학습 통계에서 제외(관리자 테스트 기록).
 *
 * 승인·발급 기능은 포함하지 않음.
 * 개인정보: nickname만 포함, email/userId/full_name은 미포함.
 */
export function useAdminAchievementReview() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      // LearningSession 전체 조회 (페이지네이션)
      const allSessions = [];
      const seenIds = new Set();
      let skip = 0;
      let reachedMax = false;

      for (let page = 0; page < SESSION_MAX_PAGES; page++) {
        const batch = await base44.entities.LearningSession.filter(
          {},
          "created_date",
          SESSION_BATCH_SIZE,
          skip
        );
        const safeBatch = Array.isArray(batch) ? batch : [];
        for (const r of safeBatch) {
          if (r?.id && !seenIds.has(r.id)) {
            seenIds.add(r.id);
            allSessions.push(r);
          }
        }
        if (safeBatch.length < SESSION_BATCH_SIZE) break;
        skip += SESSION_BATCH_SIZE;
        if (page === SESSION_MAX_PAGES - 1) reachedMax = true;
      }

      if (reachedMax) {
        setError(true);
        setLoading(false);
        return;
      }

      // LevelAssessment, UserProfile, User 병렬 조회
      const [assessments, profiles, users] = await Promise.all([
        base44.entities.LevelAssessment.list("-created_date", 500),
        base44.entities.UserProfile.list("-created_date", 500),
        base44.entities.User.list("-created_date", 500),
      ]);

      // 사용자 역할 매핑 (관리자 여부 확인)
      const userRoleMap = new Map();
      for (const u of users || []) {
        userRoleMap.set(u.id, u.role);
      }

      // 세션을 소유자(legacy created_by_id / new owner_user_id)로 그룹화
      const sessionsByUser = new Map();
      for (const s of allSessions) {
        const uid = effectiveOwnerId(s);
        if (!uid) continue;
        if (!sessionsByUser.has(uid)) sessionsByUser.set(uid, []);
        sessionsByUser.get(uid).push(s);
      }

      // 평가를 created_by_id로 그룹화
      const assessmentsByUser = new Map();
      for (const a of assessments || []) {
        const uid = a.created_by_id;
        if (!uid) continue;
        if (!assessmentsByUser.has(uid)) assessmentsByUser.set(uid, []);
        assessmentsByUser.get(uid).push(a);
      }

      // UserProfile을 created_by_id로 매핑
      const profileByUser = new Map();
      for (const p of profiles || []) {
        if (p.created_by_id) profileByUser.set(p.created_by_id, p);
      }

      // 사용자별 통계 계산
      const studentList = [];
      for (const [userId, userSessions] of sessionsByUser) {
        const profile = profileByUser.get(userId);
        const nickname = profile?.nickname || "닉네임 미설정";
        const timezone = profile?.timezone || "Asia/Seoul";
        const userRole = userRoleMap.get(userId);
        const isOwnerAdmin = userRole === "admin";
        const userAssessments = assessmentsByUser.get(userId) || [];
        const stats = computeAchievementStats(
          userSessions,
          userAssessments,
          timezone,
          { isOwnerAdmin }
        );
        studentList.push({ userId, nickname, stats, isOwnerAdmin });
      }

      // 완료 게임 수 내림차순 정렬
      studentList.sort((a, b) => b.stats.completedGames - a.stats.completedGames);

      setStudents(studentList);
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