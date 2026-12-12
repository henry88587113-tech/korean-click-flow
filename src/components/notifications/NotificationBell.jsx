import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { useNotifications } from "@/hooks/useNotifications";
import { useNotificationDetail } from "@/hooks/useNotificationDetail";
import NotificationDropdown from "@/components/notifications/NotificationDropdown";
import NotificationDetailModal from "@/components/notifications/NotificationDetailModal";
import { openNotificationLink } from "@/lib/notificationUtils";
import { useI18n } from "@/i18n/I18nContext";

export default function NotificationBell() {
  const {
    isAuthenticated,
    notifications,
    unreadCount,
    loading,
    error,
    refetch,
    markRead,
    markAllRead,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const navigate = useNavigate();
  const detail = useNotificationDetail({ markRead });
  const { t } = useI18n();

  const handleOpenDetail = (n) => {
    setOpen(false);
    // 숙제 알림은 누르면 설명 모달 없이 바로 해당 게임/교재로 이동한다.
    if (n.type === "homework" && n.linkUrl) {
      markRead(n.id);
      openNotificationLink(navigate, n.linkUrl);
      return;
    }
    detail.open(n);
  };

  const handleNavigate = (linkUrl) => {
    detail.close();
    openNotificationLink(navigate, linkUrl);
  };

  useEffect(() => {
    if (!open) return undefined;
    const handleClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!isAuthenticated) return null;

  const showBadge = unreadCount > 0;
  const badge = unreadCount > 99 ? "99+" : String(unreadCount);
  const ariaLabel = showBadge
    ? `${t("notification.unread")} ${unreadCount}`
    : t("notification.title");

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) refetch();
        }}
        aria-label={ariaLabel}
        aria-haspopup="true"
        aria-expanded={open}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full text-slate-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {showBadge && (
          <span
            className="absolute -right-0.5 -top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#0b1d3f]"
            aria-hidden="true"
          >
            {badge}
          </span>
        )}
      </button>
      {open && (
        <NotificationDropdown
          notifications={notifications}
          unreadCount={unreadCount}
          loading={loading}
          error={error}
          onOpenDetail={handleOpenDetail}
          onMarkAllRead={markAllRead}
          onRetry={refetch}
          onClose={() => setOpen(false)}
        />
      )}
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