import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useI18n } from '@/i18n/I18nContext';
import { useSpeechInput } from '@/hooks/useSpeechInput';
import { broadcastTeacherMessagesChanged } from '@/hooks/useMyTeacherMessages';
import {
  MESSENGER_LANGUAGES,
  normalizeLangCode,
  pickTranslation,
  getReportMetrics,
  reportImprovement,
  speechLocaleForLang,
  formatKstDateTime,
  formatDueLabel,
} from '@/lib/studentMessenger';
import { markMessageConfirmed, sendStudentReply } from '@/lib/studentMessengerService';
import { getGameNameKey } from '@/lib/gameDisplayNames';

function metricValue(row, t) {
  if (row.key === 'topGame' && row.code) {
    const key = getGameNameKey(row.code);
    if (key) {
      const v = t(key);
      if (v && v !== key) return v;
    }
  }
  return row.value;
}

function langEnglishName(code) {
  const hit = MESSENGER_LANGUAGES.find((l) => l.code === normalizeLangCode(code));
  return hit ? hit.englishName : 'English';
}

function speakText(text, langCode, onEnd) {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(String(text || ''));
    u.lang = speechLocaleForLang(langCode);
    u.rate = 0.95;
    u.onend = () => { if (onEnd) onEnd(); };
    u.onerror = () => { if (onEnd) onEnd(); };
    synth.speak(u);
    return true;
  } catch (e) {
    return false;
  }
}

export default function TeacherMessageCard({ message, replies = [], onChanged }) {
  const { t } = useI18n();
  const studentLang = normalizeLangCode(message.student_lang) || 'en';
  const translated = pickTranslation(message, 'translated') || message.text_ko || '';
  const isReport = message.kind === 'report';
  const report = message.report || null;

  const [showOriginal, setShowOriginal] = useState(false);
  const [showKoreanReport, setShowKoreanReport] = useState(false);
  const [speakingId, setSpeakingId] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [confirmedLocal, setConfirmedLocal] = useState(!!message.confirmed);
  const [confirmErr, setConfirmErr] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNote, setSentNote] = useState(false);
  const [sendErr, setSendErr] = useState(false);
  const [openReplyId, setOpenReplyId] = useState('');
  const boxRef = useRef(null);

  const confirmed = confirmedLocal || !!message.confirmed;
  const metrics = useMemo(() => (isReport ? getReportMetrics(report || {}) : []), [isReport, report]);
  const improve = useMemo(() => (isReport ? reportImprovement(report || {}) : { dir: 'none' }), [isReport, report]);

  const speakAll = useCallback(() => {
    if (speakingId) {
      try { window.speechSynthesis.cancel(); } catch (e) { /* noop */ }
      setSpeakingId('');
      return;
    }
    let text = translated;
    if (isReport && metrics.length) {
      const line = metrics.map((r) => `${t(`p21.msg.m.${r.key}`)} ${r.value}`).join(', ');
      text = `${translated}\n${line}`;
    }
    const ok = speakText(text, studentLang, () => setSpeakingId(''));
    if (ok) setSpeakingId(message.id); else setSpeakingId('');
  }, [speakingId, translated, isReport, metrics, t, studentLang, message.id]);

  const onConfirm = useCallback(async () => {
    if (confirmed || confirming) return;
    setConfirming(true);
    setConfirmErr(false);
    try {
      await markMessageConfirmed(message.id);
      setConfirmedLocal(true);
      broadcastTeacherMessagesChanged();
      if (onChanged) onChanged();
    } catch (e) {
      setConfirmErr(true);
    } finally {
      setConfirming(false);
    }
  }, [confirmed, confirming, message.id, onChanged]);

  const mic = useSpeechInput({
    lang: studentLang,
    onText: (text) => {
      setReplyText((prev) => {
        const next = prev && prev.trim() ? `${prev.trim()} ${text}` : text;
        return next.slice(0, 600);
      });
      setSentNote(false);
      setSendErr(false);
    },
  });

  const onSend = useCallback(async () => {
    const text = replyText.trim();
    if (!text || sending) return;
    setSending(true);
    setSendErr(false);
    setSentNote(false);
    try {
      const res = await sendStudentReply({ message, textOriginal: text, lang: studentLang });
      if (!res.ok) throw new Error(res.reason || 'send_failed');
      setReplyText('');
      setSentNote(true);
      broadcastTeacherMessagesChanged();
      if (onChanged) onChanged();
    } catch (e) {
      setSendErr(true);
    } finally {
      setSending(false);
    }
  }, [replyText, sending, message, studentLang, onChanged]);

  const myReplies = useMemo(
    () => (replies || []).filter((r) => r.message_id === message.id).sort((a, b) => (Number(a.created_ts) || 0) - (Number(b.created_ts) || 0)),
    [replies, message.id]
  );

  const improvementBadge = () => {
    if (!isReport || improve.dir === 'none') return null;
    const label = improve.dir === 'up' ? t('p21.msg.trendUp') : improve.dir === 'down' ? t('p21.msg.trendDown') : t('p21.msg.trendSame');
    const delta = improve.delta != null ? ` ${t('p21.msg.trendDelta', { n: `${improve.delta > 0 ? '+' : ''}${improve.delta}` })}` : '';
    const cls = improve.dir === 'up'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
      : improve.dir === 'down'
        ? 'border-rose-200 bg-rose-50 text-rose-700'
        : 'border-slate-200 bg-slate-50 text-slate-600';
    return (
      <span data-testid={`report-trend-${message.id}`} className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-extrabold ${cls}`}>
        {label}{delta}
      </span>
    );
  };

  return (
    <article
      data-testid={isReport ? `report-card-${message.id}` : `msg-card-${message.id}`}
      className={`overflow-hidden rounded-2xl border bg-white shadow-sm ${message.pinned ? 'border-amber-300 ring-1 ring-amber-200' : isReport ? 'border-indigo-200' : 'border-slate-200'}`}
    >
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2 text-[11px] font-bold text-slate-500">
        {message.pinned ? (
          <span data-testid={`msg-pinned-${message.id}`} className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">{t('p21.msg.pinned')}</span>
        ) : null}
        {isReport ? (
          <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-indigo-700">{t('p21.msg.reportTitle')}</span>
        ) : null}
        {message.due_date || message.due_label ? (
          <span data-testid={`msg-due-${message.id}`} className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">
            ⏳ {t('p21.msg.due', { date: message.due_label || formatDueLabel(message.due_date) })}
          </span>
        ) : null}
        <span className="ml-auto tabular-nums font-semibold text-slate-400">{formatKstDateTime(message.created_at)}</span>
      </div>

      <div className="px-4 py-4">
        {isReport ? (
          <section data-testid={`report-section-${message.id}`} className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-extrabold text-indigo-900">{t('p21.msg.reportTitle')}</h3>
              {improvementBadge()}
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-500">
                {langEnglishName(studentLang)}
              </span>
            </div>
            <p data-testid={`report-comment-${message.id}`} className="break-words text-[17px] font-bold leading-relaxed text-slate-800">
              {translated}
            </p>
            {metrics.length ? (
              <div data-testid={`report-metrics-${message.id}`} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {metrics.map((row) => (
                  <div key={row.key} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <div className="text-[11px] font-bold text-slate-500">{t(`p21.msg.m.${row.key}`)}</div>
                    <div className="mt-0.5 break-words text-[15px] font-extrabold text-slate-800 tabular-nums">
                      {metricValue(row, t)}
                      {row.sub ? <span className="ml-1 text-[11px] font-bold text-indigo-600">{row.sub}</span> : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p data-testid={`report-empty-${message.id}`} className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-500">
                {t('p21.msg.reportEmpty')}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={speakAll}
                data-testid={`report-listen-${message.id}`}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                {speakingId ? t('p21.msg.stop') : t('p21.msg.listen')}
              </button>
              <button
                type="button"
                onClick={() => setShowKoreanReport((v) => !v)}
                data-testid={`report-original-toggle-${message.id}`}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                {showKoreanReport ? t('p21.msg.hideReportKorean') : t('p21.msg.showReportKorean')}
              </button>
            </div>
            {showKoreanReport ? (
              <div data-testid={`report-original-${message.id}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
                <div className="font-bold">{message.text_ko}</div>
                {message.report ? (
                  <ul className="mt-1.5 space-y-0.5 text-xs font-semibold text-slate-600">
                    {metrics.map((r) => (
                      <li key={r.key}>· {t(`p21.msg.m.${r.key}`)}: {r.value}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : (
          <section className="space-y-3">
            <p data-testid={`msg-text-${message.id}`} className="break-words text-[18px] font-bold leading-relaxed text-slate-800">
              {translated}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={speakAll}
                data-testid={`msg-listen-${message.id}`}
                title={t('p21.msg.listen')}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                {speakingId ? t('p21.msg.stop') : t('p21.msg.listen')}
              </button>
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                data-testid={`msg-original-toggle-${message.id}`}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                {showOriginal ? t('p21.msg.originalHide') : t('p21.msg.original')}
              </button>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-500">
                {langEnglishName(studentLang)}
              </span>
            </div>
            {showOriginal ? (
              <div data-testid={`msg-original-${message.id}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold leading-relaxed text-slate-700">
                {message.text_ko}
              </div>
            ) : null}
          </section>
        )}

        {/* ✅ 확인했어요 */}
        <div className="mt-3 border-t border-slate-100 pt-3">
          {confirmed ? (
            <div data-testid={`confirm-done-${message.id}`} className="inline-flex items-center rounded-xl bg-emerald-50 px-3 py-2 text-sm font-extrabold text-emerald-700">
              {t('p21.msg.confirmed')}
            </div>
          ) : (
            <button
              type="button"
              onClick={onConfirm}
              disabled={confirming}
              data-testid={`confirm-btn-${message.id}`}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-600 px-4 py-2 text-[15px] font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
            >
              {t('p21.msg.confirm')}
            </button>
          )}
          {confirmErr ? (
            <p data-testid={`confirm-error-${message.id}`} className="mt-1 text-xs font-bold text-rose-600">{t('p21.msg.confirmFail')}</p>
          ) : null}
        </div>

        {/* 내 답장 · 선생님 답장 */}
        {myReplies.length ? (
          <div className="mt-3 space-y-2" data-testid={`replies-${message.id}`}>
            {myReplies.map((r) => {
              const isTeacher = r.from_role === 'teacher';
              const tr = pickTranslation(r, 'translated') || r.text_original || '';
              const showToggle = isTeacher ? (boolKey) => boolKey : null;
              return (
                <ReplyBubble key={r.id || r._id} reply={r} isTeacher={isTeacher} translated={tr} t={t} openReplyId={openReplyId} setOpenReplyId={setOpenReplyId} showToggle={showToggle} />
              );
            })}
          </div>
        ) : null}

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label className="block text-xs font-extrabold text-slate-600" htmlFor={`reply-${message.id}`}>
            {t('p21.msg.replyTitle')}
          </label>
          <div className="mt-1.5 flex items-start gap-1.5">
            <textarea
              id={`reply-${message.id}`}
              ref={boxRef}
              data-testid={`reply-input-${message.id}`}
              value={replyText}
              onChange={(e) => { setReplyText(e.target.value); setSentNote(false); setSendErr(false); }}
              rows={2}
              maxLength={600}
              placeholder={t('p21.msg.replyPlaceholder')}
              className="min-h-[48px] min-w-0 flex-1 resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px] font-medium text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="button"
              onClick={mic.toggle}
              data-testid={`reply-mic-${message.id}`}
              aria-label={t('p21.msg.mic')}
              title={t('p21.msg.mic')}
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border text-xl transition ${mic.listening ? 'border-rose-300 bg-rose-50 ring-2 ring-rose-300' : 'border-slate-300 bg-white hover:bg-slate-100'}`}
            >
              🎤
            </button>
          </div>
          {mic.hintKey ? (
            <p data-testid={`reply-mic-hint-${message.id}`} role="status" className={`mt-1 text-xs font-bold ${mic.listening ? 'text-indigo-600' : 'text-amber-700'}`}>
              {t(mic.hintKey)}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSend}
              disabled={sending || !replyText.trim()}
              data-testid={`reply-send-${message.id}`}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-indigo-600 px-4 py-2 text-[15px] font-extrabold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {sending ? t('p21.msg.sending') : t('p21.msg.send')}
            </button>
            {sentNote ? (
              <span data-testid={`reply-sent-${message.id}`} className="text-xs font-extrabold text-emerald-700">{t('p21.msg.sent')}</span>
            ) : null}
            {sendErr ? (
              <span data-testid={`reply-error-${message.id}`} className="text-xs font-extrabold text-rose-600">{t('p21.msg.sendFail')}</span>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  );
}

function ReplyBubble({ reply, isTeacher, translated, t, openReplyId, setOpenReplyId }) {
  const id = reply.id || reply._id;
  const open = openReplyId === id;
  const toggleKey = isTeacher ? 'p21.msg.showOriginalReply' : 'p21.msg.showOriginalReply';
  const hideKey = isTeacher ? 'p21.msg.hideOriginalReply' : 'p21.msg.hideOriginalReply';
  return (
    <div
      data-testid={`reply-bubble-${isTeacher ? 'teacher' : 'student'}-${id}`}
      className={`rounded-xl border px-3 py-2 ${isTeacher ? 'border-indigo-200 bg-indigo-50' : 'border-slate-200 bg-white'}`}
    >
      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-slate-500">
        <span className={isTeacher ? 'text-indigo-700' : 'text-slate-600'}>{isTeacher ? t('p21.msg.teacherReply') : t('p21.msg.myReply')}</span>
        <span className="ml-auto font-semibold text-slate-400 tabular-nums">{formatKstDateTime(reply.created_at)}</span>
      </div>
      <p data-testid={`reply-text-${id}`} className={`break-words text-[15px] font-bold leading-relaxed ${isTeacher ? 'text-indigo-900' : 'text-slate-800'}`}>
        {translated}
      </p>
      {isTeacher && reply.text_ko && reply.text_ko !== translated_to_plain(reply) ? (
        <div className="mt-1">
          <button
            type="button"
            onClick={() => setOpenReplyId(open ? '' : id)}
            className="text-[11px] font-bold text-indigo-600 underline"
          >
            {open ? t(hideKey) : t(toggleKey)}
          </button>
          {open ? (
            <p className="mt-1 rounded-lg bg-white/70 px-2 py-1 text-[13px] font-semibold text-slate-600">{reply.text_original || reply.text_ko}</p>
          ) : null}
        </div>
      ) : null}
      {reply.translation_ok === false ? (
        <p className="mt-1 text-[11px] font-bold text-amber-700">{t('p21.msg.translationFail')}</p>
      ) : null}
    </div>
  );
}

function translated_to_plain(reply) {
  const lang = normalizeLangCode(reply.student_lang) || 'en';
  if (reply.translated && typeof reply.translated === 'object') return reply.translated[lang] || '';
  if (typeof reply.translated === 'string') return reply.translated;
  return '';
}
