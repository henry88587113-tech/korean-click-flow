import { getYouTubeThumbnailUrl } from "@/lib/youtubeUtils";

export const PLACEMENTS = [
  { value: "main_top", label: "메인 상단" },
  { value: "main_mid", label: "메인 중간" },
  { value: "game_learning", label: "게임 학습" },
  { value: "mypage", label: "마이페이지" },
  { value: "other", label: "기타" },
];

export const AUDIENCES = [
  { value: "all", label: "전체 학습자" },
  { value: "free", label: "무료회원" },
  { value: "premium", label: "프리미엄 회원" },
  { value: "free_education", label: "무료교육 승인 회원" },
  { value: "level", label: "레벨별" },
  { value: "country", label: "국가별" },
];

export const STATUS_META = {
  draft: { label: "초안", cls: "bg-slate-100 text-slate-600" },
  scheduled: { label: "예약", cls: "bg-amber-100 text-amber-700" },
  active: { label: "노출 중", cls: "bg-green-100 text-green-700" },
  ended: { label: "노출 종료", cls: "bg-purple-100 text-purple-700" },
  hidden: { label: "숨김", cls: "bg-slate-200 text-slate-500" },
};

export const STATUS_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "draft", label: "초안" },
  { value: "scheduled", label: "예약" },
  { value: "active", label: "노출 중" },
  { value: "ended", label: "종료" },
  { value: "hidden", label: "숨김" },
];

export const DATE_RANGES = [
  { value: "all", label: "전체 기간" },
  { value: "today", label: "오늘" },
  { value: "7d", label: "최근 7일" },
  { value: "30d", label: "최근 30일" },
];

export const SORT_OPTIONS = [
  { value: "priority", label: "우선순위 (높은 순)" },
  { value: "latest", label: "최신 등록" },
  { value: "startAt", label: "노출 시작일" },
  { value: "endAt", label: "노출 종료일" },
];

export function deriveStatus(v, now = Date.now()) {
  if (!v) return "draft";
  if (v.status === "draft") return "draft";
  if (!v.isPublished) return "hidden";
  const start = v.startAt ? new Date(v.startAt).getTime() : null;
  const end = v.endAt ? new Date(v.endAt).getTime() : null;
  if (start && start > now) return "scheduled";
  if (end && end < now) return "ended";
  return "active";
}

export function getThumbnail(v) {
  if (!v) return "";
  return v.thumbnailUrl || getYouTubeThumbnailUrl(v.youtubeUrl) || "";
}

export function placementLabel(value) {
  return PLACEMENTS.find((p) => p.value === value)?.label || "기타";
}

export function audienceLabel(value) {
  return AUDIENCES.find((a) => a.value === value)?.label || "전체 학습자";
}

export function statusMeta(value) {
  return STATUS_META[value] || STATUS_META.draft;
}

export function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("ko-KR");
}

export function withinDateRange(ref, range, now = Date.now()) {
  if (!ref || range === "all") return true;
  const t = new Date(ref).getTime();
  if (Number.isNaN(t)) return false;
  const dayMs = 86400000;
  if (range === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return t >= start.getTime();
  }
  if (range === "7d") return t >= now - 7 * dayMs;
  if (range === "30d") return t >= now - 30 * dayMs;
  return true;
}

export function matchesSearch(v, q) {
  if (!q) return true;
  const hay = [v.title, v.description, v.youtubeUrl, v.updatedBy]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}

export function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const off = d.getTimezoneOffset();
  const local = new Date(d.getTime() - off * 60000);
  return local.toISOString().slice(0, 16);
}