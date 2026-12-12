import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";

/**
 * 로그인한 사용자의 UserProfile과 UserAccountStatus를 조회·생성·수정하는 훅.
 * - UserProfile: RLS로 본인 기록만 반환됨 (0/1/2+ 케이스 처리)
 * - UserAccountStatus: 읽기 전용 (생성·수정·삭제하지 않음)
 */
export function useUserProfile({ enabled = true } = {}) {
  const [profile, setProfile] = useState(null);
  const [profileCount, setProfileCount] = useState(0);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(false);

  const [accountStatus, setAccountStatus] = useState(null);
  const [accountStatusCount, setAccountStatusCount] = useState(0);
  const [accountStatusLoading, setAccountStatusLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const fetchProfile = useCallback(async () => {
    if (!enabled) {
      setProfileLoading(false);
      return;
    }
    setProfileLoading(true);
    setProfileError(false);
    try {
      // 관리자 계정은 RLS로 전체 사용자 프로필이 반환될 수 있으므로
      // 반드시 현재 로그인 사용자 id와 created_by_id가 일치하는 본인 프로필만 사용한다.
      const me = await base44.auth.me();
      const currentUserId = me?.id || null;
      const records = await base44.entities.UserProfile.list("-created_date", 100);
      const selfProfiles = currentUserId
        ? records.filter((r) => String(r.created_by_id || "") === String(currentUserId))
        : [];
      setProfileCount(selfProfiles.length);
      // 목록이 created_date 내림차순이므로 첫 번째가 본인 최신 프로필이다.
      setProfile(selfProfiles[0] || null);
    } catch (e) {
      setProfileError(true);
      setProfileCount(0);
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }, [enabled]);

  const fetchAccountStatus = useCallback(async () => {
    if (!enabled) {
      setAccountStatusLoading(false);
      return;
    }
    setAccountStatusLoading(true);
    try {
      const records = await base44.entities.UserAccountStatus.list("-created_date", 100);
      setAccountStatusCount(records.length);
      setAccountStatus(records[0] || null);
    } catch (e) {
      setAccountStatusCount(0);
      setAccountStatus(null);
    } finally {
      setAccountStatusLoading(false);
    }
  }, [enabled]);

  const fetchAll = useCallback(() => {
    fetchProfile();
    fetchAccountStatus();
  }, [fetchProfile, fetchAccountStatus]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // 프로필 저장은 서버 권위 함수(saveUserProfile)에서 수행한다.
  // - 중복 UserProfile 생성 방지(서버가 본인 기준 update/create 판정)
  // - 최초 프로필 완료 전환 시 관리자 자동 알림 1회 생성(중복 방지)
  const createProfile = useCallback(
    async (data) => {
      setSaving(true);
      try {
        const res = await base44.functions.invoke("saveUserProfile", { profileData: data });
        const r = res?.data ?? res;
        if (!r || r.ok === false) {
          return {
            ok: false,
            error: r?.error || "request_failed",
            message: r?.message || "",
          };
        }
        await fetchProfile();
        return { ok: true };
      } catch (e) {
        return {
          ok: false,
          error:
            e?.response?.data?.error ||
            e?.data?.error ||
            e?.code ||
            "request_failed",
          message:
            e?.response?.data?.message ||
            e?.data?.message ||
            e?.message ||
            "",
        };
      } finally {
        setSaving(false);
      }
    },
    [fetchProfile]
  );

  const updateProfile = useCallback(
    async (id, data) => {
      setSaving(true);
      try {
        const res = await base44.functions.invoke("saveUserProfile", { profileData: data });
        const r = res?.data ?? res;
        if (!r || r.ok === false) {
          return {
            ok: false,
            error: r?.error || "request_failed",
            message: r?.message || "",
          };
        }
        await fetchProfile();
        return { ok: true };
      } catch (e) {
        return {
          ok: false,
          error:
            e?.response?.data?.error ||
            e?.data?.error ||
            e?.code ||
            "request_failed",
          message:
            e?.response?.data?.message ||
            e?.data?.message ||
            e?.message ||
            "",
        };
      } finally {
        setSaving(false);
      }
    },
    [fetchProfile]
  );

  return {
    profile,
    profileCount,
    profileLoading,
    profileError,
    accountStatus,
    accountStatusCount,
    accountStatusLoading,
    saving,
    fetchProfile,
    fetchAccountStatus,
    fetchAll,
    createProfile,
    updateProfile,
  };
}