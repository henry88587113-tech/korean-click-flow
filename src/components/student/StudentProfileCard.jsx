import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Camera, UserPen, AlertTriangle, RefreshCw, Loader2 } from "lucide-react";
import { useUserProfile } from "@/hooks/useUserProfile";
import { useAuth } from "@/lib/AuthContext";
import { useToast } from "@/components/ui/use-toast";
import ProfileEditModal from "@/components/student/ProfileEditModal";

const LEVEL_LABELS = {
  beginner: "초급자",
  intermediate: "중급자",
  advanced: "고급자",
};

const PREMIUM_LABELS = {
  free: "무료",
  premium: "프리미엄",
  expired: "만료",
};

const LANGUAGE_LABELS = {
  ko: "한국어",
  en: "English",
};

const RANKING_LABELS = {
  public: "랭킹 공개",
  private: "랭킹 비공개",
};

export default function StudentProfileCard({ autoOpen = false, onProfileSaved }) {
  const {
    profile,
    profileCount,
    profileLoading,
    profileError,
    accountStatus,
    accountStatusCount,
    accountStatusLoading,
    saving,
    fetchProfile,
    createProfile,
    updateProfile,
  } = useUserProfile();
  const { toast } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const photoUrl = profile?.profile_image_url;
  const [photoError, setPhotoError] = useState(false);
  useEffect(() => {
    setPhotoError(false);
  }, [photoUrl]);

  // 프로필 필수 안내(게임 시작 차단)에서 넘어온 경우 저장 폼을 바로 열어준다.
  const autoOpenedRef = React.useRef(false);
  useEffect(() => {
    if (!autoOpen || autoOpenedRef.current) return;
    if (profileLoading || profileError) return;
    autoOpenedRef.current = true;
    setModalOpen(true);
  }, [autoOpen, profileLoading, profileError]);

  // 로그인 이메일: 인증된 계정의 user.email을 그대로 표시(별도 저장/복사 없음).
  const { user, isLoadingAuth } = useAuth();
  const emailValue = isLoadingAuth
    ? "확인 중"
    : user?.email
    ? user.email
    : "정보 없음";

  const isDuplicate = profileCount >= 2;
  const isNew = profileCount === 0;
  const mode = isNew ? "create" : "edit";

  const levelValue = accountStatusLoading
    ? "확인 전"
    : accountStatusCount === 0
    ? "확인 전"
    : accountStatusCount >= 2
    ? "계정 상태 확인 필요"
    : LEVEL_LABELS[accountStatus?.current_level] || "확인 전";

  const premiumValue = accountStatusLoading
    ? "확인 전"
    : accountStatusCount === 0
    ? "확인 전"
    : accountStatusCount >= 2
    ? "계정 상태 확인 필요"
    : PREMIUM_LABELS[accountStatus?.premium_status] || "확인 전";

  const handleSave = async (data) => {
    if (isDuplicate) return;
    const result =
      mode === "create"
        ? await createProfile(data)
        : await updateProfile(profile.id, data);

    if (result.ok) {
      setModalOpen(false);
      toast({ title: "저장되었습니다." });
      // 상위(대시보드) 프로필 상태를 갱신해 returnTo 복귀 판정이 최신값을 쓰도록 한다.
      if (typeof onProfileSaved === "function") onProfileSaved();
    } else {
      const failMessages = {
        unauthenticated: "로그인 정보가 만료되었습니다. 다시 로그인한 후 시도해 주세요.",
        invalid_payload: "입력한 프로필 정보를 확인한 후 다시 시도해 주세요.",
        internal_error: "프로필 저장 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      };
      toast({
        title: "저장 실패",
        description: failMessages[result?.error] || "잠시 후 다시 시도해 주세요.",
      });
    }
    // ProfileEditModal 이 저장 성공 여부를 보고 임시저장 데이터를 지울 수 있게 결과를 돌려준다.
    return result;
  };

  if (profileLoading) {
    return (
      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle className="text-slate-800">내 정보</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-sm">프로필을 불러오는 중...</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (profileError) {
    return (
      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle className="text-slate-800">내 정보</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-start gap-4">
            <p className="text-sm text-slate-600">
              프로필 정보를 불러오지 못했습니다.
              <br />
              잠시 후 다시 시도해 주세요.
            </p>
            <Button
              onClick={fetchProfile}
              variant="outline"
              className="rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              다시 시도
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">내 정보</CardTitle>
      </CardHeader>
      <CardContent>
        {isDuplicate && (
          <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <p className="text-sm font-medium text-amber-800">
              프로필 기록이 중복되어 확인이 필요합니다.
              <br />
              관리자에게 문의해 주세요.
            </p>
          </div>
        )}

        <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
          {/* 프로필 사진 영역 */}
          <div className="flex flex-col items-center gap-3">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-400">
              {photoUrl && !photoError ? (
                <img
                  src={photoUrl}
                  alt="프로필 사진"
                  className="h-full w-full object-cover"
                  onError={() => setPhotoError(true)}
                />
              ) : (
                <Camera className="h-8 w-8" />
              )}
            </div>
            <Button
              variant="outline"
              onClick={() => setModalOpen(true)}
              disabled={isDuplicate}
              className="rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Camera className="mr-2 h-4 w-4" />
              사진 변경
            </Button>
          </div>

          {/* 정보 영역 */}
          <div className="flex-1">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              <InfoItem label="닉네임" value={profile?.nickname || "설정되지 않음"} />
              <InfoItem label="로그인 이메일" value={emailValue} valueClassName="break-all" />
              <InfoItem
                label="화면 언어"
                value={
                  profile?.ui_language
                    ? LANGUAGE_LABELS[profile.ui_language] || profile.ui_language
                    : "설정되지 않음"
                }
              />
              <InfoItem label="국가" value={profile?.country_code || "데이터 없음"} />
              <InfoItem label="모국어" value={profile?.native_language || "데이터 없음"} />
              <InfoItem label="시간대" value={profile?.timezone || "데이터 없음"} />
              <InfoItem
                label="랭킹 공개"
                value={
                  profile?.ranking_visibility
                    ? RANKING_LABELS[profile.ranking_visibility] ||
                      profile.ranking_visibility
                    : "설정되지 않음"
                }
              />
              <InfoItem label="현재 레벨" value={levelValue} />
              <InfoItem label="프리미엄 상태" value={premiumValue} />
            </dl>

            <div className="mt-6">
              {isNew ? (
                <Button
                  onClick={() => setModalOpen(true)}
                  className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white sm:w-auto"
                >
                  <UserPen className="mr-2 h-4 w-4" />
                  프로필 생성
                </Button>
              ) : (
                <Button
                  onClick={() => setModalOpen(true)}
                  disabled={isDuplicate}
                  variant="outline"
                  className="w-full rounded-xl border-blue-200 text-blue-700 hover:bg-blue-50 disabled:opacity-50 sm:w-auto"
                >
                  <UserPen className="mr-2 h-4 w-4" />
                  프로필 수정
                </Button>
              )}
            </div>
          </div>
        </div>
      </CardContent>

      <ProfileEditModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        initial={profile}
        mode={mode}
        saving={saving}
        onSave={handleSave}
      />
    </Card>
  );
}

function InfoItem({ label, value, valueClassName }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`mt-1 break-words text-sm font-semibold text-slate-700 ${valueClassName || ""}`}>
        {value}
      </dd>
    </div>
  );
}