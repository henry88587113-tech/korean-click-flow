import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/I18nContext';
import { useMyTeacherMessages } from '@/hooks/useMyTeacherMessages';

/** 헤더용 📬 선생님 메시지 아이콘 + 안 읽은 빨간 배지 (로그인 학생에게만 보임). */
export default function TeacherMessagesBellLink() {
  const { t } = useI18n();
  const { unreadCount } = useMyTeacherMessages();
  const badge = unreadCount > 99 ? '99+' : String(unreadCount);
  return (
    <Link
      to="/teacher-messages"
      data-testid="header-teacher-messages"
      aria-label={unreadCount > 0 ? t('p21.msg.unreadAria', { n: unreadCount }) : t('p21.msg.title')}
      title={t('p21.msg.title')}
      className="relative inline-flex h-8 w-8 items-center justify-center rounded-full text-lg transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 xl:h-9 xl:w-9"
    >
      <span aria-hidden="true">📬</span>
      {unreadCount > 0 ? (
        <span
          data-testid="header-teacher-messages-badge"
          className="absolute -right-0.5 -top-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-extrabold leading-[18px] text-white"
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}
