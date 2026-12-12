import { formatDateTime } from "@/lib/notificationUtils";

/**
 * 버그 신고 날짜 3종(접수일·처리 시작일·해결일/종료일) 표시.
 * - 값이 없는 행은 표시하지 않는다("-" 미출력).
 * - 상태 정책:
 *   pending: 접수일
 *   in_progress: 접수일 + 처리 시작일
 *   resolved: 접수일 + 처리 시작일 + 해결일
 *   closed: 접수일 + 처리 시작일(있으면) + 종료일
 * - 과거 데이터(in_progress_at 없음)는 해당 행을 숨기고 오류 없이 렌더.
 */
export default function BugReportDateList({ bug }) {
  if (!bug) return null;
  const st = bug.status;
  const rows = [];

  const created = bug.created_date || bug.created_at;
  if (created) rows.push(["접수일", formatDateTime(created)]);

  if (st === "in_progress" || st === "resolved" || st === "closed") {
    if (bug.in_progress_at) rows.push(["처리 시작일", formatDateTime(bug.in_progress_at)]);
  }
  if (st === "resolved" && bug.resolved_at) {
    rows.push(["해결일", formatDateTime(bug.resolved_at)]);
  }
  if (st === "closed" && bug.resolved_at) {
    rows.push(["종료일", formatDateTime(bug.resolved_at)]);
  }

  if (rows.length === 0) return null;
  return (
    <dl className="space-y-1 text-xs text-slate-400">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-2">
          <dt className="shrink-0 font-medium">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}