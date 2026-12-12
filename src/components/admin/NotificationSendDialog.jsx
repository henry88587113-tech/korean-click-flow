import React, { useState, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { X, Search, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { LEVEL_LABELS } from "@/lib/levelLabels";
import {
  sendNotificationApi,
  previewSegmentApi,
} from "@/services/notificationService";
import { base44 } from "@/api/base44Client";
import { validate, buildPayload, TITLE_MAX, MESSAGE_MAX } from "@/lib/notificationSendForm";
import {
  SEGMENT_OPTIONS,
  getSegmentLabel,
  getSegmentDesc,
} from "@/lib/notificationSegments";
import {
  WEEKDAYS,
  buildRecurringPayload,
} from "@/lib/recurringNotificationForm";
import { createRecurringApi } from "@/services/recurringNotificationService";

const LINK_PRESETS = [
  { value: "", label: "없음" },
  { value: "/games", label: "/games (게임 학습)" },
  { value: "/rankings", label: "/rankings (랭킹)" },
  { value: "/notices", label: "/notices (공지사항)" },
  { value: "/my-learning", label: "/my-learning (마이페이지)" },
  { value: "/notifications", label: "/notifications (전체 알림)" },
];

const LEVEL_KEYS = Object.keys(LEVEL_LABELS);

const TARGET_OPTIONS = [
  { value: "all", label: "전체 학습자" },
  { value: "segment", label: "회원 자격별" },
  { value: "levels", label: "레벨별 학습자" },
  { value: "individual", label: "개인 학습자" },
];

// 임시저장 검증 — 제목만 필수
function validateDraft(form) {
  const errors = {};
  const title = form.title.trim();
  if (!title) errors.title = "제목을 입력해 주세요.";
  else if (title.length > TITLE_MAX) errors.title = `제목은 최대 ${TITLE_MAX}자입니다.`;
  const link = form.linkUrl.trim();
  if (link && !link.startsWith("/") && !link.startsWith("https://")) {
    errors.linkUrl = "내부 경로(/) 또는 https:// 로 시작해야 합니다.";
  }
  if (form.startsAt && form.expiresAt) {
    if (new Date(form.expiresAt).getTime() <= new Date(form.startsAt).getTime()) {
      errors.expiresAt = "종료 시각은 시작 시각보다 이후여야 합니다.";
    }
  }
  return errors;
}

function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
}

function todaySeoul() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

function validateRecurring(form) {
  const errors = {};
  if (!form.title.trim()) errors.title = "제목을 입력해 주세요.";
  if (!form.message.trim()) errors.message = "내용을 입력해 주세요.";
  if (!form.startDate) errors.startDate = "시작일을 선택해 주세요.";
  if (!/^\d{1,2}:\d{2}$/.test(form.time)) errors.time = "발송 시각을 입력해 주세요.";
  if (form.targetType === "levels" && form.targetLevels.length === 0)
    errors.targetLevels = "레벨을 선택해 주세요.";
  if (form.targetType === "segment" && !form.targetSegment)
    errors.targetSegment = "대상을 선택해 주세요.";
  if (form.recurrenceType === "weekly" && form.weekdays.length === 0)
    errors.weekdays = "요일을 선택해 주세요.";
  if (
    form.recurrenceType === "monthly" &&
    (Number(form.monthDay) < 1 || Number(form.monthDay) > 31)
  )
    errors.monthDay = "1~31 사이의 일자를 입력해 주세요.";
  return errors;
}

export default function NotificationSendDialog({ open, onOpenChange, onSaved, editing }) {
  const isEdit = Boolean(editing);
  const isDraftEdit = Boolean(editing && editing.status === "draft");
  const isScheduledEdit = Boolean(editing && editing.status === "scheduled");

  const initial = useMemo(() => {
    if (editing) {
      return {
        type: editing.type || "event",
        title: editing.title || "",
        message: editing.message || "",
        targetType: editing.target_type || "all",
        targetLevels: Array.isArray(editing.target_levels) ? editing.target_levels : [],
        targetUserIds: Array.isArray(editing.target_user_ids) ? editing.target_user_ids : [],
        targetSegment: editing.target_segment || "",
        includeAdmins: false,
        preview: null,
        linkUrl: editing.link_url || "",
        imageUrl: editing.image_url || "",
        youtubeUrl: editing.youtube_url || "",
        startsAt: toLocalInput(editing.starts_at),
        expiresAt: toLocalInput(editing.expires_at),
        sendMethod:
          editing.status === "scheduled" || editing.send_method === "scheduled"
            ? "scheduled"
            : "immediate",
        scheduledAt: toLocalInput(editing.scheduled_at),
      };
    }
    return {
      type: "event",
      title: "",
      message: "",
      targetType: "all",
      targetLevels: [],
      targetUserIds: [],
      targetSegment: "",
      includeAdmins: false,
      preview: null,
      linkUrl: "",
      imageUrl: "",
      youtubeUrl: "",
      startsAt: "",
      expiresAt: "",
      sendMethod: "immediate",
      scheduledAt: "",
      recurrenceType: "daily",
      weekdays: [],
      monthDay: 1,
      time: "09:00",
      startDate: todaySeoul(),
      endDate: "",
      maxCount: "",
    };
  }, [editing]);

  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  // 개인 학습자 검색/선택 상태
  const [learners, setLearners] = useState([]);
  const [learnersLoading, setLearnersLoading] = useState(false);
  const [userQuery, setUserQuery] = useState("");

  // 다이얼로그가 열릴 때마다 초기값 동기화
  useEffect(() => {
    if (open) {
      setForm(initial);
      setErrors({});
      setConfirmOpen(false);
      setUserQuery("");
    }
  }, [open, initial]);

  // 개인 학습자 목록 로드(관리자 제외). 개인 발송 탭 진입 시 1회 로드.
  useEffect(() => {
    if (!open) return;
    if (form.targetType !== "individual") return;
    if (learners.length > 0 || learnersLoading) return;
    setLearnersLoading(true);
    base44.entities.User.list("-created_date", 500)
      .then((list) => {
        const arr = Array.isArray(list) ? list : [];
        setLearners(arr.filter((u) => u.role !== "admin"));
      })
      .catch(() => {
        setLearners([]);
      })
      .finally(() => setLearnersLoading(false));
  }, [open, form.targetType, learners.length, learnersLoading]);

  // 회원 자격별 수신자 미리보기 — 대상 세그먼트/관리자 포함 여부가 바뀔 때마다 서버에서 계산.
  // 클라이언트 추측 금지: 실제 UserAccountStatus 원천 기반 수치만 표시.
  useEffect(() => {
    if (!open) return;
    if (form.targetType !== "segment") return;
    if (!form.targetSegment) return;
    let cancelled = false;
    setPreviewLoading(true);
    previewSegmentApi(form.targetSegment, form.includeAdmins)
      .then((data) => {
        if (cancelled) return;
        setForm((prev) => ({ ...prev, preview: data }));
      })
      .catch(() => {
        if (cancelled) return;
        setForm((prev) => ({ ...prev, preview: null }));
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, form.targetType, form.targetSegment, form.includeAdmins]);

  const handleSelectSegment = (seg) => {
    setForm((prev) => ({ ...prev, targetSegment: seg, preview: null }));
  };

  const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  const handleToggleLevel = (lvl) => {
    setForm((prev) => ({
      ...prev,
      targetLevels: prev.targetLevels.includes(lvl)
        ? prev.targetLevels.filter((l) => l !== lvl)
        : [...prev.targetLevels, lvl],
    }));
  };

  const handleToggleUser = (uid) => {
    setForm((prev) => ({
      ...prev,
      targetUserIds: prev.targetUserIds.includes(uid)
        ? prev.targetUserIds.filter((id) => id !== uid)
        : [...prev.targetUserIds, uid],
    }));
  };

  const handleToggleWeekday = (v) => {
    setForm((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(v)
        ? prev.weekdays.filter((w) => w !== v)
        : [...prev.weekdays, v],
    }));
  };

  const handleSendClick = () => {
    const errs =
      form.sendMethod === "recurring" ? validateRecurring(form) : validate(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setConfirmOpen(true);
  };

  const handleSaveDraft = async () => {
    const errs = validateDraft(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSending(true);
    try {
      await sendNotificationApi(
        buildPayload(form, true, isDraftEdit || isScheduledEdit ? editing.id : null)
      );
      toast.success(isDraftEdit ? "임시저장을 업데이트했습니다." : "임시저장했습니다.");
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      // 임시저장: 서버가 보낸 한국어 검증 메시지가 있으면 표시, 그 외는 기존 문구 유지
      const msg = e?.message || "";
      const isValidation =
        msg && !msg.startsWith("Request failed") && msg !== "알림 발송에 실패했습니다. 다시 시도해 주세요.";
      toast.error(isValidation ? msg : "저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSending(false);
    }
  };

  const handleConfirmSend = async () => {
    // 중복 발송 방지: sending 상태로 버튼 비활성화 + confirm 모달 닫기
    setConfirmOpen(false);
    setSending(true);
    // 반복 발송: createRecurringNotification 호출(1회성 발송 로직과 분기)
    if (form.sendMethod === "recurring") {
      try {
        await createRecurringApi(buildRecurringPayload(form));
        toast.success("반복 알림을 등록했습니다.");
        onOpenChange(false);
        onSaved?.();
      } catch (e) {
        const msg = e?.message || "";
        const isValidation =
          msg &&
          !msg.startsWith("Request failed") &&
          msg !== "요청 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.";
        toast.error(
          isValidation ? msg : "반복 알림 등록에 실패했습니다. 다시 시도해 주세요."
        );
      } finally {
        setSending(false);
      }
      return;
    }
    // 회원 자격별 발송 직전 미리보기 갱신(수신자 0명 차단 최종 확인)
    if (form.targetType === "segment" && form.targetSegment) {
      try {
        const fresh = await previewSegmentApi(form.targetSegment, form.includeAdmins);
        setForm((prev) => ({ ...prev, preview: fresh }));
        if (fresh.recipientCount === 0) {
          setErrors({ targetSegment: "해당 조건의 수신자가 없습니다." });
          setSending(false);
          return;
        }
      } catch {
        setSending(false);
        return;
      }
    }
    try {
      await sendNotificationApi(
        buildPayload(form, false, isDraftEdit || isScheduledEdit ? editing.id : null)
      );
      toast.success(
        form.sendMethod === "scheduled" ? "예약 알림을 등록했습니다." : "알림을 발송했습니다."
      );
      onOpenChange(false);
      onSaved?.();
    } catch (e) {
      // 발송: 서버가 보낸 한국어 검증 메시지 우선 표시, 그 외는 대상별 기본 문구
      const msg = e?.message || "";
      const isValidation =
        msg && !msg.startsWith("Request failed") && msg !== "알림 발송에 실패했습니다. 다시 시도해 주세요.";
      const fallback =
        form.targetType === "individual"
          ? "개인 알림 발송에 실패했습니다. 다시 시도해 주세요."
          : "알림을 발송하지 못했습니다. 잠시 후 다시 시도해 주세요.";
      toast.error(isValidation ? msg : fallback);
    } finally {
      setSending(false);
    }
  };

  const selectedLearners = learners.filter((l) => form.targetUserIds.includes(l.id));
  const q = userQuery.trim().toLowerCase();
  const searchResults = learners.filter((l) => {
    if (form.targetUserIds.includes(l.id)) return false;
    if (!q) return true;
    const name = String(l.full_name || "").toLowerCase();
    const email = String(l.email || "").toLowerCase();
    return name.includes(q) || email.includes(q);
  });

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {isScheduledEdit ? "예약 알림 수정" : isDraftEdit ? "알림 임시저장 수정" : "알림 발송"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label>알림 종류 *</Label>
              <div className="mt-2 flex gap-2">
                {[
                  { value: "event", label: "이벤트" },
                  { value: "general", label: "일반 공지" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update({ type: opt.value })}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                      form.type === opt.value
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {errors.type && <p className="mt-1 text-xs text-red-500">{errors.type}</p>}
            </div>

            <div>
              <Label htmlFor="notif-title">제목 * (최대 60자)</Label>
              <Input
                id="notif-title"
                value={form.title}
                maxLength={TITLE_MAX}
                onChange={(e) => update({ title: e.target.value })}
                placeholder="알림 제목"
              />
              <p className="mt-1 text-right text-xs text-slate-400">
                {form.title.length}/{TITLE_MAX}
              </p>
              {errors.title && <p className="text-xs text-red-500">{errors.title}</p>}
            </div>

            <div>
              <Label htmlFor="notif-message">내용 (최대 500자) {form.targetType !== "individual" ? "*" : ""}</Label>
              <Textarea
                id="notif-message"
                value={form.message}
                maxLength={MESSAGE_MAX}
                rows={4}
                onChange={(e) => update({ message: e.target.value })}
                placeholder="알림 내용"
              />
              <p className="mt-1 text-right text-xs text-slate-400">
                {form.message.length}/{MESSAGE_MAX}
              </p>
              {errors.message && <p className="text-xs text-red-500">{errors.message}</p>}
            </div>

            <div>
              <Label htmlFor="notif-image">이미지 링크 (선택)</Label>
              <Input
                id="notif-image"
                value={form.imageUrl}
                onChange={(e) => update({ imageUrl: e.target.value })}
                placeholder="https://example.com/image.jpg"
              />
              <p className="mt-1 text-xs text-slate-400">
                표시할 이미지의 인터넷 주소를 입력하세요.
              </p>
              {errors.imageUrl && (
                <p className="mt-1 text-xs text-red-500">{errors.imageUrl}</p>
              )}
            </div>

            <div>
              <Label htmlFor="notif-youtube">유튜브 영상 링크 (선택)</Label>
              <Input
                id="notif-youtube"
                value={form.youtubeUrl}
                onChange={(e) => update({ youtubeUrl: e.target.value })}
                placeholder="https://www.youtube.com/watch?v=영상ID"
              />
              <p className="mt-1 text-xs text-slate-400">
                유튜브 영상 주소를 입력하면 알림에서 영상으로 표시됩니다.
              </p>
              {errors.youtubeUrl && (
                <p className="mt-1 text-xs text-red-500">{errors.youtubeUrl}</p>
              )}
            </div>

            <div>
              <Label>발송 방식 *</Label>
              <div className="mt-2 flex gap-2">
                {[
                  { value: "immediate", label: "즉시 발송" },
                  { value: "scheduled", label: "예약 발송" },
                  { value: "recurring", label: "반복 발송" },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      update({
                        sendMethod: opt.value,
                        ...(opt.value === "recurring" && form.targetType === "individual"
                          ? { targetType: "all" }
                          : {}),
                      })
                    }
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                      form.sendMethod === opt.value
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {form.sendMethod === "scheduled" && (
                <div className="mt-2">
                  <Label htmlFor="notif-scheduled">예약 발송 시각 *</Label>
                  <Input
                    id="notif-scheduled"
                    type="datetime-local"
                    value={form.scheduledAt}
                    onChange={(e) => update({ scheduledAt: e.target.value })}
                    className="mt-1"
                  />
                  <p className="mt-1 text-xs text-slate-400">
                    설정한 시각(5분 단위)에 자동 발송됩니다. 과거 시각은 등록할 수 없습니다.
                  </p>
                  {errors.scheduledAt && (
                    <p className="mt-1 text-xs text-red-500">{errors.scheduledAt}</p>
                  )}
                </div>
              )}
              {form.sendMethod === "recurring" && (
                <div className="mt-2 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <Label>반복 유형 *</Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[
                        { value: "daily", label: "매일" },
                        { value: "weekly", label: "매주" },
                        { value: "monthly", label: "매월" },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => update({ recurrenceType: opt.value })}
                          className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                            form.recurrenceType === opt.value
                              ? "bg-blue-600 text-white"
                              : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    {errors.weekdays && (
                      <p className="mt-1 text-xs text-red-500">{errors.weekdays}</p>
                    )}
                  </div>
                  {form.recurrenceType === "weekly" && (
                    <div className="flex flex-wrap gap-3">
                      {WEEKDAYS.map((d) => (
                        <label key={d.value} className="flex items-center gap-1.5 text-sm">
                          <input
                            type="checkbox"
                            checked={form.weekdays.includes(d.value)}
                            onChange={() => handleToggleWeekday(d.value)}
                          />
                          {d.label}
                        </label>
                      ))}
                    </div>
                  )}
                  {form.recurrenceType === "monthly" && (
                    <div className="flex items-center gap-2">
                      <Label className="text-sm">매월</Label>
                      <Input
                        type="number"
                        min={1}
                        max={31}
                        value={form.monthDay}
                        onChange={(e) => update({ monthDay: e.target.value })}
                        className="w-20"
                      />
                      <span className="text-sm text-slate-500">일</span>
                    </div>
                  )}
                  {errors.monthDay && (
                    <p className="text-xs text-red-500">{errors.monthDay}</p>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="notif-rtime">발송 시각 (한국 시간) *</Label>
                      <Input
                        id="notif-rtime"
                        type="time"
                        value={form.time}
                        onChange={(e) => update({ time: e.target.value })}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="notif-rstart">시작일 *</Label>
                      <Input
                        id="notif-rstart"
                        type="date"
                        value={form.startDate}
                        onChange={(e) => update({ startDate: e.target.value })}
                        className="mt-1"
                      />
                    </div>
                  </div>
                  {(errors.time || errors.startDate) && (
                    <p className="text-xs text-red-500">{errors.time || errors.startDate}</p>
                  )}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="notif-rend">종료일 (선택)</Label>
                      <Input
                        id="notif-rend"
                        type="date"
                        value={form.endDate}
                        onChange={(e) => update({ endDate: e.target.value })}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="notif-rmax">최대 발송 횟수 (선택)</Label>
                      <Input
                        id="notif-rmax"
                        type="number"
                        min={1}
                        value={form.maxCount}
                        onChange={(e) => update({ maxCount: e.target.value })}
                        placeholder="제한 없음"
                        className="mt-1"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">
                    종료일과 최대 횟수를 모두 비우면 종료일 없이 반복됩니다. 반복 발송은 개별 학습자 지정을 지원하지 않습니다.
                  </p>
                </div>
              )}
            </div>

            <div>
              <Label>발송 대상 *</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {TARGET_OPTIONS.filter(
                  (opt) => form.sendMethod !== "recurring" || opt.value !== "individual"
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update({ targetType: opt.value })}
                    className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                      form.targetType === opt.value
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {errors.targetType && (
                <p className="mt-1 text-xs text-red-500">{errors.targetType}</p>
              )}
            </div>

            {form.targetType === "segment" && (
              <div>
                <Label>회원 자격 대상 *</Label>
                <p className="mt-1 text-xs text-slate-400">
                  한 번에 하나의 대상 정책만 선택할 수 있습니다.
                </p>
                <div className="mt-2 space-y-2">
                  {SEGMENT_OPTIONS.map((opt) => {
                    const active = form.targetSegment === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelectSegment(opt.value)}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          active
                            ? "border-blue-500 bg-blue-50"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <p className="text-sm font-medium text-slate-800">{opt.label}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
                {errors.targetSegment && (
                  <p className="mt-1 text-xs text-red-500">{errors.targetSegment}</p>
                )}

                <label className="mt-3 flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.includeAdmins}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, includeAdmins: e.target.checked, preview: null }))
                    }
                  />
                  관리자 계정 포함 (기본값: 제외)
                </label>

                {/* 예상 수신자 수 미리보기 */}
                <div className="mt-3 rounded-xl bg-slate-50 p-3">
                  {previewLoading ? (
                    <p className="text-xs text-slate-400">수신자 수를 계산하는 중...</p>
                  ) : form.preview ? (
                    <dl className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <dt className="text-slate-500">예상 수신자</dt>
                        <dd className="font-bold text-slate-800">
                          {form.preview.recipientCount.toLocaleString()}명
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">전체 회원</dt>
                        <dd className="text-slate-600">
                          {form.preview.total.toLocaleString()}명
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">학습자(관리자 제외)</dt>
                        <dd className="text-slate-600">
                          {form.preview.activeCount.toLocaleString()}명
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-slate-500">제외된 관리자</dt>
                        <dd className="text-slate-600">
                          {form.preview.excludedAdminCount.toLocaleString()}명
                        </dd>
                      </div>
                      {form.preview.recipientCount === 0 && (
                        <p className="pt-1 text-red-500">해당 조건의 수신자가 없습니다.</p>
                      )}
                    </dl>
                  ) : (
                    <p className="text-xs text-slate-400">대상을 선택하면 수신자 수가 표시됩니다.</p>
                  )}
                </div>
              </div>
            )}

            {form.targetType === "levels" && (
              <div>
                <Label>대상 레벨 *</Label>
                <div className="mt-2 flex flex-wrap gap-2">
                  {LEVEL_KEYS.map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleToggleLevel(lvl)}
                      className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                        form.targetLevels.includes(lvl)
                          ? "bg-blue-600 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {LEVEL_LABELS[lvl]}
                    </button>
                  ))}
                </div>
                {errors.targetLevels && (
                  <p className="mt-1 text-xs text-red-500">{errors.targetLevels}</p>
                )}
              </div>
            )}

            {form.targetType === "individual" && (
              <div>
                <Label>받을 학습자 *</Label>
                {selectedLearners.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedLearners.map((l) => (
                      <span
                        key={l.id}
                        className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-700"
                      >
                        {l.full_name || l.email || l.id}
                        <button
                          type="button"
                          onClick={() => handleToggleUser(l.id)}
                          aria-label={`${l.full_name || l.email || l.id} 선택 취소`}
                          className="ml-0.5 rounded-full p-0.5 hover:bg-blue-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="relative mt-2">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="이름 또는 이메일로 학습자 검색"
                    className="pl-9"
                  />
                </div>
                <div className="mt-2 max-h-52 overflow-y-auto rounded-xl border border-slate-200">
                  {learnersLoading ? (
                    <p className="px-3 py-4 text-xs text-slate-400">학습자 목록을 불러오는 중...</p>
                  ) : searchResults.length === 0 ? (
                    <p className="px-3 py-4 text-xs text-slate-400">
                      {learners.length === 0 ? "표시할 학습자가 없습니다." : "검색 결과가 없습니다."}
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {searchResults.slice(0, 30).map((l) => (
                        <li key={l.id}>
                          <button
                            type="button"
                            onClick={() => handleToggleUser(l.id)}
                            className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50"
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-slate-800">
                                {l.full_name || "(이름 없음)"}
                              </span>
                              <span className="block truncate text-xs text-slate-500">
                                {l.email || l.id}
                              </span>
                            </span>
                            <Check className="h-4 w-4 shrink-0 text-blue-500" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {errors.targetUserIds && (
                  <p className="mt-1 text-xs text-red-500">{errors.targetUserIds}</p>
                )}
                <p className="mt-1 text-xs text-slate-400">
                  관리자 계정은 목록에서 제외됩니다. 여러 명 선택 가능합니다.
                </p>
              </div>
            )}

            <div>
              <Label htmlFor="notif-link">연결 페이지 (선택)</Label>
              <select
                id="notif-link"
                value={
                  LINK_PRESETS.some((p) => p.value === form.linkUrl) || form.linkUrl === ""
                    ? form.linkUrl
                    : "__custom"
                }
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === "__custom") {
                    update({ linkUrl: "https://" });
                  } else {
                    update({ linkUrl: v });
                  }
                }}
                className="mt-2 h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {LINK_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
                <option value="__custom">직접 입력</option>
              </select>
              {!LINK_PRESETS.some((p) => p.value === form.linkUrl) && form.linkUrl !== "" && (
                <Input
                  className="mt-2"
                  value={form.linkUrl}
                  onChange={(e) => update({ linkUrl: e.target.value })}
                  placeholder="/path 또는 https://..."
                />
              )}
              {errors.linkUrl && <p className="mt-1 text-xs text-red-500">{errors.linkUrl}</p>}
            </div>

            {form.sendMethod !== "recurring" && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="notif-start">노출 시작 시각 (선택)</Label>
                <Input
                  id="notif-start"
                  type="datetime-local"
                  value={form.startsAt}
                  onChange={(e) => update({ startsAt: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="notif-expires">노출 종료 시각 (선택)</Label>
                <Input
                  id="notif-expires"
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) => update({ expiresAt: e.target.value })}
                />
                {errors.expiresAt && (
                  <p className="mt-1 text-xs text-red-500">{errors.expiresAt}</p>
                )}
              </div>
            </div>
            )}
          </div>

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={sending}
              className="rounded-xl"
            >
              취소
            </Button>
            {form.sendMethod !== "recurring" && (
              <Button
                variant="outline"
                onClick={handleSaveDraft}
                disabled={sending}
                className="rounded-xl"
              >
                {sending ? "저장 중..." : "임시저장"}
              </Button>
            )}
            <Button
              onClick={handleSendClick}
              disabled={sending}
              className="rounded-xl bg-blue-600 text-white hover:bg-blue-700"
            >
              {sending
                ? "처리 중..."
                : form.sendMethod === "scheduled"
                ? "예약 등록"
                : form.sendMethod === "recurring"
                ? "반복 등록"
                : "발송"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {form.sendMethod === "scheduled"
                ? "예약 알림을 등록하시겠습니까?"
                : form.sendMethod === "recurring"
                ? "반복 알림을 등록하시겠습니까?"
                : "알림을 발송하시겠습니까?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {form.sendMethod === "recurring"
                ? `설정한 반복 일정에 따라 자동 발송됩니다.\n제목: ${form.title.trim()}`
                : form.sendMethod === "scheduled"
                ? `설정한 예약 시각에 자동 발송됩니다.\n제목: ${form.title.trim()}`
                : form.targetType === "segment" && form.preview
                ? `${getSegmentLabel(form.targetSegment)} ${form.preview.recipientCount.toLocaleString()}명에게 알림이 발송됩니다.\n제목: ${form.title.trim()}`
                : "선택한 대상 학습자에게 알림이 표시됩니다."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {form.targetType === "segment" && form.preview && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <div className="flex justify-between">
                <span>발송 대상</span>
                <span className="font-medium">{getSegmentLabel(form.targetSegment)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span>예상 수신자</span>
                <span className="font-bold">
                  {form.preview.recipientCount.toLocaleString()}명
                </span>
              </div>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>발송 취소</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmSend}
              disabled={
                sending ||
                (form.targetType === "segment" &&
                  (!form.preview || form.preview.recipientCount === 0))
              }
              className="bg-blue-600 text-white hover:bg-blue-700"
            >
              {sending
                ? "처리 중..."
                : form.sendMethod === "recurring"
                ? "반복 등록"
                : form.sendMethod === "scheduled"
                ? "예약 등록"
                : form.targetType === "segment" && form.preview
                ? `${form.preview.recipientCount.toLocaleString()}명에게 발송`
                : "알림 발송"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}