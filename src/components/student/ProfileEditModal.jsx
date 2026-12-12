import React, { useState, useEffect } from "react";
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

const LANGUAGE_OPTIONS = [
  { value: "ko", label: "한국어" },
  { value: "en", label: "English" },
];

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

  useEffect(() => {
    if (open) {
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
      setError("");
      setPhotoError(false);
    }
  }, [open, initial]);

  const handleImageChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError(t("p2.profile.photoSizeLimit"));
      return;
    }
    setUploading(true);
    setError("");
    try {
      const res = await base44.integrations.Core.UploadFile({ file });
      const url = res?.file_url || res?.data?.file_url;
      if (!url) throw new Error("upload fail");
      setProfileImageUrl(url);
      setPhotoError(false);
    } catch {
      setError(t("p2.profile.photoUploadFail"));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e) => {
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

    onSave(data);
  };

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
              onChange={(e) => setNickname(e.target.value)}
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
              onChange={(e) => setEnglishName(e.target.value)}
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
              <div
                className={`h-16 w-16 shrink-0 overflow-hidden rounded-full border bg-slate-50 ${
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
              <div className="flex-1">
                <Input
                  id="profileImage"
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  disabled={saving || uploading}
                />
                <p className="mt-1 text-xs text-slate-500">
                  {uploading ? t("p2.profile.uploading") : t("p2.profile.photoHint")}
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
            <Select value={uiLanguage} onValueChange={setUiLanguage} disabled={saving}>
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
              onValueChange={setRankingVisibility}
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
                onChange={setCountryCode}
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
              onChange={(e) => setNativeLanguage(e.target.value)}
              placeholder={t("p2.profile.nativeLanguagePlaceholder")}
              disabled={saving}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="timezone">{t("p2.profile.timezone")} ({t("common.optional")})</Label>
            <Input
              id="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder={t("p2.profile.timezonePlaceholder")}
              disabled={saving}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <DialogFooter>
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