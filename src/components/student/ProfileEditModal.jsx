import React, { useState, useEffect, useRef } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Image } from "@/components/ui/image";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { base44 } from "@/api/base44Client";
import { isProfileComplete } from "@/lib/membershipAccess";
import { useI18n } from "@/i18n/I18nContext";
import ProfileCountrySelect from "@/components/profile/ProfileCountrySelect";
import { isValidIsoCountryCode, toIsoCountryCode } from "@/lib/profileCountry";
import {
  MAX_PROFILE_PHOTO_INPUT_BYTES,
  compressProfilePhotoFile,
  isImageFile,
  dataUrlBytes,
} from "@/lib/profilePhoto";
import {
  loadProfileDraft,
  saveProfileDraft,
  clearProfileDraft,
} from "@/lib/profileDraft";

const LANGUAGE_OPTIONS = [
  { value: "ko", label: "한국어" },
  { value: "en", label: "English" },
];

// 임시저장 데이터에서 값이 없을 때 문자열로 안전하게 꺼낸다.
const str = (v) => (typeof v === "string" ? v : "");

export default function ProfileEditModal({
  open,
  onOpenChange,
  initial,
  mode,
  saving,
  onSave,
}) {
  const { t } = useI18n();
  const RANKING_OPTIONS = [
    { value: "public", label: t("p2.profile.rankingPublic") },
    { value: "private", label: t("p2.profile.rankingPrivate") },
  ];
  const [nickname, setNickname] = useState("");
  const [uiLanguage, setUiLanguage] = useState("ko");
  const [rankingVisibility, setRankingVisibility] = useState("public");
  const [countryCode, setCountryCode] = useState("");
  const [nativeLanguage, setNativeLanguage] = useState("");
  const [timezone, setTimezone] = useState("");
  const [englishName, setEnglishName] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [photoError, setPhotoError] = useState(false);
  const [photoBytes, setPhotoBytes] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [draftNote, setDraftNote] = useState("");
  const fileInputRef = useRef(null);
  const uploadSeqRef = useRef(0);

  // 임시저장 값이 있으면 그 내용으로 채우고, 없으면 기존 프로필(또는 빈 값)으로 채운다.
  useEffect(() => {
    if (!open) return;
    const draft = loadProfileDraft();
    const useDraft = draft && (!draft.mode || draft.mode === mode);
    if (useDraft) {
      setNickname(str(draft.nickname));
      setUiLanguage(str(draft.uiLanguage) || "ko");
      setRankingVisibility(str(draft.rankingVisibility) || "public");
      setCountryCode(str(draft.countryCode));
      setNativeLanguage(str(draft.nativeLanguage));
      setTimezone(str(draft.timezone));
      setEnglishName(str(draft.englishName));
      setProfileImageUrl(str(draft.profileImageUrl));
      setPhotoBytes(dataUrlBytes(str(draft.profileImageUrl)));
      setDraftNote(t("p2.profile.draftRestored"));
    } else {
      setNickname(initial?.nickname || "");
      setUiLanguage(initial?.ui_language || "ko");
      setRankingVisibility(initial?.ranking_visibility || "public");
      // 기존 저장값은 그대로 보존하고, 3자리 코드·국가명처럼 오래된 값만 ISO2로 변환한다.
      const savedCountry = initial?.country_code || "";
      setCountryCode(
        toIsoCountryCode(savedCountry) || String(savedCountry).trim().toUpperCase()
      );
      setNativeLanguage(initial?.native_language || "");
      setTimezone(initial?.timezone || "");
      setEnglishName(initial?.english_name || "");
      setProfileImageUrl(initial?.profile_image_url || "");
      setPhotoBytes(dataUrlBytes(initial?.profile_image_url));
      setDraftNote("");
    }
    setError("");
    setPhotoError(false);
    setDirty(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [open, initial, mode, t]);

  const buildDraft = () => ({
    mode,
    nickname,
    englishName,
    uiLanguage,
    rankingVisibility,
    countryCode,
    nativeLanguage,
    timezone,
    profileImageUrl,
  });

  // 입력이 바뀌면 0.5초 뒤 자동 임시저장 (실수로 닫거나 새로고침해도 날아가지 않게).
  useEffect(() => {
    if (!open || !dirty) return undefined;
    const timer = setTimeout(() => {
      const hasAny =
        nickname.trim() ||
        englishName.trim() ||
        profileImageUrl ||
        nativeLanguage.trim() ||
        timezone.trim();
      if (!hasAny) return;
      const saved = saveProfileDraft(buildDraft());
      if (saved) setDraftNote(t("p2.profile.draftAutoSaved"));
    }, 500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dirty, nickname, englishName, uiLanguage, rankingVisibility, countryCode, nativeLanguage, timezone, profileImageUrl, t]);

  const handleSaveDraft = () => {
    const saved = saveProfileDraft(buildDraft());
    setDraftNote(saved ? t("p2.profile.draftSaved") : t("common.error"));
  };

  const handleRemovePhoto = () => {
    // 업로드가 진행 중이면 그 결과를 무시한다.
    uploadSeqRef.current += 1;
    setProfileImageUrl("");
    setPhotoBytes(0);
    setPhotoError(false);
    setError("");
    setUploading(false);
    setDirty(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleImageChange = async (e) => {
    const input = e.target;
    const file = input?.files?.[0];
    if (!file) return;
    setPhotoError(false);
    if (!isImageFile(file)) {
      setError(t("p2.profile.photoFormatFail"));
      input.value = "";
      return;
    }
    if (file.size > MAX_PROFILE_PHOTO_INPUT_BYTES) {
      setError(t("p2.profile.photoSizeLimit"));
      input.value = "";
      return;
    }
    const seq = uploadSeqRef.current + 1;
    uploadSeqRef.current = seq;
    setUploading(true);
    setError("");
    setDraftNote("");
    try {
      // 폰 카메라 원본(최대 20MB)도 긴 변 512px JPEG로 자동 압축한 뒤 올린다.
      let uploadFile = file;
      let compressedBytes = 0;
      try {
        const out = await compressProfilePhotoFile(file);
        uploadFile = out.file;
        compressedBytes = out.bytes;
      } catch (err) {
        // 브라우저가 원본 형식을 못 읽더라도 700KB 이하면 원본으로 한 번 시도한다.
        if (err?.message === "not_image" || file.size > 600 * 1024) throw err;
      }
      if (uploadSeqRef.current !== seq) return;
      const res = await base44.integrations.Core.UploadFile({ file: uploadFile });
      const url = res?.file_url || res?.data?.file_url;
      if (!url) throw new Error("upload fail");
      if (uploadSeqRef.current !== seq) return;
      setProfileImageUrl(url);
      setPhotoBytes(compressedBytes || dataUrlBytes(url));
      setPhotoError(false);
      setDirty(true);
    } catch (err) {
      if (uploadSeqRef.current !== seq) return;
      const decodeFail =
        err?.message === "image_decode_failed" ||
        err?.message === "not_image" ||
        err?.message === "canvas_failed";
      setError(
        decodeFail ? t("p2.profile.photoCompressFail") : t("p2.profile.photoUploadFail")
      );
    } finally {
      if (uploadSeqRef.current === seq) setUploading(false);
      if (input) input.value = "";
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (uploading) {
      setError(t("p2.profile.uploading"));
      return;
    }
    const trimmed = nickname.trim();
    if (!trimmed) {
      setError(t("p2.profile.nicknameRequired"));
      return;
    }
    if (trimmed.length > 30) {
      setError(t("p2.profile.nicknameTooLong"));
      return;
    }
    if (!englishName.trim()) {
      setError(t("p2.profile.officialNameRequired"));
      return;
    }
    // 목록에 없는 코드는 저장하지 않는다(잘못된 국가 코드 입력 방지).
    if (!isValidIsoCountryCode(countryCode)) {
      setError(t("p2.profile.countryRequired"));
      return;
    }
    if (!profileImageUrl.trim()) {
      setPhotoError(true);
      setError(t("p2.profile.photoRequired"));
      return;
    }

    const data = {
      nickname: trimmed,
      english_name: englishName.trim(),
      country_code: countryCode,
      profile_image_url: profileImageUrl,
      ui_language: uiLanguage,
      ranking_visibility: rankingVisibility,
    };
    data.native_language = nativeLanguage.trim();
    if (timezone.trim()) data.timezone = timezone.trim();

    if (mode === "create") {
      data.profile_completed = isProfileComplete(data).complete;
      data.schema_version = 1;
    } else {
      data.profile_completed = isProfileComplete(data).complete;
    }

    const result = await onSave(data);
    // 저장이 성공하면 임시저장 데이터를 지운다.
    if (result?.ok) {
      clearProfileDraft();
      setDraftNote("");
      setDirty(false);
    }
  };

  // 혹시 사전에 common.optional 이 없더라도 키 문자열이 그대로 노출되지 않게 폴백.
  const optionalRaw = t("common.optional");
  const optionalLabel = optionalRaw && optionalRaw !== "common.optional" ? optionalRaw : "";
  const compressedKb = photoBytes > 0 ? Math.max(1, Math.round(photoBytes / 1024)) : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? t("p2.profile.createTitle") : t("p2.profile.editTitle")}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nickname">{t("profile.nickname")} {t("p2.profile.requiredMark")}</Label>
            <Input
              id="nickname"
              value={nickname}
              onChange={(e) => { setNickname(e.target.value); setDirty(true); }}
              maxLength={30}
              placeholder={t("p2.profile.nicknamePlaceholder")}
              disabled={saving}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="englishName">{t("p2.profile.officialNameEnglish")} {t("p2.profile.requiredMark")}</Label>
            <Input
              id="englishName"
              value={englishName}
              onChange={(e) => { setEnglishName(e.target.value); setDirty(true); }}
              maxLength={60}
              placeholder={t("p2.profile.officialNamePlaceholder")}
              disabled={saving}
            />
            <p className="text-xs text-slate-500">
              {t("p2.profile.officialNameHelper")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="profileImage">{t("profile.photo")} {t("p2.profile.requiredMark")}</Label>
            <div className="flex items-center gap-3">
              <div className="relative h-16 w-16 shrink-0">
                <div
                  className={`h-16 w-16 overflow-hidden rounded-full border bg-slate-50 ${
                    photoError ? "border-red-500 ring-2 ring-red-500/40" : "border-slate-200"
                  }`}
                >
                  {profileImageUrl ? (
                    <Image
                      src={profileImageUrl}
                      alt={t("p2.profile.previewAlt")}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                      {t("p2.profile.noPhoto")}
                    </div>
                  )}
                </div>
                {profileImageUrl ? (
                  <button
                    type="button"
                    data-testid="profile-photo-remove"
                    aria-label={t("p2.profile.photoRemove")}
                    title={t("p2.profile.photoRemove")}
                    onClick={handleRemovePhoto}
                    disabled={saving}
                    className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 shadow-sm transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
              <div className="flex-1">
                <Input
                  id="profileImage"
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  disabled={saving || uploading}
                />
                <p className="mt-1 text-xs text-slate-500">
                  {uploading ? t("p2.profile.uploading") : t("p2.profile.photoHint")}
                  {!uploading && compressedKb > 0 ? ` · ${compressedKb}KB` : ""}
                </p>
                {photoError && (
                  <p className="mt-1 text-xs text-red-600">
                    {t("p2.profile.photoRequired")}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t("p2.profile.screenLanguage")}</Label>
            <Select value={uiLanguage} onValueChange={(v) => { setUiLanguage(v); setDirty(true); }} disabled={saving}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>{t("p2.profile.rankingVisibility")}</Label>
            <Select
              value={rankingVisibility}
              onValueChange={(v) => { setRankingVisibility(v); setDirty(true); }}
              disabled={saving}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RANKING_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="countryCode">{t("p2.profile.countryLabel")} {t("p2.profile.requiredMark")}</Label>
            <div id="countryCode">
              <ProfileCountrySelect
                value={countryCode}
                onChange={(v) => { setCountryCode(v); setDirty(true); }}
                disabled={saving}
              />
            </div>
            <p className="text-xs text-slate-500">
              {t("p2.profile.countryHelper")}
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="nativeLanguage">{t("p2.profile.nativeLanguage")}</Label>
            <Input
              id="nativeLanguage"
              value={nativeLanguage}
              onChange={(e) => { setNativeLanguage(e.target.value); setDirty(true); }}
              placeholder={t("p2.profile.nativeLanguagePlaceholder")}
              disabled={saving}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="timezone">
              {t("p2.profile.timezone")}{optionalLabel ? ` (${optionalLabel})` : ""}
            </Label>
            <Input
              id="timezone"
              value={timezone}
              onChange={(e) => { setTimezone(e.target.value); setDirty(true); }}
              placeholder={t("p2.profile.timezonePlaceholder")}
              disabled={saving}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
          {draftNote && (
            <p data-testid="profile-draft-note" className="text-xs font-medium text-emerald-600">
              {draftNote}
            </p>
          )}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleSaveDraft}
              disabled={saving || uploading}
              data-testid="profile-draft-save"
            >
              {t("p2.profile.draftSave")}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={saving || uploading}>
              {uploading
                ? t("p2.profile.uploading")
                : saving
                ? t("p2.common.saving")
                : mode === "create"
                ? t("p2.profile.createBtn")
                : t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
