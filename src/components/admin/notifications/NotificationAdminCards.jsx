import { Eye, RotateCw, Ban, Trash2, MoreHorizontal, Pencil, Zap } from "lucide-react";
import { useState } from "react";
import NotificationTypeBadge from "./NotificationTypeBadge";
import NotificationStatusBadge from "./NotificationStatusBadge";
import ReadRateProgress from "./ReadRateProgress";
import {
  deriveKind,
  normalizeStatus,
  computeReadRate,
} from "@/lib/adminNotificationStats";
import { formatTargetLabel, formatDateTime } from "@/lib/notificationUtils";

/**
 * 모바일 알림 카드 목록. 가로 스크롤 금지, 버튼 44px 이상.
 * 관리 액션은 더보기 메뉴로 묶음.
 */
export default function NotificationAdminCards({
  items,
  nameById,
  readMap,
  nonAdminCount,
  levelCounts,
  onAction,
  onOpenDetail,
}) {
  return (
    <div className="space-y-3">
      {items.map((n) => {
        const st = normalizeStatus(n);
        const kind = deriveKind(n);
        const rr = computeReadRate(n, readMap?.[n.id] || 0, nonAdminCount, levelCounts);
        return (
          <MobileCard
            key={n.id}
            n={n}
            st={st}
            kind={kind}
            rr={rr}
            nameById={nameById}
            onAction={onAction}
            onOpenDetail={onOpenDetail}
          />
        );
      })}
    </div>
  );
}

function MobileCard({ n, st, kind, rr, nameById, onAction, onOpenDetail }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const acts = [
    { key: "detail", label: "상세 보기", Icon: Eye },
    { key: "edit", label: "수정", Icon: Pencil, show: st === "draft" || st === "scheduled" },
    { key: "sendNow", label: "즉시 발송", Icon: Zap, show: st === "scheduled" },
    { key: "cancel", label: "예약 취소", Icon: Ban, show: st === "scheduled" },
    { key: "resend", label: "재발송", Icon: RotateCw, show: st === "sent" || st === "failed" || st === "expired" },
    { key: "delete", label: "삭제", Icon: Trash2 },
  ].filter((a) => a.show !== false);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <NotificationTypeBadge kind={kind} />
          <p className="mt-2 break-words font-bold text-slate-800">{n.title}</p>
          {n.message && (
            <p className="mt-1 line-clamp-2 text-sm text-slate-500">{n.message}</p>
          )}
        </div>
        <NotificationStatusBadge notification={n} />
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-slate-500">
        <div className="col-span-2">
          <dt className="inline font-medium text-slate-400">발송 대상 </dt>
          <dd className="inline text-slate-600">{formatTargetLabel(n, nameById)}</dd>
        </div>
        <div>
          <dt className="inline font-medium text-slate-400">발송일 </dt>
          <dd className="inline text-slate-600">{n.sent_at ? formatDateTime(n.sent_at) : "—"}</dd>
        </div>
        <div>
          <dt className="inline font-medium text-slate-400">수신자 </dt>
          <dd className="inline text-slate-600">{rr.computable ? `${rr.read}/${rr.denom}` : "—"}</dd>
        </div>
      </dl>

      <div className="mt-3">
        <ReadRateProgress
          computable={rr.computable}
          rate={rr.rate}
          read={rr.read}
          denom={rr.denom}
          compact
        />
      </div>

      <div className="relative mt-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onOpenDetail(n)}
          className="inline-flex h-11 items-center gap-1 rounded-xl bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Eye className="h-4 w-4" /> 상세 보기
        </button>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="관리 메뉴"
          aria-expanded={menuOpen}
          className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-500"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
        {menuOpen && (
          <div className="absolute bottom-12 right-0 z-10 w-40 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
            {acts
              .filter((a) => a.key !== "detail")
              .map((a) => {
                const Icon = a.Icon;
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onAction(n, a.key);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm text-slate-600 hover:bg-slate-50"
                  >
                    <Icon className="h-4 w-4" /> {a.label}
                  </button>
                );
              })}
          </div>
        )}
      </div>
    </div>
  );
}