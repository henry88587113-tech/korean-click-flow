/**
 * 버그 신고 프론트엔드 유틸 (상태 정규화·라벨·필터·이미지 파싱).
 * 백엔드 shared/bugStatusUtils.ts와 동일 매핑을 유지한다.
 */

export const BUG_CANONICAL_STATUS_LABELS = {
  pending: "접수됨",
  in_progress: "처리 중",
  resolved: "해결 완료",
  closed: "종료",
};

export const BUG_CANONICAL_STATUS_TONE = {
  pending: "bg-amber-100 text-amber-700",
  in_progress: "bg-blue-100 text-blue-700",
  resolved: "bg-emerald-100 text-emerald-700",
  closed: "bg-slate-100 text-slate-600",
};

export const BUG_STATUS_FILTERS = [
  { value: "all", label: "전체" },
  { value: "pending", label: "접수됨" },
  { value: "in_progress", label: "처리 중" },
  { value: "resolved", label: "해결 완료" },
  { value: "closed", label: "종료" },
];

export function normalizeBugStatus(status) {
  switch (status) {
    case "in_progress": return "in_progress";
    case "resolved": return "resolved";
    case "closed": return "closed";
    case "reviewing":
    case "need_info":
    case "planned": return "in_progress";
    case "rejected": return "closed";
    case "submitted":
    case "pending":
    default: return "pending";
  }
}

export function getBugStatusLabel(status) {
  return BUG_CANONICAL_STATUS_LABELS[normalizeBugStatus(status)] || status || "";
}

export function getBugStatusTone(status) {
  return BUG_CANONICAL_STATUS_TONE[normalizeBugStatus(status)] || "bg-slate-100 text-slate-600";
}

export function shortBugId(id) {
  if (!id) return "";
  return id.length > 8 ? id.slice(-8) : id;
}

export function parseImageUrls(json) {
  try {
    const arr = JSON.parse(json || "[]");
    return Array.isArray(arr) ? arr.filter((u) => typeof u === "string") : [];
  } catch {
    return [];
  }
}

export function parseImageMeta(json) {
  try {
    const arr = JSON.parse(json || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}