/**
 * 버그 신고 상태 정규화(shared 단일 원본).
 * 공식 4단계: pending / in_progress / resolved / closed.
 * 기존 레거시 상태(submitted/reviewing/need_info/planned/rejected)을
 * 공식 상태로 매핑하여 통계·표시·필터에 일관되게 사용한다.
 */
export type BugCanonicalStatus = "pending" | "in_progress" | "resolved" | "closed";

export function normalizeBugStatus(status: string | null | undefined): BugCanonicalStatus {
  switch (status) {
    case "in_progress":
      return "in_progress";
    case "resolved":
      return "resolved";
    case "closed":
      return "closed";
    case "reviewing":
    case "need_info":
    case "planned":
      return "in_progress";
    case "rejected":
      return "closed";
    case "submitted":
    case "pending":
    default:
      return "pending";
  }
}

export const BUG_OPEN_STATUSES: BugCanonicalStatus[] = ["pending", "in_progress"];