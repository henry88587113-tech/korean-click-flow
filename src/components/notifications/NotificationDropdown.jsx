import React from "react";
import { Gift, Megaphone, Loader2, AlertCircle, Inbox, CheckCheck, ClipboardList } from "lucide-react";
import { formatTimeAgo, getNotificationTypeLabel } from "@/lib/notificationUtils";
import { useI18n } from "@/i18n/I18nContext";

export default function NotificationDropdown({
  notifications,
  unreadCount,
  loading,
  error,
  onOpenDetail,
  onMarkAllRead,
  onRetry,
  onClose,
}) {
  const { t } = useI18n();
  const recent = notifications.slice(0, 8);

  return (
    <div className="absolute right-0 top-full z-50 mt-2 w-[min(380px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-slate-800">{t("notification.title")}</span>
          {unreadCount > 0 && (
            <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-600">
              {unreadCount}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onMarkAllRead}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 disabled:cursor-not-allowed disabled:text-slate-300"
        >
          <CheckCheck className="h-3.5 w-3.5" />
          {t("notification.markAllRead")}
        </button>
      </div>

      <div className="max-h-[60vh] overflow-y-auto">
        {loading && recent.length === 0 ? (
          <div className="flex flex-col items-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center px-4 py-8 text-center">
            <AlertCircle className="h-6 w-6 text-red-400" />
            <p className="mt-2 text-sm text-red-600">{t("notification.error")}</p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              {t("common.retry")}
            </button>
          </div>
        ) : recent.length === 0 ? (
          <div className="flex flex-col items-center px-4 py-8 text-center">
            <Inbox className="h-6 w-6 text-slate-300" />
            <p className="mt-2 text-sm text-slate-500">{t("notification.empty")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.map((n) => {
              const isEvent = n.type === "event";
              const isHomework = n.type === "homework";
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(n)}
                    aria-label={`${n.isRead ? "" : t("notification.unread") + ", "}${n.title}`}
                    className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                      n.isRead ? "bg-white" : "bg-blue-50/40"
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                        isHomework ? "bg-rose-100 text-rose-600" : isEvent ? "bg-amber-100 text-amber-600" : "bg-blue-100 text-blue-600"
                      }`}
                      aria-hidden="true"
                    >
                      {isHomework ? <ClipboardList className="h-4 w-4" /> : isEvent ? <Gift className="h-4 w-4" /> : <Megaphone className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`truncate text-sm ${
                            n.isRead ? "font-medium text-slate-700" : "font-bold text-slate-900"
                          }`}
                        >
                          {n.title}
                        </span>
                        {!n.isRead && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full bg-red-500"
                            aria-label={t("notification.unread")}
                          />
                        )}
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{n.message}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${isHomework ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-500"}`}>
                          {getNotificationTypeLabel(n.type)}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatTimeAgo(n.sentAt)}
                        </span>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-slate-100 p-2">
        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-lg py-2 text-center text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          {t("notification.list")}
        </button>
      </div>
    </div>
  );
}