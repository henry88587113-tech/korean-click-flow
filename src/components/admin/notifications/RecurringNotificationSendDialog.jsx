import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import { Loader2, Repeat } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  WEEKDAYS,
  SEGMENT_LABELS,
  buildRecurringPayload,
} from "@/lib/recurringNotificationForm";
import {
  createRecurringApi,
  manageRecurringApi,
} from "@/services/recurringNotificationService";
import { previewSegmentApi } from "@/services/notificationService";

function todaySeoul() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

const LEVELS = [
  { value: "beginner", label: "초급" },
  { value: "intermediate", label: "중급" },
  { value: "advanced", label: "고급" },
];

function emptyForm() {
  return {
    type: "general",
    title: "",
    message: "",
    targetType: "all",
    targetLevels: [],
    targetSegment: "",
    recurrenceType: "daily",
    weekdays: [],
    monthDay: 1,
    time: "09:00",
    startDate: todaySeoul(),
    endDate: "",
    maxCount: "",
    linkUrl: "",
    imageUrl: "",
    youtubeUrl: "",
  };
}

function fromParent(n) {
  if (!n) return emptyForm();
  return {
    type: n.type || "general",
    title: n.title || "",
    message: n.message || "",
    targetType: n.target_segment ? "segment" : n.target_type || "all",
    targetLevels: Array.isArray(n.target_levels) ? n.target_levels : [],
    targetSegment: n.target_segment || "",
    recurrenceType: n.recurrence_type || "daily",
    weekdays: Array.isArray(n.recurrence_weekdays) ? n.recurrence_weekdays : [],
    monthDay: n.recurrence_month_day || 1,
    time: n.recurrence_time || "09:00",
    startDate: n.recurrence_start_date || todaySeoul(),
    endDate: n.recurrence_end_date || "",
    maxCount: n.recurrence_max_count ? String(n.recurrence_max_count) : "",
    linkUrl: n.link_url || "",
    imageUrl: n.image_url || "",
    youtubeUrl: n.youtube_url || "",
  };
}

export default function RecurringNotificationSendDialog({
  open,
  onOpenChange,
  onSaved,
  editing,
}) {
  const [form, setForm] = useState(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [segCount, setSegCount] = useState(null);
  const [segLoading, setSegLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(editing ? fromParent(editing) : emptyForm());
      setSegCount(null);
    }
  }, [open, editing]);

  useEffect(() => {
    let alive = true;
    if (form.targetType === "segment" && form.targetSegment) {
      setSegLoading(true);
      previewSegmentApi(form.targetSegment, false)
        .then((d) => {
          if (alive) setSegCount(d?.recipient_count ?? null);
        })
        .catch(() => {
          if (alive) setSegCount(null);
        })
        .finally(() => {
          if (alive) setSegLoading(false);
        });
    } else {
      setSegCount(null);
    }
    return () => {
      alive = false;
    };
  }, [form.targetType, form.targetSegment]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const toggleWeekday = (v) =>
    setForm((f) => ({
      ...f,
      weekdays: f.weekdays.includes(v)
        ? f.weekdays.filter((w) => w !== v)
        : [...f.weekdays, v],
    }));

  const toggleLevel = (v) =>
    setForm((f) => ({
      ...f,
      targetLevels: f.targetLevels.includes(v)
        ? f.targetLevels.filter((l) => l !== v)
        : [...f.targetLevels, v],
    }));

  const canSubmit =
    form.title.trim() &&
    form.message.trim() &&
    form.startDate &&
    /^\d{1,2}:\d{2}$/.test(form.time) &&
    (form.targetType !== "levels" || form.targetLevels.length > 0) &&
    (form.targetType !== "segment" || form.targetSegment) &&
    (form.recurrenceType !== "weekly" || form.weekdays.length > 0) &&
    (form.recurrenceType !== "monthly" || (form.monthDay >= 1 && form.monthDay <= 31));

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      const payload = buildRecurringPayload(form);
      if (editing) {
        await manageRecurringApi(editing.id, "edit", payload);
        toast.success("반복 알림 일정을 수정했습니다.");
      } else {
        await createRecurringApi(payload);
        toast.success("반복 알림을 등록했습니다.");
      }
      onSaved?.();
      onOpenChange(false);
    } catch (e) {
      toast.error(e?.message || "처리에 실패했습니다. 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Repeat className="h-5 w-5 text-blue-600" />
            {editing ? "반복 알림 일정 수정" : "새 반복 알림 등록"}
          </DialogTitle>
          <DialogDescription>
            매일/매주/매월 자동 발송되는 반복 알림을 설정합니다. 매 회차 수신자는 서버에서 재계산됩니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* 종류 */}
          <div className="grid gap-2">
            <Label>알림 종류</Label>
            <Select value={form.type} onValueChange={(v) => set("type", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="general">일반 공지</SelectItem>
                <SelectItem value="event">이벤트</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label>제목</Label>
            <Input
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={60}
              placeholder="알림 제목(최대 60자)"
            />
          </div>

          <div className="grid gap-2">
            <Label>내용</Label>
            <Textarea
              value={form.message}
              onChange={(e) => set("message", e.target.value)}
              maxLength={500}
              rows={3}
              placeholder="알림 본문(최대 500자)"
            />
          </div>

          {/* 대상 */}
          <div className="grid gap-2">
            <Label>발송 대상</Label>
            <div className="flex flex-wrap gap-2">
              {[
                { v: "all", l: "전체 학습자" },
                { v: "levels", l: "레벨별" },
                { v: "segment", l: "회원자격별" },
              ].map((o) => (
                <Button
                  key={o.v}
                  type="button"
                  variant={form.targetType === o.v ? "default" : "outline"}
                  onClick={() => set("targetType", o.v)}
                  className="rounded-xl"
                >
                  {o.l}
                </Button>
              ))}
            </div>
            {form.targetType === "levels" && (
              <div className="flex flex-wrap gap-4 pt-1">
                {LEVELS.map((l) => (
                  <label key={l.value} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.targetLevels.includes(l.value)}
                      onCheckedChange={() => toggleLevel(l.value)}
                    />
                    {l.label}
                  </label>
                ))}
              </div>
            )}
            {form.targetType === "segment" && (
              <div className="space-y-1">
                <Select value={form.targetSegment} onValueChange={(v) => set("targetSegment", v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="세그먼트 선택" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(SEGMENT_LABELS).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {segLoading && <p className="text-xs text-slate-400">수신자 수 계산 중…</p>}
                {form.targetSegment && segCount !== null && (
                  <p className="text-xs text-slate-500">예상 수신자: {segCount}명</p>
                )}
              </div>
            )}
          </div>

          {/* 반복 유형 */}
          <div className="grid gap-2">
            <Label>반복 유형</Label>
            <div className="flex flex-wrap gap-2">
              {[
                { v: "daily", l: "매일" },
                { v: "weekly", l: "매주" },
                { v: "monthly", l: "매월" },
              ].map((o) => (
                <Button
                  key={o.v}
                  type="button"
                  variant={form.recurrenceType === o.v ? "default" : "outline"}
                  onClick={() => set("recurrenceType", o.v)}
                  className="rounded-xl"
                >
                  {o.l}
                </Button>
              ))}
            </div>
            {form.recurrenceType === "weekly" && (
              <div className="flex flex-wrap gap-3 pt-1">
                {WEEKDAYS.map((d) => (
                  <label key={d.value} className="flex items-center gap-1.5 text-sm">
                    <Checkbox
                      checked={form.weekdays.includes(d.value)}
                      onCheckedChange={() => toggleWeekday(d.value)}
                    />
                    {d.label}
                  </label>
                ))}
              </div>
            )}
            {form.recurrenceType === "monthly" && (
              <div className="flex items-center gap-2 pt-1">
                <Label className="text-sm">매월</Label>
                <Input
                  type="number"
                  min={1}
                  max={31}
                  value={form.monthDay}
                  onChange={(e) => set("monthDay", e.target.value)}
                  className="w-20"
                />
                <span className="text-sm text-slate-500">일</span>
              </div>
            )}
          </div>

          {/* 발송 시각 */}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>발송 시각 (한국 시간)</Label>
              <Input
                type="time"
                value={form.time}
                onChange={(e) => set("time", e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label>시작일</Label>
              <Input
                type="date"
                value={form.startDate}
                onChange={(e) => set("startDate", e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>종료일 (선택)</Label>
              <Input
                type="date"
                value={form.endDate}
                onChange={(e) => set("endDate", e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label>최대 발송 횟수 (선택)</Label>
              <Input
                type="number"
                min={1}
                value={form.maxCount}
                onChange={(e) => set("maxCount", e.target.value)}
                placeholder="제한 없음"
              />
            </div>
          </div>
          <p className="text-xs text-slate-400">
            종료일과 최대 횟수를 모두 비우면 종료일 없이 반복됩니다.
          </p>

          {/* 미디어 링크 (선택) */}
          <div className="grid gap-2">
            <Label>링크 (선택)</Label>
            <Input
              value={form.linkUrl}
              onChange={(e) => set("linkUrl", e.target.value)}
              placeholder="내부 경로(/) 또는 https:// URL"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            취소
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit || submitting}
            className="bg-blue-600 text-white hover:bg-blue-700"
          >
            {submitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {editing ? "수정 저장" : "반복 알림 등록"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}