import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n/I18nContext';
import { useMyTeacherMessages } from '@/hooks/useMyTeacherMessages';
import { pickTranslation } from '@/lib/studentMessenger';

/**
 * 📬 선생님 메시지 — 마이페이지(/my-learning) 맨 위 진입 카드 + 안 읽은 메시지 빨간 배지.
 */
export default function TeacherMessagesEntryCard() {
  const { t } = useI18n();
  const { messages, unreadCount, loading } = useMyTeacherMessages();
  const latest = messages[0];
  if (loading && !messages.length) return null;

  return (
    <Link
      to="/teacher-messages"
      data-testid="teacher-messages-entry"
      className="mt-4 block rounded-2xl border border-indigo-200 bg-white p-4 text-left shadow-sm transition hover:border-indigo-400 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-2xl" aria-hidden="true">📬</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-extrabold text-slate-800">{t('p21.msg.entryTitle')}</span>
            {unreadCount > 0 ? (
              <span
                data-testid="teacher-messages-entry-badge"
                aria-label={t('p21.msg.unreadAria', { n: unreadCount })}
                className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-red-500 px-1.5 py-0.5 text-xs font-extrabold leading-none text-white"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            ) : null}
            <span className="ml-auto shrink-0 rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">{t('p21.msg.entryCta')} ›</span>
          </div>
          <p className="mt-1 break-keep text-sm text-slate-600">{t('p21.msg.entryDesc')}</p>
          {latest ? (
            <p className="mt-1.5 truncate rounded-lg bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-500" data-testid="teacher-messages-entry-latest">
              {latest.kind === 'report' ? `📊 ${t('p21.msg.reportTitle')}` : pickTranslation(latest, 'translated') || latest.text_ko}
            </p>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
