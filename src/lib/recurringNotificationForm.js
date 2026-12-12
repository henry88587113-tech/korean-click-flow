export const WEEKDAYS = [
  { value: 0, label: "일" },
  { value: 1, label: "월" },
  { value: 2, label: "화" },
  { value: 3, label: "수" },
  { value: 4, label: "목" },
  { value: 5, label: "금" },
  { value: 6, label: "토" },
];

export const RECURRENCE_TYPE_LABELS = {
  daily: "매일",
  weekly: "매주",
  monthly: "매월",
};

export const RECURRENCE_STATUS_META = {
  active: { label: "진행 중", className: "bg-emerald-100 text-emerald-700" },
  paused: { label: "일시정지", className: "bg-amber-100 text-amber-700" },
  completed: { label: "완료", className: "bg-slate-200 text-slate-600" },
  cancelled: { label: "취소", className: "bg-rose-100 text-rose-700" },
  failed: { label: "실패", className: "bg-red-100 text-red-600" },
};

export const OCCURRENCE_STATUS_META = {
  pending: { label: "대기", className: "bg-slate-100 text-slate-500" },
  sent: { label: "발송 완료", className: "bg-emerald-100 text-emerald-700" },
  failed: { label: "실패", className: "bg-red-100 text-red-600" },
  skipped: { label: "건너뜀", className: "bg-slate-200 text-slate-500" },
};

export const SEGMENT_LABELS = {
  premium: "프리미엄 회원",
  free_education: "무료교육 승인 회원",
  free: "일반 무료회원",
  premium_or_free_education: "프리미엄 또는 무료교육 회원",
  non_premium: "프리미엄이 아닌 회원",
  expiring_subscription: "구독 만료 예정 회원",
  expired_subscription: "구독 만료 회원",
};

export function formatSeoul(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function recurrenceSummary(n) {
  const t = n?.recurrence_type;
  const time = n?.recurrence_time || "09:00";
  if (t === "daily") return `매일 ${time}`;
  if (t === "weekly") {
    const days = (n.recurrence_weekdays || [])
      .slice()
      .sort((a, b) => a - b)
      .map((w) => WEEKDAYS[w]?.label || "")
      .join(", ");
    return `매주 ${days || "-"} ${time}`;
  }
  if (t === "monthly") return `매월 ${n.recurrence_month_day || 1}일 ${time}`;
  return time;
}

export function targetSummary(n) {
  if (n?.target_segment) return `회원자격별 · ${SEGMENT_LABELS[n.target_segment] || n.target_segment}`;
  if (n?.target_type === "all") return "전체 학습자";
  if (n?.target_type === "levels") return `레벨별 · ${(n.target_levels || []).join(", ")}`;
  if (n?.target_type === "individual") return `개별 · ${(n.target_user_ids || []).length}명`;
  return "-";
}

export function buildRecurringPayload(form) {
  const p = {
    type: form.type,
    title: form.title,
    message: form.message,
    target_type: form.targetType,
    include_admins: false,
    recurrence_type: form.recurrenceType,
    recurrence_time: form.time,
    recurrence_start_date: form.startDate,
  };
  if (form.targetType === "levels") p.target_levels = form.targetLevels;
  if (form.targetType === "segment") p.target_segment = form.targetSegment;
  if (form.recurrenceType === "weekly") p.recurrence_weekdays = form.weekdays;
  if (form.recurrenceType === "monthly") p.recurrence_month_day = Number(form.monthDay);
  if (form.endDate) p.recurrence_end_date = form.endDate;
  if (form.maxCount) p.recurrence_max_count = Number(form.maxCount);
  if (form.linkUrl) p.link_url = form.linkUrl;
  if (form.imageUrl) p.image_url = form.imageUrl;
  if (form.youtubeUrl) p.youtube_url = form.youtubeUrl;
  return p;
}