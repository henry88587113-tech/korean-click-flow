import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bot, DoorOpen, KeyRound, Lock, Mic, Sparkles, Volume2 } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';

/**
 * HomeAiEscapeSection — 메인 화면 전면에 배치하는 신규 기능 2종 소개
 *  · AI 한국어 아바타 대화 (/ai-tutor)
 *  · 한국어 미로 방탈출 (/escape)
 *  문구는 p6.home.* i18n 키를 쓴다(10개 언어).
 */
export default function HomeAiEscapeSection() {
  const { t } = useI18n();

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50/70 via-white to-white py-14 md:py-20">
      <div className="pointer-events-none absolute -left-24 top-10 h-64 w-64 rounded-full bg-blue-200/40 blur-3xl" />
      <div className="pointer-events-none absolute -right-20 bottom-0 h-64 w-64 rounded-full bg-violet-200/40 blur-3xl" />

      <div className="relative mx-auto max-w-6xl px-4">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-1.5 text-[12.5px] font-extrabold text-white shadow-sm">
            <Sparkles className="h-4 w-4" /> {t('p6.home.badge')}
          </span>
          <h2 className="mt-4 break-keep text-2xl font-extrabold text-slate-900 md:text-3xl">
            {t('p6.home.title')}
          </h2>
          <p className="mx-auto mt-2 max-w-2xl break-keep text-sm leading-relaxed text-slate-500 md:text-base">
            {t('p6.home.sub')}
          </p>
        </div>

        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          {/* AI 아바타 대화 */}
          <Link
            to="/ai-tutor"
            className="group relative overflow-hidden rounded-3xl border border-blue-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl md:p-6"
          >
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-blue-100/70 blur-2xl" />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[10.5px] font-extrabold text-blue-700">
                  <Mic className="h-3 w-3" /> {t('p6.home.aiTag')}
                </span>
                <h3 className="mt-2 break-keep text-xl font-extrabold text-slate-900 md:text-2xl">{t('p6.home.aiTitle')}</h3>
                <p className="mt-1.5 break-keep text-[13px] leading-relaxed text-slate-600">{t('p6.home.aiDesc')}</p>
              </div>
              <div className="relative hidden shrink-0 sm:block">
                <div className="flex h-24 w-24 items-center justify-center rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-lg shadow-blue-500/25 transition group-hover:scale-105">
                  <svg viewBox="0 0 100 100" className="h-20 w-20" aria-hidden="true">
                    <circle cx="50" cy="44" r="25" fill="#f7d9be" />
                    <path d="M25 44c0-18 11-29 25-29s25 11 25 29c-4-8-9-13-16-15-8 5-18 7-27 6-4 4-6 7-7 9z" fill="#2b2533" />
                    <circle cx="42" cy="45" r="3.2" fill="#1f2937" />
                    <circle cx="58" cy="45" r="3.2" fill="#1f2937" />
                    <path d="M44 56c4 3 8 3 12 0" stroke="#9f1239" strokeWidth="2.6" strokeLinecap="round" fill="none" />
                    <path d="M75 38c6 8 5 22-2 30" stroke="#0f172a" strokeWidth="4" fill="none" strokeLinecap="round" />
                    <circle cx="73" cy="70" r="3.4" fill="#38bdf8" />
                  </svg>
                </div>
              </div>
            </div>

            <ul className="relative mt-4 space-y-1.5">
              {['p6.home.aiBullet1', 'p6.home.aiBullet2', 'p6.home.aiBullet3'].map((key) => (
                <li key={key} className="flex items-start gap-1.5 text-[12px] leading-relaxed text-slate-600">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
                  <span className="break-keep">{t(key)}</span>
                </li>
              ))}
            </ul>

            <div className="relative mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-[13.5px] font-extrabold text-white shadow-sm transition group-hover:from-blue-500 group-hover:to-indigo-500">
                <Bot className="h-4 w-4" /> {t('p6.home.aiCta')} <ArrowRight className="h-4 w-4" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[10.5px] font-bold text-slate-500">
                <Volume2 className="h-3 w-3" /> {t('p6.home.aiFree')}
              </span>
            </div>
          </Link>

          {/* 미로 방탈출 */}
          <Link
            to="/escape"
            className="group relative overflow-hidden rounded-3xl border border-indigo-200/40 bg-gradient-to-br from-slate-900 via-indigo-950 to-violet-950 p-5 text-white shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-xl md:p-6"
          >
            <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-violet-500/20 blur-2xl" />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-2.5 py-1 text-[10.5px] font-extrabold text-amber-200">
                  <Lock className="h-3 w-3" /> {t('p6.home.escapeTag')}
                </span>
                <h3 className="mt-2 break-keep text-xl font-extrabold md:text-2xl">{t('p6.home.escapeTitle')}</h3>
                <p className="mt-1.5 break-keep text-[13px] leading-relaxed text-indigo-100/80">{t('p6.home.escapeDesc')}</p>
              </div>
              {/* 미니 미로 그림 */}
              <div className="relative hidden shrink-0 sm:block">
                <div className="grid h-24 w-24 grid-cols-4 grid-rows-4 gap-[3px] rounded-2xl bg-white/5 p-1.5 ring-1 ring-white/10">
                  {Array.from({ length: 16 }).map((_, i) => {
                    if (i === 5) return <span key={i} className="rounded-[3px] bg-amber-400/80" />;
                    if (i === 10) return <span key={i} className="rounded-[3px] bg-emerald-400/80" />;
                    if (i === 15) return <span key={i} className="flex items-center justify-center rounded-[3px] bg-white/10"><span className="h-2.5 w-2.5 rounded-full bg-indigo-300" /></span>;
                    return <span key={i} className={'rounded-[3px] ' + (i % 3 === 0 ? 'bg-white/20' : 'bg-white/5')} />;
                  })}
                </div>
              </div>
            </div>

            <ul className="relative mt-4 space-y-1.5">
              {['p6.home.escapeBullet1', 'p6.home.escapeBullet2', 'p6.home.escapeBullet3'].map((key) => (
                <li key={key} className="flex items-start gap-1.5 text-[12px] leading-relaxed text-indigo-100/75">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
                  <span className="break-keep">{t(key)}</span>
                </li>
              ))}
            </ul>

            <div className="relative mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2.5 text-[13.5px] font-extrabold text-slate-900 shadow-sm transition group-hover:from-amber-300 group-hover:to-orange-400">
                <DoorOpen className="h-4 w-4" /> {t('p6.home.escapeCta')} <ArrowRight className="h-4 w-4" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10.5px] font-bold text-indigo-100/80">
                <KeyRound className="h-3 w-3" /> {t('p6.home.escapeFree')}
              </span>
            </div>
          </Link>
        </div>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-slate-400">
          {t('p6.home.note')}
        </p>
      </div>
    </section>
  );
}
