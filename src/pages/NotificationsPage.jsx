import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Gift, Megaphone, Loader2, AlertCircle, Inbox, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import {
  fetchMyNotifications,
  markNotificationReadApi,
  markAllNotificationsReadApi,
} from "@/services/notificationService";
import { formatTimeAgo, getNotificationTypeLabel, openNotificationLink } from "@/lib/notificationUtils";
import { useNotificationDetail } from "@/hooks/useNotificationDetail";
import NotificationDetailModal from "@/components/notifications/NotificationDetailModal";
import { useI18n } from "@/i18n/I18nContext";

const FILTERS = [
  { key: "all", tKey: "common.all" },
  { key: "unread", tKey: "notification.unread" },
  { key: "event", tKey: "nav.newNews" },
  { key: "general", tKey: "notice.title" },
];

const PAGE_SIZE = 20;

export default function NotificationsPage() {
  const [filter, setFilter] = useState("all");
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const navigate = useNavigate();
  const { t } = useI18n();
  const mountedRef = useRef(true);

  const markRead = useCallback(async (id) => {
    try {
      await markNotificationReadApi(id);
    } catch {
      return false;
    }
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    return true;
  }, []);

  const detail = useNotificationDetail({ markRead });

  const handleNavigate = (linkUrl) => {
    detail.close();
    openNotificationLink(navigate, linkUrl);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const data = await fetchMyNotifications(filter);
      if (!mountedRef.current) return;
      setItems(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      if (!mountedRef.current) return;
      setError(true);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsReadApi();
    } catch {
      // ignore
    }
    load();
  };

  const visible = items.slice(0, limit);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-800">{t("notification.title")}</h1>
            {unreadCount > 0 && (
              <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-red-100 px-1.5 py-0.5 text-xs font-bold text-red-600">
                {unreadCount}
              </span>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkAll}
            disabled={unreadCount === 0}
            className="h-9 rounded-xl"
          >
            {t("notification.markAllRead")}
          </Button>
        </div>

        <div className="mb-5 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => {
                setFilter(f.key);
                setLimit(PAGE_SIZE);
              }}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                filter === f.key
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {t(f.tKey)}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="flex flex-col items-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-red-200 bg-red-50 px-6 py-16 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="mt-3 text-sm font-medium text-red-600">
              {t("notification.error")}
            </p>
            <Button variant="outline" onClick={load} className="mt-4 h-11 rounded-xl px-5">
              <RotateCcw className="mr-2 h-4 w-4" />
              {t("common.retry")}
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
            <Inbox className="h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-500">
              {t("notification.empty")}
            </p>
          </div>
        ) : (
          <>
            <ul className="space-y-3">
              {visible.map((n) => {
                const isEvent = n.type === "event";
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => detail.open(n)}
                      aria-label={`${n.isRead ? "" : t("notification.unread") + ", "}${n.title}`}
                      className={`w-full cursor-pointer rounded-2xl border p-4 text-left transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                        n.isRead
                          ? "border-slate-200 bg-white"
                          : "border-blue-200 bg-blue-50/40"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                            isEvent
                              ? "bg-amber-100 text-amber-600"
                              : "bg-blue-100 text-blue-600"
                          }`}
                          aria-hidden="true"
                        >
                          {isEvent ? (
                            <Gift className="h-4 w-4" />
                          ) : (
                            <Megaphone className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`text-sm ${
                                n.isRead
                                  ? "font-medium text-slate-700"
                                  : "font-bold text-slate-900"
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
                          <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                          <div className="mt-2 flex items-center gap-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-500">
                              {getNotificationTypeLabel(n.type)}
                            </span>
                            <span className="text-xs text-slate-400">
                              {formatTimeAgo(n.sentAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            {items.length > limit && (
              <div className="mt-5 flex justify-center">
                <Button variant="outline" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                  {t("common.more")}
                </Button>
              </div>
            )}
          </>
        )}
      </main>
      <SiteFooter />
      <NotificationDetailModal
        notification={detail.selected}
        open={detail.isOpen}
        onOpenChange={(o) => {
          if (!o) detail.close();
        }}
        isMarkingRead={detail.isMarkingRead}
        markReadError={detail.markReadError}
        onRetry={detail.retry}
        onNavigate={handleNavigate}
      />
    </div>
  );
}