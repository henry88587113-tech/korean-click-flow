import { Eye, RotateCw, Ban, Trash2, ArrowUp, ArrowDown, ArrowUpDown, Pencil, Zap } from "lucide-react";
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from "@/components/ui/tooltip";
import NotificationTypeBadge from "./NotificationTypeBadge";
import NotificationStatusBadge from "./NotificationStatusBadge";
import ReadRateProgress from "./ReadRateProgress";
import {
  deriveKind,
  normalizeStatus,
  computeReadRate,
} from "@/lib/adminNotificationStats";
import { formatTargetLabel, formatDateTime } from "@/lib/notificationUtils";

const SORTABLE = {
  title: "제목",
  sentAt: "발송일",
  status: "상태",
  denom: "대상 수",
  rate: "읽음률",
};

function SortHeader({ label, active, dir, onClick }) {
  return (
    <th className="px-4 py-3 font-medium">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 hover:text-slate-700"
      >
        {label}
        {active ? (
          dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
        ) : (
          <ArrowUpDown className="h-3 w-3 text-slate-300" />
        )}
      </button>
    </th>
  );
}

function ActionButton({ icon: Icon, label, onClick, tone }) {
  const toneCls =
    tone === "danger"
      ? "text-red-500 hover:bg-red-50"
      : tone === "warn"
      ? "text-amber-600 hover:bg-amber-50"
      : "text-slate-500 hover:bg-slate-100";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${toneCls}`}
        >
          <Icon className="h-4 w-4" />
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function getActions(n, st) {
  const acts = [{ key: "detail", label: "상세 보기", Icon: Eye, tone: "default" }];
  if (st === "draft" || st === "scheduled") {
    acts.push({ key: "edit", label: "수정", Icon: Pencil, tone: "default" });
  }
  if (st === "scheduled") {
    acts.push({ key: "sendNow", label: "즉시 발송", Icon: Zap, tone: "default" });
    acts.push({ key: "cancel", label: "예약 취소", Icon: Ban, tone: "warn" });
  }
  if (st === "sent" || st === "failed" || st === "expired") {
    acts.push({ key: "resend", label: "재발송", Icon: RotateCw, tone: "default" });
  }
  acts.push({ key: "delete", label: "삭제", Icon: Trash2, tone: "danger" });
  return acts;
}

/**
 * 데스크톱 알림 목록 테이블(정렬·상태·읽음률·관리 액션 Tooltip).
 * 행 클릭 시 상세 보기. 관리 영역 클릭은 행 클릭과 분리.
 */
export default function NotificationAdminTable({
  items,
  nameById,
  readMap,
  nonAdminCount,
  levelCounts,
  sortKey,
  sortDir,
  onSort,
  onAction,
  onOpenDetail,
}) {
  return (
    <TooltipProvider delayDuration={200}>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[960px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-3 font-medium">종류</th>
              <SortHeader
                label={SORTABLE.title}
                active={sortKey === "title"}
                dir={sortDir}
                onClick={() => onSort("title")}
              />
              <th className="px-4 py-3 font-medium">발송 대상</th>
              <SortHeader
                label={SORTABLE.status}
                active={sortKey === "status"}
                dir={sortDir}
                onClick={() => onSort("status")}
              />
              <SortHeader
                label={SORTABLE.denom}
                active={sortKey === "denom"}
                dir={sortDir}
                onClick={() => onSort("denom")}
              />
              <th className="px-4 py-3 font-medium">읽음 수</th>
              <SortHeader
                label={SORTABLE.rate}
                active={sortKey === "rate"}
                dir={sortDir}
                onClick={() => onSort("rate")}
              />
              <SortHeader
                label={SORTABLE.sentAt}
                active={sortKey === "sentAt"}
                dir={sortDir}
                onClick={() => onSort("sentAt")}
              />
              <th className="px-4 py-3 font-medium">예약/노출 시각</th>
              <th className="px-4 py-3 font-medium">관리</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((n) => {
              const st = normalizeStatus(n);
              const kind = deriveKind(n);
              const rr = computeReadRate(n, readMap?.[n.id] || 0, nonAdminCount, levelCounts);
              return (
                <tr
                  key={n.id}
                  onClick={() => onOpenDetail(n)}
                  className="cursor-pointer transition-colors hover:bg-slate-50"
                >
                  <td className="px-4 py-3">
                    <NotificationTypeBadge kind={kind} />
                  </td>
                  <td className="px-4 py-3">
                    <p className="line-clamp-1 max-w-[240px] font-medium text-slate-800">{n.title}</p>
                    {n.message && (
                      <p className="line-clamp-1 max-w-[240px] text-xs text-slate-400">{n.message}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatTargetLabel(n, nameById)}</td>
                  <td className="px-4 py-3">
                    <NotificationStatusBadge notification={n} />
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {rr.computable ? rr.denom : "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{rr.read}</td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="w-[140px]">
                      <ReadRateProgress
                        computable={rr.computable}
                        rate={rr.rate}
                        read={rr.read}
                        denom={rr.denom}
                        compact
                      />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {n.sent_at ? formatDateTime(n.sent_at) : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {n.scheduled_at
                      ? formatDateTime(n.scheduled_at)
                      : n.starts_at
                      ? formatDateTime(n.starts_at)
                      : "—"}
                  </td>
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      {getActions(n, st).map((a) => (
                        <ActionButton
                          key={a.key}
                          icon={a.Icon}
                          label={a.label}
                          tone={a.tone}
                          onClick={() => onAction(n, a.key)}
                        />
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </TooltipProvider>
  );
}