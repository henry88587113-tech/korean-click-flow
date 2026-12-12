/**
 * 관리자 알림 발송 대시보드용 순수 집계/정규화 유틸.
 * - DB 시각은 서버 UTC 원본, 표시는 Asia/Seoul(formatDateTime 사용측에서 변환).
 * - 가짜 수치 금지: denom(실제 수신자 수)을 알 수 없으면 읽음률을 "집계 불가"로 처리.
 * - 기존 Notification 발송 로직/엔티티 변경 없음(읽기 전용 집계).
 */

export const NOTIFICATION_KINDS = [
  { key: "all", label: "전체" },
  { key: "personal", label: "개인 알림" },
  { key: "broadcast", label: "전체 공지" },
  { key: "event", label: "이벤트" },
  { key: "system", label: "시스템 알림" },
  { key: "bug", label: "버그 알림" },
  { key: "inquiry", label: "문의 답변" },
];

export const NOTIFICATION_STATUSES = [
  { key: "all", label: "전체 상태" },
  { key: "draft", label: "임시저장" },
  { key: "scheduled", label: "예약중" },
  { key: "sent", label: "발송 완료" },
  { key: "failed", label: "실패" },
  { key: "cancelled", label: "취소" },
  { key: "expired", label: "만료" },
];

export const DATE_RANGES = [
  { key: "all", label: "전체 기간" },
  { key: "today", label: "오늘" },
  { key: "7d", label: "최근 7일" },
  { key: "30d", label: "최근 30일" },
  { key: "custom", label: "직접 선택" },
];

export const STATUS_SORT_ORDER = {
  scheduled: 0,
  sent: 1,
  expired: 2,
  cancelled: 3,
  failed: 4,
  draft: 5,
};

export const STATUS_META = {
  draft: { label: "임시저장", className: "bg-slate-100 text-slate-500" },
  scheduled: { label: "예약중", className: "bg-amber-100 text-amber-700" },
  sent: { label: "발송 완료", className: "bg-emerald-100 text-emerald-700" },
  failed: { label: "실패", className: "bg-red-100 text-red-600" },
  cancelled: { label: "취소", className: "bg-slate-200 text-slate-600" },
  expired: { label: "만료", className: "bg-purple-100 text-purple-600" },
};

export const KIND_META = {
  bug: { label: "버그 알림", icon: "Bug", bg: "bg-red-50", text: "text-red-600", dot: "bg-red-500" },
  inquiry: { label: "문의 답변", icon: "MessageCircle", bg: "bg-blue-50", text: "text-blue-600", dot: "bg-blue-500" },
  system: { label: "시스템 알림", icon: "Info", bg: "bg-purple-50", text: "text-purple-600", dot: "bg-purple-500" },
  event: { label: "이벤트", icon: "Gift", bg: "bg-amber-50", text: "text-amber-600", dot: "bg-amber-500" },
  personal: { label: "개인 알림", icon: "User", bg: "bg-slate-100", text: "text-slate-600", dot: "bg-slate-400" },
  broadcast: { label: "전체 공지", icon: "Megaphone", bg: "bg-emerald-50", text: "text-emerald-600", dot: "bg-emerald-500" },
  segment: { label: "회원 자격별", icon: "Users", bg: "bg-indigo-50", text: "text-indigo-600", dot: "bg-indigo-500" },
};

export function deriveKind(n) {
  if (!n) return "broadcast";
  if (n.target_segment) return "segment";
  const t = String(n.type || "");
  if (t.startsWith("bug_report")) return "bug";
  if (t === "support_inquiry_answered") return "inquiry";
  const st = String(n.source_type || "");
  if (st === "notice" || st === "promotion_video") return "system";
  if (t === "event") return "event";
  if (n.target_type === "individual") return "personal";
  return "broadcast";
}

export function normalizeStatus(n) {
  if (!n) return "scheduled";
  if (n.status === "draft") return "draft";
  if (n.status === "scheduled") return "scheduled";
  if (n.status === "failed") return "failed";
  if (n.status === "cancelled") return "cancelled";
  if (n.status === "sent") {
    const now = Date.now();
    if (n.starts_at) {
      const s = new Date(n.starts_at).getTime();
      if (Number.isFinite(s) && s > now) return "scheduled";
    }
    if (n.expires_at) {
      const e = new Date(n.expires_at).getTime();
      if (Number.isFinite(e) && e < now) return "expired";
    }
    return "sent";
  }
  return "scheduled";
}

// 실제 수신자 수(denom). 알 수 없으면 null(읽음률 집계 불가).
export function computeDenom(n, nonAdminCount, levelCounts) {
  if (!n) return null;
  if (n.target_type === "individual") {
    const ids = Array.isArray(n.target_user_ids) ? n.target_user_ids : [];
    return ids.length > 0 ? ids.length : null;
  }
  if (n.target_type === "all") {
    return Number.isFinite(nonAdminCount) && nonAdminCount > 0 ? nonAdminCount : null;
  }
  if (n.target_type === "levels") {
    const levels = Array.isArray(n.target_levels) ? n.target_levels : [];
    const total = levels.reduce((s, l) => s + (levelCounts?.[l] || 0), 0);
    return total > 0 ? total : null;
  }
  return null;
}

export function computeReadRate(n, readCount, nonAdminCount, levelCounts) {
  const denom = computeDenom(n, nonAdminCount, levelCounts);
  if (!denom || denom <= 0) {
    return { computable: false, rate: 0, read: readCount || 0, denom: 0 };
  }
  const r = Math.min(readCount || 0, denom);
  return { computable: true, rate: r / denom, read: r, denom };
}

export function isToday(iso) {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function withinRange(iso, range, customStart, customEnd) {
  if (!iso) return false;
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return false;
  if (range === "all" || !range) return true;
  if (range === "today") return isToday(iso);
  const now = Date.now();
  if (range === "7d") return ms >= now - 7 * 86400000;
  if (range === "30d") return ms >= now - 30 * 86400000;
  if (range === "custom") {
    if (customStart && ms < new Date(customStart).getTime()) return false;
    if (customEnd && ms > new Date(customEnd).getTime() + 86400000) return false;
    return true;
  }
  return true;
}

export function computeKpis(items, readMap, nonAdminCount, levelCounts) {
  const k = {
    total: 0,
    personal: 0,
    broadcast: 0,
    scheduled: 0,
    sent: 0,
    failed: 0,
    todaySent: 0,
    avgReadRate: null,
  };
  let rateSum = 0;
  let rateCount = 0;
  for (const n of items) {
    k.total++;
    if (n.target_type === "individual") k.personal++;
    else k.broadcast++;
    const st = normalizeStatus(n);
    if (st === "scheduled") k.scheduled++;
    if (st === "sent") k.sent++;
    if (st === "failed") k.failed++;
    if (st === "sent" && isToday(n.sent_at)) k.todaySent++;
    if (n.status === "sent") {
      const rr = computeReadRate(n, readMap?.[n.id] || 0, nonAdminCount, levelCounts);
      if (rr.computable) {
        rateSum += rr.rate;
        rateCount++;
      }
    }
  }
  if (rateCount > 0) k.avgReadRate = rateSum / rateCount;
  return k;
}

export function matchesQuery(n, q, nameById) {
  if (!q) return true;
  const hay = [
    n.title || "",
    n.message || "",
    n.id || "",
    ...(Array.isArray(n.target_user_ids) ? n.target_user_ids : []),
  ]
    .map((s) => String(s).toLowerCase())
    .join(" ");
  if (hay.includes(q)) return true;
  // 수신자 이름/이메일(이름 맵 기반)
  const ids = Array.isArray(n.target_user_ids) ? n.target_user_ids : [];
  for (const id of ids) {
    const name = String(nameById?.[id] || "").toLowerCase();
    if (name.includes(q)) return true;
  }
  return false;
}