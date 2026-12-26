import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteHeader from '@/components/SiteHeader';
import { useI18n } from '@/i18n/I18nContext';
import { useMyTeacherMessages } from '@/hooks/useMyTeacherMessages';
import TeacherMessageCard from '@/components/student/TeacherMessageCard';

const TUTORIAL_KEY = 'kcf.teacherMsg.tutorial.v1';

function readTutorialDone() {
  try {
    return localStorage.getItem(TUTORIAL_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function writeTutorialDone() {
  try {
    localStorage.setItem(TUTORIAL_KEY, '1');
  } catch (e) { /* noop */ }
}

/**
 * 📬 학생용 「선생님 메시지」 (#/teacher-messages · 로그인 학생 전용)
 *   · 첫 진입 3단계 '어떻게 하는지' 안내 카드(건너뛰기 data-testid="tutorial-skip")
 *   · 내 언어로 번역된 알림 · 📊 내 학습 리포트 · 🔊 읽어주기 · [✅ 확인했어요] · 내 언어로 답장(🎤)
 *   · 내 uid 의 메시지/답장만 조회(다른 학생 기록 절대 미노출)
 */
export default function TeacherMessagesPage() {
  const { t } = useI18n();
  const { messages, replies, loading, error, unreadCount, refetch } = useMyTeacherMessages();
  const [showTutorial, setShowTutorial] = useState(() => !readTutorialDone());

  const finishTutorial = () => {
    writeTutorialDone();
    setShowTutorial(false);
  };

  const pinned = useMemo(() => messages.filter((m) => m && m.pinned), [messages]);
  const rest = useMemo(() => messages.filter((m) => m && !m.pinned), [messages]);

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50" data-testid="teacher-messages-page">
      <SiteHeader />

      <main className="mx-auto w-full max-w-3xl px-4 py-6 md:py-10">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-2xl font-extrabold text-slate-800">
              <span aria-hidden="true">📬</span>
              <span>{t('p21.msg.title')}</span>
              {unreadCount > 0 ? (
                <span data-testid="teacher-messages-unread-count" className="inline-flex min-w-[24px] items-center justify-center rounded-full bg-red-500 px-2 py-0.5 text-xs font-extrabold text-white">
                  {unreadCount}
                </span>
              ) : null}
            </h1>
            <p className="mt-1 text-sm text-slate-600">{t('p21.msg.subtitle')}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowTutorial(true)}
              data-testid="tutorial-reopen"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              ❓ {t('p21.msg.tutorialReopen')}
            </button>
            <button
              type="button"
              onClick={refetch}
              disabled={loading}
              data-testid="teacher-messages-refresh"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {t('p21.msg.refresh')}
            </button>
          </div>
        </div>

        {/* 🧭 첫 진입 3단계 '어떻게 하는지' 안내 카드 (초1·70대도 3초에 이해) */}
        {showTutorial ? (
          <section
            data-testid="tutorial-card"
            aria-label={t('p21.msg.tutorialTitle')}
            className="mt-4 rounded-2xl border-2 border-indigo-300 bg-white p-4 shadow-md"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-indigo-900">🧭 {t('p21.msg.tutorialTitle')}</h2>
              <button
                type="button"
                onClick={finishTutorial}
                data-testid="tutorial-skip"
                className="rounded-lg px-2 py-1 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                {t('p21.msg.tutorialSkip')}
              </button>
            </div>
            <ol className="mt-3 space-y-2">
              {[
                { title: t('p21.msg.t1Title').replace(/^[①②③]\s*/, ''), desc: t('p21.msg.t1Desc'), tid: 'tutorial-step-1' },
                { title: t('p21.msg.t2Title').replace(/^[①②③]\s*/, ''), desc: t('p21.msg.t2Desc'), tid: 'tutorial-step-2' },
                { title: t('p21.msg.t3Title').replace(/^[①②③]\s*/, ''), desc: t('p21.msg.t3Desc'), tid: 'tutorial-step-3' },
              ].map((s) => (
                <li key={s.tid} data-testid={s.tid} className="flex items-start gap-2.5 rounded-xl bg-indigo-50/60 px-3 py-2">
                  <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-extrabold text-white" aria-hidden="true">{s.tid.slice(-1)}</span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-800">{s.title}</div>
                    <div className="mt-0.5 break-keep text-xs leading-relaxed text-slate-600">{s.desc}</div>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={finishTutorial}
                data-testid="tutorial-start"
                className="inline-flex min-h-[44px] items-center rounded-xl bg-indigo-600 px-5 py-2 text-sm font-extrabold text-white shadow-sm hover:bg-indigo-700"
              >
                {t('p21.msg.tutorialStart')} ▶
              </button>
            </div>
          </section>
        ) : null}

        {error ? (
          <div data-testid="teacher-messages-error" className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-bold text-amber-800">
            {t('p21.msg.sendFail')}
          </div>
        ) : null}

        {loading && messages.length === 0 ? (
          <div data-testid="teacher-messages-loading" className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-bold text-slate-500">
            {t('p21.msg.loading')}
          </div>
        ) : null}

        {!loading && !error && messages.length === 0 ? (
          <div data-testid="teacher-messages-empty" className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <div className="text-3xl" aria-hidden="true">📭</div>
            <p className="mt-2 text-base font-extrabold text-slate-700">{t('p21.msg.empty')}</p>
            <p className="mt-1 text-sm text-slate-500">{t('p21.msg.emptyHint')}</p>
          </div>
        ) : null}

        {pinned.length ? (
          <section className="mt-5 space-y-3" data-testid="pinned-section">
            <div className="flex items-center gap-2 text-sm font-extrabold text-amber-700">
              <span aria-hidden="true">📌</span>
              <span>{t('p21.msg.pinned')}</span>
            </div>
            {pinned.map((m) => (
              <TeacherMessageCard key={m.id} message={m} replies={replies} onChanged={refetch} />
            ))}
          </section>
        ) : null}

        <section className="mt-5 space-y-3" data-testid="messages-section">
          {rest.map((m) => (
            <TeacherMessageCard key={m.id} message={m} replies={replies} onChanged={refetch} />
          ))}
        </section>

        <div className="mt-8 text-center">
          <Link to="/my-learning" className="text-sm font-bold text-indigo-600 underline hover:text-indigo-800">
            ← {t('p21.msg.backMyPage')}
          </Link>
        </div>
      </main>
    </div>
  );
}
