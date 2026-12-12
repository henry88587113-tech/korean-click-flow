import {
  sortNotices,
  formatDate,
  formatDateRange,
  getNoticePreview,
} from "@/lib/noticeUtils";

export const NOTICE_STATUS_META = {
  draft: { label: "초안", cls: "bg-slate-100 text-slate-600" },
  scheduled: { label: "예약", cls: "bg-amber-100 text-amber-700" },
  active: { label: "공개 중", cls: "bg-green-100 text-green-700" },
  ended: { label: "종료", cls: "bg-purple-100 text-purple-700" },
  hidden: { label: "비공개", cls: "bg-slate-200 text-slate-500" },
};

export const NOTICE_STATUS_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "draft", label: "초안" },
  { value: "scheduled", label: "예약" },
  { value: "active", label: "공개 중" },
  { value: "ended", label: "종료" },
  { value: "hidden", label: "비공개" },
];

export const NOTICE_CATEGORIES = [
  "공지",
  "대회 일정",
  "이벤트",
  "업데이트",
  "점검",
  "기타",
];

export const NOTICE_DATE_RANGES = [
  { value: "all", label: "전체 기간" },
  { value: "today", label: "오늘" },
  { value: "7d", label: "최근 7일" },
  { value: "30d", label: "최근 30일" },
];

export const NOTICE_SORT_OPTIONS = [
  { value: "default", label: "기본 (고정→공개→예약→최신)" },
  { value: "latest", label: "최신 작성" },
  { value: "publishAt", label: "공개 예정일" },
  { value: "views", label: "조회수" },
  { value: "category", label: "카테고리" },
  { value: "title", label: "제목" },
];

export function deriveNoticeStatus(n, now = Date.now()) {
  if (!n) return "draft";
  if (n.status === "draft") return "draft";
  if (!n.isPublished) return "hidden";
  const pub = n.publishAt ? new Date(n.publishAt).getTime() : null;
  if (pub && pub > now) return "scheduled";
  const end = n.eventEndAt ? new Date(n.eventEndAt).getTime() : null;
  if (end && end < now) return "ended";
  return "active";
}

export function noticeStatusMeta(value) {
  return NOTICE_STATUS_META[value] || NOTICE_STATUS_META.draft;
}

export function withinDateRangeNotice(ref, range, now = Date.now()) {
  if (!ref || range === "all") return true;
  const t = new Date(ref).getTime();
  if (Number.isNaN(t)) return false;
  const dayMs = 86400000;
  if (range === "today") {
    const s = new Date(now);
    s.setHours(0, 0, 0, 0);
    return t >= s.getTime();
  }
  if (range === "7d") return t >= now - 7 * dayMs;
  if (range === "30d") return t >= now - 30 * dayMs;
  return true;
}

export function noticeMatchesSearch(n, q) {
  if (!q) return true;
  const hay = [n.title, n.content, n.updatedBy, n.id]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

const STATUS_RANK = { active: 0, scheduled: 1, draft: 2, hidden: 3, ended: 4 };

export function sortNoticesBy(arr, key) {
  if (key === "default") {
    return [...arr].sort((a, b) => {
      const pin = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
      if (pin !== 0) return pin;
      const sa = STATUS_RANK[deriveNoticeStatus(a)] ?? 9;
      const sb = STATUS_RANK[deriveNoticeStatus(b)] ?? 9;
      if (sa !== sb) return sa - sb;
      return new Date(b.created_date || 0) - new Date(a.created_date || 0);
    });
  }
  if (key === "latest")
    return [...arr].sort(
      (a, b) => new Date(b.created_date || 0) - new Date(a.created_date || 0)
    );
  if (key === "publishAt")
    return [...arr].sort((a, b) => {
      const pa = a.publishAt ? new Date(a.publishAt).getTime() : 0;
      const pb = b.publishAt ? new Date(b.publishAt).getTime() : 0;
      return pa - pb;
    });
  if (key === "views")
    return [...arr].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
  if (key === "category")
    return [...arr].sort((a, b) => (a.category || "").localeCompare(b.category || ""));
  if (key === "title")
    return [...arr].sort((a, b) => (a.title || "").localeCompare(b.title || ""));
  return [...arr];
}

export { sortNotices, formatDate, formatDateRange, getNoticePreview };