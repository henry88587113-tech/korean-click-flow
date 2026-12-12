import React, { useEffect, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Link } from "react-router-dom";
import {
  Loader2,
  Download,
  FileText,
  Printer,
  Lock,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useStudentCardEligibility } from "@/hooks/useStudentCardEligibility";
import StudentEligibilityNoticeDialog from "@/components/student/StudentEligibilityNoticeDialog";
import StudentCardRenderer from "@/components/student-card/StudentCardRenderer";
import StudentCardProgressCard from "@/components/student/mission/StudentCardProgressCard";
import MissionCard from "@/components/student/mission/MissionCard";
import TodayRecommendedMission from "@/components/student/mission/TodayRecommendedMission";
import RelayMissionCard from "@/components/student/mission/RelayMissionCard";
import DifficultyAccuracySection from "@/components/student/mission/DifficultyAccuracySection";
import AutoLevelGuideSection from "@/components/student/mission/AutoLevelGuideSection";
import { useToast } from "@/components/ui/use-toast";
import { resolveFlagUrl } from "@/lib/countryFlags";
import { parsePhotoTransform, parseTemplateLayout } from "@/lib/photoTransform";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/i18n/I18nContext";

const STATUS_STYLES = {
  not_eligible: "bg-slate-100 text-slate-500 border-slate-200",
  gate_locked: "bg-slate-100 text-slate-500 border-slate-200",
  learning_in_progress: "bg-blue-50 text-blue-600 border-blue-200",
  eligible: "bg-emerald-50 text-emerald-600 border-emerald-200",
  application_submitted: "bg-amber-50 text-amber-600 border-amber-200",
  under_review: "bg-amber-50 text-amber-600 border-amber-200",
  issued: "bg-emerald-50 text-emerald-600 border-emerald-200",
  expired: "bg-red-50 text-red-600 border-red-200",
  revoked: "bg-slate-100 text-slate-500 border-slate-200",
};

const STATUS_KEY_MAP = {
  not_eligible: "notEligible",
  gate_locked: "gateLocked",
  learning_in_progress: "learningInProgress",
  eligible: "eligible",
  application_submitted: "applicationSubmitted",
  under_review: "underReview",
  issued: "issued",
  expired: "expired",
  revoked: "revoked",
};

const MISSION_KEY_MAP = {
  gate: "gate",
  profile: "profile",
  signup: "signup",
  days180: "days180",
  days30: "days30",
  seconds: "seconds",
  games: "games",
  questions: "questions",
  gameTypes: "gameTypes",
  accuracy: "accuracy",
  recentAccuracy: "recentAccuracy",
  level: "level",
};

function useStudentCardI18n() {
  const { t } = useI18n();
  const STATUS_LABELS = {
    not_eligible: t("p4.studentCard.status.notEligible"),
    gate_locked: t("p4.studentCard.status.gateLocked"),
    learning_in_progress: t("p4.studentCard.status.learningInProgress"),
    eligible: t("p4.studentCard.status.eligible"),
    application_submitted: t("p4.studentCard.status.applicationSubmitted"),
    under_review: t("p4.studentCard.status.underReview"),
    issued: t("p4.studentCard.status.issued"),
    expired: t("p4.studentCard.status.expired"),
    revoked: t("p4.studentCard.status.revoked"),
  };
  const DEEPLINKS = {
    profile: { to: "/my-learning", label: t("p4.studentCard.deepLink.profile") },
    days180: { to: "/games", label: t("p4.studentCard.deepLink.learn") },
    days30: { to: "/games", label: t("p4.studentCard.deepLink.learn") },
    seconds: { to: "/games", label: t("p4.studentCard.deepLink.learn") },
    games: { to: "/games", label: t("p4.studentCard.deepLink.gameList") },
    questions: { to: "/games", label: t("p4.studentCard.deepLink.gameList") },
    gameTypes: { to: "/games", label: t("p4.studentCard.deepLink.gameList") },
    accuracy: { to: "/games", label: t("p4.studentCard.deepLink.learn") },
    recentAccuracy: { to: "/games", label: t("p4.studentCard.deepLink.learn") },
    level: { to: "/level-test", label: t("p4.studentCard.deepLink.levelTest") },
  };
  const MISSION_META = {
    gate: { name: t("p4.studentCard.mission.gateName"), desc: t("p4.studentCard.mission.gateDesc") },
    profile: { name: t("p4.studentCard.mission.profileName"), desc: t("p4.studentCard.mission.profileDesc") },
    signup: { name: t("p4.studentCard.mission.signupName"), desc: t("p4.studentCard.mission.signupDesc") },
    days180: { name: t("p4.studentCard.mission.days180Name"), desc: t("p4.studentCard.mission.days180Desc") },
    days30: { name: t("p4.studentCard.mission.days30Name"), desc: t("p4.studentCard.mission.days30Desc") },
    seconds: { name: t("p4.studentCard.mission.secondsName"), desc: t("p4.studentCard.mission.secondsDesc") },
    games: { name: t("p4.studentCard.mission.gamesName"), desc: t("p4.studentCard.mission.gamesDesc") },
    questions: { name: t("p4.studentCard.mission.questionsName"), desc: t("p4.studentCard.mission.questionsDesc") },
    gameTypes: { name: t("p4.studentCard.mission.gameTypesName"), desc: t("p4.studentCard.mission.gameTypesDesc") },
    accuracy: { name: t("p4.studentCard.mission.accuracyName"), desc: t("p4.studentCard.mission.accuracyDesc") },
    recentAccuracy: { name: t("p4.studentCard.mission.recentAccuracyName"), desc: t("p4.studentCard.mission.recentAccuracyDesc") },
    level: { name: t("p4.studentCard.mission.levelName"), desc: t("p4.studentCard.mission.levelDesc") },
  };
  return { t, STATUS_LABELS, DEEPLINKS, MISSION_META };
}

function buildMission(key, requirement, opts = {}, MISSION_META, DEEPLINKS) {
  const meta = MISSION_META[key] || { name: requirement?.label || key, desc: "" };
  return {
    name: meta.name,
    desc: meta.desc,
    requirement,
    deepLink: opts.deepLink !== undefined ? opts.deepLink : DEEPLINKS[key] || null,
    locked: opts.locked || false,
    subItems: opts.subItems || null,
  };
}

const COUNTRY_OPTIONS = [
  { value: "KR", label: "KOREA" },
  { value: "MM", label: "MYANMAR" },
  { value: "IN", label: "INDIA" },
  { value: "US", label: "USA" },
  { value: "CN", label: "CHINA" },
  { value: "JP", label: "JAPAN" },
  { value: "VN", label: "VIETNAM" },
  { value: "MN", label: "MONGOLIA" },
  { value: "UZ", label: "UZBEKISTAN" },
  { value: "KZ", label: "KAZAKHSTAN" },
  { value: "PH", label: "PHILIPPINES" },
  { value: "TH", label: "THAILAND" },
  { value: "ID", label: "INDONESIA" },
  { value: "MY", label: "MALAYSIA" },
  { value: "RU", label: "RUSSIA" },
  { value: "FR", label: "FRANCE" },
  { value: "DE", label: "GERMANY" },
  { value: "GB", label: "UK" },
  { value: "AU", label: "AUSTRALIA" },
  { value: "CA", label: "CANADA" },
  { value: "BR", label: "BRAZIL" },
];

export default function StudentIdStatusSection() {
  const { data, loading, refetch } = useStudentCardEligibility();
  const { t, STATUS_LABELS, DEEPLINKS, MISSION_META } = useStudentCardI18n();
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoAdj, setPhotoAdj] = useState({ x: 0, y: 0, scale: 1, rotate: 0 });
  const [uploading, setUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const rendererRef = useRef(null);
  const { toast } = useToast();
  const [template, setTemplate] = useState(null);
  const [consent, setConsent] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [countryValue, setCountryValue] = useState("");
  const [savingCountry, setSavingCountry] = useState(false);

  // 기본 학생증 템플릿(배경·로고·기본 국기) 로드 — isDefault 레코드는 인증 사용자도 읽기 가능
  useEffect(() => {
    base44.entities.StudentCardTemplate.filter({ isDefault: true })
      .then((list) => setTemplate(Array.isArray(list) ? list[0] || null : null))
      .catch(() => setTemplate(null));
  }, []);

  // 프로필 사진 자동 로드(기존 프로필 사진이 있으면 먼저 불러오고 교체 가능)
  useEffect(() => {
    if (!photoUrl && data?.profile?.profile_image_url) {
      setPhotoUrl(data.profile.profile_image_url);
    }
  }, [data?.profile?.profile_image_url, photoUrl]);

  const eligibility = data?.eligibility;
  const status = eligibility?.status || "gate_locked";
  const profile = data?.profile || null;
  const card = data?.card || null;
  const hasLevel = !!data?.hasLevelAssessment;
  const englishName = profile?.english_name || "";
  const countryCode = profile?.country_code || data?.country?.code || "";
  const countryLabel = data?.country?.label || countryCode || "";
  const hasTemplate = !!template;
  const previewFlagUrl = resolveFlagUrl(countryCode, template?.default_flag_url || null);
  const templateLayout = parseTemplateLayout(template?.layout_json);
  const previewCard = {
    holder_name: englishName,
    nationality_label: countryLabel,
    nationality_code: countryCode,
    level_label: data?.level?.label || "",
    photo_url: photoUrl,
    card_serial: null,
    issued_at: null,
    expires_at: null,
  };

  const handleSaveCountry = async (code) => {
    setCountryValue(code);
    const profileId = data?.profile?.id;
    if (!profileId) {
      toast({ title: t("p4.studentCard.profileFirst"), variant: "destructive" });
      return;
    }
    setSavingCountry(true);
    try {
      await base44.entities.UserProfile.update(profileId, { country_code: code });
      toast({ title: t("p4.studentCard.countrySaved") });
      await refetch();
    } catch {
      toast({ title: t("p4.studentCard.countrySaveFail"), variant: "destructive" });
    } finally {
      setSavingCountry(false);
    }
  };

  // 신청 가능 여부: 엔진 allRequirementsMet + 게이트 + 영문이름 + 레벨평가
  const canApply =
    status === "eligible" && hasLevel && !!englishName.trim();

  const isReadOnly =
    status === "issued" ||
    status === "application_submitted" ||
    status === "under_review" ||
    status === "expired" ||
    status === "revoked";

  const req = (key) => eligibility?.requirements?.find((r) => r.key === key) || null;

  const profileSubItems = [
    { label: t("p2.studentCard.mission.profileName") || t("p4.studentCard.mission.profileName"), done: !!englishName.trim() },
    { label: t("p4.profile.country"), done: !!countryCode.trim() },
    { label: t("p4.studentCard.photoLabel"), done: !!photoUrl },
  ];

  // 미션 그룹 구성
  const basicMissions = [
    buildMission("gate", req("gate"), { deepLink: null, locked: !eligibility?.gatePassed }, MISSION_META, DEEPLINKS),
    buildMission("profile", req("profile"), { subItems: profileSubItems }, MISSION_META, DEEPLINKS),
  ];
  const consistencyMissions = [
    buildMission("signup", req("signup"), {}, MISSION_META, DEEPLINKS),
    buildMission("days180", req("days180"), {}, MISSION_META, DEEPLINKS),
    buildMission("days30", req("days30"), {}, MISSION_META, DEEPLINKS),
    buildMission("seconds", req("seconds"), {}, MISSION_META, DEEPLINKS),
  ];
  const volumeMissions = [
    buildMission("games", req("games"), {}, MISSION_META, DEEPLINKS),
    buildMission("questions", req("questions"), {}, MISSION_META, DEEPLINKS),
    buildMission("gameTypes", req("gameTypes"), {}, MISSION_META, DEEPLINKS),
  ];
  const accuracyMissions = [
    buildMission("accuracy", req("accuracy"), {}, MISSION_META, DEEPLINKS),
    buildMission("recentAccuracy", req("recentAccuracy"), {}, MISSION_META, DEEPLINKS),
  ];
  const finalMissions = [
    buildMission("level", req("level"), {}, MISSION_META, DEEPLINKS),
    {
      name: t("p4.studentCard.mission.certTestName"),
      desc: t("p4.studentCard.mission.certTestDesc"),
      requirement: null,
      deepLink: null,
      locked: true,
    },
  ];

  const handleUploadPhoto = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true);
    try {
      const res = await base44.integrations.Core.UploadFile({ file: f });
      const url = res?.file_url || res?.data?.file_url;
      if (!url) throw new Error("no url");
      setPhotoUrl(url);
      setPhotoAdj({ x: 0, y: 0, scale: 1, rotate: 0 });
      toast({ title: t("p4.studentCard.photoUploaded") });
    } catch {
      toast({ title: t("p4.studentCard.photoUploadFail"), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleApply = async () => {
    if (!photoUrl) {
      toast({ title: t("p4.studentCard.photoRequired"), variant: "destructive" });
      return;
    }
    setSubmitting(true);
    try {
      const res = await base44.functions.invoke("submitStudentCardApplication", {
        request_key:
          (window.crypto?.randomUUID && window.crypto.randomUUID()) ||
          `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        photo_url: photoUrl,
        photo_transform_json: JSON.stringify({
          x: photoAdj.x,
          y: photoAdj.y,
          scale: photoAdj.scale,
          rotate: photoAdj.rotate,
        }),
      });
      if (res?.data?.error) throw new Error(res.data.error);
      toast({ title: t("p4.studentCard.applied") });
      setPhotoUrl("");
      await refetch();
      setOpen(false);
    } catch (e) {
      toast({ title: t("p4.studentCard.applyFail"), description: e?.message || "", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const recordDownload = async (format) => {
    if (!card?.id) return;
    try {
      await base44.functions.invoke("recordStudentCardDownload", { card_id: card.id, format });
    } catch {}
    await refetch();
  };

  const handlePng = async () => {
    if (!rendererRef.current) return;
    setDownloading(true);
    try {
      await rendererRef.current.exportPng(`malmoonclick_student_id_${card?.card_serial || "card"}.png`);
      await recordDownload("png");
    } finally {
      setDownloading(false);
    }
  };
  const handlePdf = async () => {
    if (!rendererRef.current) return;
    setDownloading(true);
    try {
      await rendererRef.current.exportPdf(`malmoonclick_student_id_${card?.card_serial || "card"}.pdf`);
      await recordDownload("pdf");
    } finally {
      setDownloading(false);
    }
  };
  const handlePrint = async () => {
    if (rendererRef.current) await rendererRef.current.print();
  };

  if (loading) {
    return (
      <Card className="border-blue-100">
        <CardContent className="flex items-center gap-2 py-8 text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span className="text-sm">{t("p4.studentCard.loadingEligibility")}</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* 상단 게임형 진행 카드(핵심 요약) — 상세 수치는 Dialog에서 */}
      <StudentCardProgressCard
        eligibility={eligibility}
        status={status}
        englishName={englishName}
        countryCode={countryCode}
        canConfirm={status === "eligible" && hasTemplate && canApply}
        onConfirm={() => setShowConfirm(true)}
        onOpenDetail={() => setOpen(true)}
      />

      {/* 발급 완료: 카드 표시 + 다운로드 (읽기 전용) */}
      {status === "issued" && card && (
        <Card>
          <CardContent className="space-y-4 p-5">
            <div className="rounded-xl border border-slate-200 p-3">
              <StudentCardRenderer ref={rendererRef} card={card} assets={{ background: template?.background_url || null, logo: template?.logo_url || null, flag: template?.default_flag_url || null }} flagUrl={card?.flag_url || resolveFlagUrl(card?.nationality_code || card?.nationality_label, template?.default_flag_url || null)} photoTransform={parsePhotoTransform(card?.photo_transform_json)} layout={templateLayout} />
            </div>
            <p className="text-xs text-slate-500">
              {t("p4.studentCard.cardNumber")} <span className="font-mono font-semibold text-slate-700">{card.card_serial}</span>
              {" · "}{t("p4.studentCard.expiryDate")} {card.expires_at ? new Date(card.expires_at).toLocaleDateString() : "—"}
              {" · "}{t("p4.studentCard.downloads")} {card.download_count || 0}{t("p4.studentCard.times")}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={handlePng} disabled={downloading} size="sm" className="h-9 min-h-[44px]">
                <Download className="me-1 h-4 w-4" /> PNG
              </Button>
              <Button onClick={handlePdf} disabled={downloading} size="sm" variant="outline" className="h-9 min-h-[44px]">
                <FileText className="me-1 h-4 w-4" /> PDF
              </Button>
              <Button onClick={handlePrint} disabled={downloading} size="sm" variant="outline" className="h-9 min-h-[44px]">
                <Printer className="me-1 h-4 w-4" /> {t("p4.studentCard.print")}
              </Button>
            </div>
            <p className="text-[11px] text-slate-400">
              {t("p4.studentCard.editNote")}
            </p>
          </CardContent>
        </Card>
      )}

      {/* 심사 중 / 만료 / 취소 상태 안내 */}
      {(status === "application_submitted" || status === "under_review") && (
        <Card>
          <CardContent className="space-y-2 p-5">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className={STATUS_STYLES[status]}>
                {STATUS_LABELS[status]}
              </Badge>
              <span className="text-sm text-slate-600">{t("p4.studentCard.underReviewDesc")}</span>
            </div>
            <p className="text-xs text-slate-400">
              {t("p4.studentCard.applicationDate")} {data?.application?.submitted_at ? new Date(data.application.submitted_at).toLocaleDateString() : "—"}
            </p>
          </CardContent>
        </Card>
      )}
      {status === "expired" && (
        <Card>
          <CardContent className="p-5 text-sm text-slate-600">{t("p4.studentCard.expiredDesc")}</CardContent>
        </Card>
      )}
      {status === "revoked" && (
        <Card>
          <CardContent className="p-5 text-sm text-slate-600">{t("p4.studentCard.revokedDesc")}</CardContent>
        </Card>
      )}

      {/* 미션 카드 영역 (모든 상태에서 읽기 전용으로 표시, 진행 중일 때만 바로가기 활성) */}
      {eligibility && (
        <div className="space-y-4">
          {/* 게이트 잠김 안내 */}
          {status === "gate_locked" && (
            <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <span>{t("p4.studentCard.lockedNote")}</span>
            </div>
          )}

          {/* 오늘의 추천 미션 (진행 중일 때만) */}
          {!isReadOnly && status !== "gate_locked" && (
            <TodayRecommendedMission eligibility={eligibility} missionLinks={DEEPLINKS} />
          )}

          {/* 기본 자격 미션 */}
          <MissionGroup title={t("p4.studentCard.basicQualification")} missions={basicMissions} readonly={isReadOnly} />

          {/* 꾸준함 미션 */}
          <MissionGroup
            title={t("p4.studentCard.consistency")}
            missions={consistencyMissions}
            readonly={isReadOnly}
            note={t("p4.studentCard.consistencyNote")}
          />

          {/* 학습량 미션 */}
          <MissionGroup
            title={t("p4.studentCard.learningVolume")}
            missions={volumeMissions}
            readonly={isReadOnly}
            note={t("p4.studentCard.learningVolumeNote")}
          />

          {/* 정확도 미션 + 난이도별 분해 */}
          <MissionGroup
            title={t("p4.studentCard.accuracySkill")}
            missions={accuracyMissions}
            readonly={isReadOnly}
            note={t("p4.studentCard.accuracyNote")}
            extra={
              <>
                <DifficultyAccuracySection breakdown={eligibility.difficultyBreakdown} />
                <AutoLevelGuideSection guide={eligibility.autoLevelGuide} />
              </>
            }
          />

          {/* 5게임 릴레이 미션 (별도 강조) */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-800">{t("p4.studentCard.relayMission")}</h3>
            <RelayMissionCard relay={eligibility.relayMission} readonly={isReadOnly} />
          </div>

          {/* 최종 인증 미션 */}
          <MissionGroup title={t("p4.studentCard.finalCertification")} missions={finalMissions} readonly={isReadOnly} />

          {/* 신청 영역 (진행 중 / eligible일 때만) */}
          {!isReadOnly && (
            <Card className="border-blue-100">
              <CardContent className="space-y-3 p-5">
                {status === "eligible" ? (
                  !hasTemplate ? (
                    <div className="rounded-lg bg-amber-50 p-4 text-center">
                      <p className="text-sm font-semibold text-amber-700">{t("p4.studentCard.templatePending")}</p>
                      <p className="mt-1 text-xs text-amber-600">{t("p4.studentCard.templatePendingDesc")}</p>
                    </div>
                  ) : (
                  <>
                    <div className="rounded-lg bg-emerald-50 p-3 text-center">
                      <p className="text-sm font-semibold text-emerald-700">{t("p4.studentCard.allComplete")}</p>
                      <p className="mt-0.5 text-xs text-emerald-600">{t("p4.studentCard.confirmInfo")}</p>
                    </div>
                    {!englishName.trim() && (
                      <p className="text-xs text-amber-600">{t("p4.studentCard.needOfficialName")} <Link to="/my-learning" className="underline text-blue-600">{t("p4.profile.edit")}</Link></p>
                    )}
                    {!hasLevel && (
                      <p className="text-xs text-amber-600">{t("p4.studentCard.needLevel")}</p>
                    )}
                    {!showConfirm ? (
                      <Button onClick={() => setShowConfirm(true)} disabled={!canApply} className="h-11 min-h-[44px] w-full">
                        {t("p4.studentCard.confirmInfoTitle")}
                      </Button>
                    ) : (
                      <div className="space-y-3">
                        {/* 학생증 정보 확인 */}
                        <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                          <h4 className="text-sm font-semibold text-slate-800">{t("p4.studentCard.confirmInfoTitle")}</h4>
                          <div className="space-y-1 text-sm">
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">{t("p4.studentCard.next.englishName")}</span>
                              <span className="text-end font-medium text-slate-800">{englishName || "—"}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">{t("p4.profile.country") || t("p2.profile.countryLabel")}</span>
                              <span className="text-end font-medium text-slate-800">{countryLabel || "—"}</span>
                            </div>
                            {!countryCode && (
                              <div className="space-y-1 pt-1">
                                <p className="text-xs text-amber-600">{t("p4.studentCard.selectCountryPrompt")}</p>
                                <Select value={countryValue} onValueChange={handleSaveCountry} disabled={savingCountry}>
                                  <SelectTrigger className="h-9">
                                    <SelectValue placeholder={t("p4.studentCard.selectCountry")} />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {COUNTRY_OPTIONS.map((o) => (
                                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            )}
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">{t("p4.level.currentRegistered") || t("p4.profile.currentLevel")}</span>
                              <span className="text-end font-medium text-slate-800">{data?.level?.label || "—"}</span>
                            </div>
                            <div className="flex justify-between gap-2">
                              <span className="text-slate-500">{t("p4.studentCard.cardInfoNote")}</span>
                              <span className="text-end text-xs text-slate-400">{t("p4.studentCard.autoAssigned")}</span>
                            </div>
                          </div>
                          <label className="flex flex-col gap-1">
                            <span className="text-xs font-medium text-slate-500">{t("p4.studentCard.photoLabel")}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg"
                              onChange={handleUploadPhoto}
                              disabled={uploading}
                              className="block w-full text-xs text-slate-600 file:me-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-white"
                            />
                          </label>
                          {photoUrl && (
                            <p className="text-[11px] text-emerald-600">{t("p4.studentCard.photoConfirmed")}</p>
                          )}

                          {/* 학생 사진 미세 조정 (사진 프레임은 기본 템플릿에 고정) */}
                          {photoUrl && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-600">사진 위치·크기 조정</span>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 text-xs text-slate-500"
                                  onClick={() => setPhotoAdj({ x: 0, y: 0, scale: 1, rotate: 0 })}
                                >
                                  초기화
                                </Button>
                              </div>
                              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                <label className="flex flex-col gap-1">
                                  <span className="text-[10px] font-medium text-slate-500">사진 X (px)</span>
                                  <Input type="number" value={photoAdj.x} onChange={(e) => setPhotoAdj((s) => ({ ...s, x: Number(e.target.value) || 0 }))} className="h-8 px-2 text-xs" />
                                </label>
                                <label className="flex flex-col gap-1">
                                  <span className="text-[10px] font-medium text-slate-500">사진 Y (px)</span>
                                  <Input type="number" value={photoAdj.y} onChange={(e) => setPhotoAdj((s) => ({ ...s, y: Number(e.target.value) || 0 }))} className="h-8 px-2 text-xs" />
                                </label>
                                <label className="flex flex-col gap-1">
                                  <span className="text-[10px] font-medium text-slate-500">사진 크기 (배율)</span>
                                  <Input type="number" step="0.05" value={photoAdj.scale} onChange={(e) => setPhotoAdj((s) => ({ ...s, scale: Number(e.target.value) || 1 }))} className="h-8 px-2 text-xs" />
                                </label>
                                <label className="flex flex-col gap-1">
                                  <span className="text-[10px] font-medium text-slate-500">사진 회전 (°)</span>
                                  <Input type="number" step="1" value={photoAdj.rotate} onChange={(e) => setPhotoAdj((s) => ({ ...s, rotate: Number(e.target.value) || 0 }))} className="h-8 px-2 text-xs" />
                                </label>
                              </div>
                              <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
                                사진은 프레임 안에만 표시되며(프레임 밖 자동 잘림) 위치·크기·회전만 조정할 수 있습니다.
                              </p>
                            </div>
                          )}
                        </div>

                        {/* 실시간 미리보기 */}
                        <div className="rounded-xl border border-slate-200 p-3">
                          <p className="mb-2 text-xs font-semibold text-slate-600">{t("p4.studentCard.preview")}</p>
                          <StudentCardRenderer
                            card={previewCard}
                            assets={{ background: template?.background_url || null, logo: template?.logo_url || null, flag: template?.default_flag_url || null }}
                            flagUrl={previewFlagUrl}
                            photoTransform={photoAdj}
                            layout={templateLayout}
                          />
                        </div>

                        {/* 동의 */}
                        <label className="flex items-start gap-2">
                          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4" />
                          <span className="text-xs leading-relaxed text-slate-600">{t("p4.studentCard.consent")}</span>
                        </label>

                        <Button
                          onClick={handleApply}
                          disabled={submitting || uploading || !canApply || !photoUrl || !consent || !countryCode}
                          className="h-11 min-h-[44px] w-full"
                        >
                          {submitting || uploading ? <Loader2 className="me-1 h-4 w-4 animate-spin" /> : null}
                          {t("p4.studentCard.apply")}
                        </Button>
                      </div>
                    )}
                  </>
                  )
                ) : (
                  <div className="space-y-2">
                    <Button disabled variant="outline" className="h-11 min-h-[44px] w-full">
                      {t("p4.studentCard.apply")}
                    </Button>
                    <p className="text-center text-sm text-slate-500">
                      {t("p4.studentCard.missionsRemaining", { count: (eligibility.missingRequirements || []).length })}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <StudentEligibilityNoticeDialog
        open={open}
        onOpenChange={setOpen}
        data={data}
        onSubmit={handleApply}
        submitting={submitting}
      />
    </div>
  );
}

function MissionGroup({ title, missions, readonly, note, extra }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      {note && <p className="text-xs text-slate-500">{note}</p>}
      <div className="grid gap-2.5">
        {missions.map((m, i) => (
          <MissionCard key={i} mission={m} readonly={readonly} />
        ))}
      </div>
      {extra}
    </div>
  );
}