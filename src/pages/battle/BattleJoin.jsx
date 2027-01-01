import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Loader2, Send, Swords, Trophy, Users, XCircle } from 'lucide-react';
import { useI18n } from '@/i18n/I18nContext';
import { useAuth } from '@/lib/AuthContext';
import {
  BATTLE_POLL_MS, finishBattlePlayer, getBattlePid, getBattleRoom, joinBattleRoom, normalizeBattleCode,
  rankBattlePlayers, submitBattleAnswer,
} from '@/lib/battleRoom.js';
import { BATTLE_FLAGS, flagForLang } from '@/lib/battleFlags.js';
import FlagName from '@/components/battle/FlagName.jsx';

/**
 * BattleJoin — 학생 입장·실시간 풀이 화면 (#/battle/j/:code)
 *
 * 2026-12-18 성헌님 요청([#37941]) — 영고 이식판에서 검증한 말문클릭 수업 대결방의 학생 화면.
 *
 *  · 로그인 없이 이름만 넣고 들어온다(카훗 방식).
 *  · 방 문서 1건을 1.2초마다 읽어 ① 대기실 인원 ② 시작 신호 ③ 내 진행도를 따라간다.
 *  · 답을 고르면 그 자리에서 q_index · last_choice · last_correct 를 한 번의 쓰기로 남긴다 →
 *    중계화면 미니 핸드폰이 그 학생이 고른 보기와 정답 여부를 그대로 비춘다.
 */
const OPTION_LABELS = ['①', '②', '③', '④'];

export default function BattleJoin() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { code: rawCode } = useParams();
  const code = normalizeBattleCode(rawCode);
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState('');
  // 국적 국기 (#38135) — 사이트 언어에 맞는 국기를 기본으로 골라 둔다(ko→🇰🇷, en→🇺🇸, ja→🇯🇵 …)
  const [flag, setFlag] = useState(() => flagForLang(lang));
  const flagTouchedRef = useRef(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [doneLocal, setDoneLocal] = useState(false);
  const pidRef = useRef(getBattlePid());
  const answeredRef = useRef(-1);
  const nameTouchedRef = useRef(false);
  // 방 코드·제목·문제 수를 한 번이라도 확인하면 기억해 둔다 — 완료 화면에서 방 정보가 잠깐 비어 와도
  // '방 코드 · 문제 수 0' 처럼 비지 않게. (뮤즈 검수 FAIL: 완료 화면 빈 코드·0 표기)
  const roomMetaRef = useRef({ code: '', unitTitle: '', level: '', levelLabel: '', total: 0 });

  const me = useMemo(() => (room?.players || []).find((p) => p.pid === pidRef.current) || null, [room]);

  useEffect(() => {
    if (nameTouchedRef.current) return;
    const guess = String(user?.full_name || user?.name || '').split('@')[0].trim().slice(0, 16);
    if (guess) setName(guess);
  }, [user]);

  // 사이트 언어가 바뀌면(학생이 국기를 직접 고르지 않았을 때만) 기본 국기도 함께 맞춘다.
  useEffect(() => {
    if (flagTouchedRef.current) return;
    setFlag(flagForLang(lang));
  }, [lang]);

  const refresh = useCallback(async () => {
    const fresh = await getBattleRoom(code).catch(() => null);
    if (!fresh) {
      setNotFound(true);
      setRoom(null);
    } else {
      setNotFound(false);
      setRoom(fresh);
    }
    setLoading(false);
    return fresh;
  }, [code]);

  useEffect(() => {
    if (!code) {
      setNotFound(true);
      setLoading(false);
      return undefined;
    }
    refresh();
    const timer = setInterval(refresh, BATTLE_POLL_MS);
    return () => clearInterval(timer);
  }, [code, refresh]);

  async function onJoin(e) {
    e?.preventDefault?.();
    const clean = name.trim();
    if (!clean) {
      setError(t('battle.join.needName'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await joinBattleRoom(code, { name: clean, flag });
      if (res?.error === 'not_found') setError(t('battle.join.notFoundDesc'));
      else if (res?.error === 'already_started') setError(t('battle.join.alreadyStarted'));
      else if (res?.error === 'full') setError(t('battle.join.full'));
      else if (res?.error) setError(t('battle.join.sendFailed'));
      else {
        setJoined(true);
        if (res?.room) setRoom(res.room);
      }
    } catch (err) {
      setError(t('battle.join.sendFailed'));
    } finally {
      setBusy(false);
    }
  }

  // 방 문서에 코드·문항 수가 빠지거나 늦게 와도 URL 의 방 코드와 기억해 둔 값으로 정확히 보여 준다.
  const roomQuestionCount = Math.max(
    Array.isArray(room?.questions) ? room.questions.length : 0,
    Number(room?.question_count) || 0
  );
  if (room) {
    const m = roomMetaRef.current;
    if (room.code) m.code = String(room.code).toUpperCase();
    if (room.unit_title) m.unitTitle = String(room.unit_title);
    if (room.level) m.level = String(room.level);
    if (room.level_label) m.levelLabel = String(room.level_label);
    if (roomQuestionCount > 0) m.total = roomQuestionCount;
  }
  const roomMeta = roomMetaRef.current;
  const roomCode = String(room?.code || roomMeta.code || code || '').toUpperCase();
  const unitTitle = room?.unit_title || roomMeta.unitTitle || '';
  const levelText = room?.level
    ? t(`battle.diff.${room.level}.label`)
    : (room?.level_label || roomMeta.levelLabel || (roomMeta.level ? t(`battle.diff.${roomMeta.level}.label`) : ''));
  const totalBeforeFinish = roomQuestionCount || roomMeta.total || 0;
  // 완주한 학생은 me.index 가 실제 문항 수(다음 문제 번호)까지 올라가므로 마지막 보루로 쓴다.
  const total = totalBeforeFinish || ((me?.finished_ms || doneLocal) ? Number(me?.index) || 0 : 0);
  const currentIndex = me ? Math.min(Math.max(0, Number(me.index) || 0), Math.max(0, total - 1)) : 0;
  const question = room?.questions?.[currentIndex] || null;
  const finished = !!me?.finished_ms || doneLocal || (!!me && total > 0 && Number(me.index) >= total);
  const isPlaying = room?.status === 'playing';
  const isFinished = room?.status === 'finished';

  // 문제가 바뀌면 내 선택을 비운다
  useEffect(() => {
    if (answeredRef.current !== currentIndex) {
      setPicked(null);
      setFeedback(null);
    }
  }, [currentIndex]);

  async function pickOption(optionText) {
    if (busy || !question || !me || picked) return;
    const correct = optionText === question.answer;
    const nextScore = (Number(me.score) || 0) + (correct ? (Number(room.score_per_answer) || 100) : 0);
    const nextCorrect = (Number(me.correct) || 0) + (correct ? 1 : 0);
    const nextIndex = Math.min(Number(me.index) + 1, total);
    setPicked(optionText);
    setFeedback(correct ? 'correct' : 'wrong');
    answeredRef.current = currentIndex;
    setBusy(true);
    try {
      await submitBattleAnswer(code, me.pid, {
        qIndex: currentIndex,
        correct: nextCorrect,
        score: nextScore,
        choice: optionText,
        lastCorrect: correct,
      });
      if (nextIndex >= total) {
        await finishBattlePlayer(code, me.pid);
        setDoneLocal(true);
      }
      const fresh = await getBattleRoom(code);
      if (fresh) setRoom(fresh);
    } catch (e) {
      setError(t('battle.join.sendFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="po-navy flex min-h-screen items-center justify-center text-amber-100">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="po-navy flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center text-white" data-testid="battle-join-not-found">
        <Swords className="h-8 w-8 text-amber-300/60" />
        <h1 className="text-xl font-black">{t('battle.join.notFoundTitle')}</h1>
        <p className="max-w-sm text-sm text-slate-400">{t('battle.join.notFoundDesc')}</p>
      </div>
    );
  }

  const ranked = rankBattlePlayers(room?.players);
  const myRank = ranked.find((p) => p.pid === me?.pid)?.rank || 0;

  return (
    <div className="po-navy min-h-screen px-4 py-6 text-white">
      <div className="mx-auto max-w-md">
        <header className="mb-4 text-center">
          <p className="inline-flex items-center gap-1.5 break-keep text-[10.5px] font-black uppercase tracking-[0.28em] po-gold-text">
            <Swords className="h-3 w-3" /> {t('battle.lobby.eyebrow')}
          </p>
          <h1 className="mt-1 text-lg font-black" data-no-i18n>{unitTitle}</h1>
          <p className="mt-0.5 break-keep text-[11px] text-slate-400" data-testid="battle-join-meta">
            {t('battle.lobby.code')} {roomCode} · {t('battle.lobby.count')} {total}{levelText ? ` · ${levelText}` : ''}
          </p>
        </header>

        {/* 아직 입장 전 */}
        {!joined && !me && (
          <form onSubmit={onJoin} className="po-gold p-5" data-testid="battle-join-form">
            {room.status !== 'waiting' ? (
              <p className="text-center text-sm text-slate-300">{t('battle.join.alreadyStarted')}</p>
            ) : (
              <>
                <label className="text-xs font-bold text-amber-100/80" htmlFor="battle-name">{t('battle.join.name')}</label>
                <input
                  id="battle-name"
                  value={name}
                  onChange={(e) => {
                    nameTouchedRef.current = true;
                    setName(e.target.value.slice(0, 16));
                  }}
                  placeholder={t('battle.join.namePh')}
                  className="mt-1.5 w-full rounded-xl border border-amber-200/30 bg-black/40 px-3 py-3 text-base font-bold text-white outline-none placeholder:text-slate-500 focus:border-amber-300/60"
                  data-testid="battle-name-input"
                />
                <div className="mt-3">
                  <p className="text-xs font-bold text-amber-100/80">{t('battle.join.flagLabel')}</p>
                  <div className="mt-1.5 grid grid-cols-4 gap-1.5" role="group" aria-label={t('battle.join.flagLabel')}>
                    {BATTLE_FLAGS.map((f) => {
                      const active = flag === f.emoji;
                      return (
                        <button
                          key={f.code}
                          type="button"
                          onClick={() => {
                            flagTouchedRef.current = true;
                            setFlag(f.emoji);
                          }}
                          aria-pressed={active}
                          data-testid={`battle-flag-${f.code}`}
                          className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-1 text-[11px] font-bold transition-colors ${
                            active
                              ? 'border-amber-300 bg-amber-300/20 text-amber-50 shadow-[0_0_18px_-8px_rgba(246,222,148,0.95)]'
                              : 'border-white/10 bg-black/35 text-slate-300 hover:border-amber-200/40'
                          }`}
                        >
                          <span className="kcf-flag shrink-0 text-lg leading-none" aria-hidden="true">{f.emoji}</span>
                          <span className="whitespace-nowrap text-[10.5px] leading-none" data-no-i18n>{f.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">{t('battle.join.privacy')}</p>
                {error && <p className="mt-2 text-[12px] font-semibold text-rose-300" data-testid="battle-join-error">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-4 py-3 text-base font-black text-[#231803] disabled:opacity-60"
                  data-testid="battle-join-button"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {t('battle.join.enter')}
                </button>
                <p className="mt-2 text-center text-[11px] text-slate-500">
                  <Users className="mr-1 inline h-3 w-3" /> {t('battle.join.joinedN', { n: ranked.length })}
                </p>
              </>
            )}
          </form>
        )}

        {/* 대기실 */}
        {me && room.status === 'waiting' && (
          <div className="po-gold p-5 text-center" data-testid="battle-waiting">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-amber-300" />
            <p className="mt-2 text-base font-black">{t('battle.join.waitingTitle')}</p>
            <p className="mt-1 text-[12px] text-slate-400">{t('battle.join.waitingSub', { name: me.name, n: ranked.length })}</p>
            <ul className="mt-3 space-y-1 text-left text-[12px] text-slate-300">
              {ranked.map((p) => (
                <li key={p.pid} className="flex items-center gap-2 rounded-lg bg-black/35 px-2.5 py-1.5">
                  <span className="w-4 text-amber-200/70">{p.rank}</span>
                  <span className="flex-1 truncate" data-no-i18n><FlagName flag={p.flag} name={p.name} /></span>
                  {p.pid === me.pid && <span className="text-[10px] font-black text-amber-200">{t('battle.join.me')}</span>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-slate-500">{t('battle.join.waitingHint')}</p>
          </div>
        )}

        {/* 문제 풀이 */}
        {me && isPlaying && !finished && question && (
          <div className="space-y-3" data-testid="battle-question">
            <div className="flex items-center justify-between text-[11.5px] font-bold text-slate-400">
              <span>{t('battle.join.qProgress', { now: currentIndex + 1, total })}</span>
              <span className="text-amber-200">{t('battle.join.scoreRank', { score: me.score, rank: myRank })}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500 transition-all"
                style={{ width: `${Math.round((currentIndex / Math.max(1, total)) * 100)}%` }}
              />
            </div>
            <div className="po-gold p-5">
              {question.passage ? (
                <p className="mb-3 whitespace-pre-line rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-[13px] leading-relaxed text-slate-300" data-no-i18n>
                  {question.passage}
                </p>
              ) : null}
              <p className="text-lg font-black leading-snug" data-no-i18n>{question.q}</p>
              <div className="mt-4 space-y-2">
                {question.options.map((opt, i) => {
                  const isPicked = picked === opt;
                  const isAnswer = picked && opt === question.answer;
                  const wrongPick = isPicked && opt !== question.answer;
                  return (
                    <button
                      key={`${question.id}-${i}`}
                      type="button"
                      onClick={() => pickOption(opt)}
                      disabled={!!picked}
                      className={`flex w-full items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left text-base font-bold transition-colors ${
                        isAnswer
                          ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                          : wrongPick
                            ? 'border-rose-400 bg-rose-500/15 text-rose-200'
                            : 'border-white/12 bg-black/40 text-slate-100 hover:border-amber-200/40'
                      }`}
                      data-testid={`battle-option-${i}`}
                    >
                      <span className="text-slate-400">{OPTION_LABELS[i] || i + 1}</span>
                      <span className="flex-1" data-no-i18n>{opt}</span>
                      {isAnswer ? <CheckCircle2 className="h-4 w-4" /> : wrongPick ? <XCircle className="h-4 w-4" /> : null}
                    </button>
                  );
                })}
              </div>
              {feedback === 'correct' && (
                <p className="mt-3 text-sm font-black text-emerald-300" data-testid="battle-feedback-correct">
                  {t('battle.join.correct', { p: room.score_per_answer || 100 })}
                </p>
              )}
              {feedback === 'wrong' && (
                <p className="mt-3 text-sm font-black text-rose-300" data-testid="battle-feedback-wrong">
                  {t('battle.join.wrong', { answer: question.answer })}
                </p>
              )}
            </div>
            <p className="text-center text-[11px] text-slate-500">{t('battle.join.nextHint')}</p>
          </div>
        )}

        {/* 완주 */}
        {me && finished && (
          <div className="po-gold p-6 text-center" data-testid="battle-finished">
            <Trophy className="mx-auto h-8 w-8 text-amber-300" />
            <p className="mt-2 text-lg font-black">{t('battle.join.finishedTitle', { score: me.score })}</p>
            <p className="mt-1 text-[12px] text-slate-400">{t('battle.join.finishedSub', { correct: me.correct, rank: myRank || '-' })}</p>
            {isFinished ? (
              <>
                <p className="mt-3 text-sm font-black text-amber-300">{t('battle.join.final')}</p>
                <ul className="mt-2 space-y-1 text-left text-[12px]">
                  {ranked.slice(0, 5).map((p) => (
                    <li key={p.pid} className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 ${p.pid === me.pid ? 'bg-white/10' : 'bg-black/35'}`}>
                      <span className="w-5 text-center font-black text-amber-200">
                        {p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : p.rank}
                      </span>
                      <span className="flex-1 truncate" data-no-i18n>{p.name}</span>
                      <span className="font-black">{p.score}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-[12px] text-slate-400">{t('battle.join.pleaseWait')}</p>
            )}
          </div>
        )}

        {/* 방장이 끝낸 뒤 */}
        {me && isFinished && !finished && (
          <div className="po-gold p-5 text-center">
            <p className="text-sm font-black">{t('battle.join.endedTitle')}</p>
            <p className="mt-1 text-[12px] text-slate-400">{t('battle.join.endedSub')}</p>
          </div>
        )}

        <p className="mt-6 text-center text-[10px] text-slate-600">{t('battle.join.footer')}</p>
      </div>
    </div>
  );
}
