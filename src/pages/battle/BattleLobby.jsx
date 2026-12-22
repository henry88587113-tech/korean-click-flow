import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Check, Copy, Flag, Loader2, MonitorPlay, Play, QrCode, Radio, Swords, Trash2, Trophy, Users,
} from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { useAuth } from '@/lib/AuthContext';
import { useI18n } from '@/i18n/I18nContext';
import {
  BATTLE_CODE_LENGTH, BATTLE_MAX_PLAYERS, BATTLE_MIN_PLAYERS, BATTLE_POLL_MS, battleJoinUrl, battleStageUrl,
  closeBattle, createBattleRoom, endBattle, getBattleRoom, normalizeBattleCode, rankBattlePlayers, startBattle,
} from '@/lib/battleRoom.js';
import { BATTLE_DIFFICULTIES, BATTLE_QUESTION_COUNTS, battleDifficulty, buildBattleQuestions } from '@/lib/battleQuestions.js';
import { qrSvg } from '@/lib/qrEncode.js';
import FlagName from '@/components/battle/FlagName.jsx';

/**
 * BattleLobby — 실시간 대결방 입구 (#/battle)
 *
 * 2026-12-18 성헌님 요청([#37941]) — 영고(speak-young-go)에서 검증한 [방 만들기 → 코드·QR 공유 →
 * 16:9 중계화면 + 학생 핸드폰] 흐름을 말문클릭에도 그대로.
 *
 *  · 난이도(초급·중급·고급·TOPIK)와 문제 수를 고르면 말문클릭 한국어 문제은행에서 4지선다를 만들어 방을 연다.
 *  · 방이 열리면 학생 입장 링크·QR·16:9 중계화면 링크가 함께 나온다(줌에서는 중계화면만 공유).
 *  · 방장 화면에서 [대결 시작] [게임 끝내기] [방 닫기]를 누르고, 참가자·점수를 실시간으로 본다.
 *  · 이미 열린 방은 6자리 코드로 다시 들어와 관리할 수 있다.
 */
function useRoomPoll(code, seedRoom = null) {
  const [rawRoom, setRoom] = useState(() => (seedRoom && seedRoom.code === code ? seedRoom : null));
  const [loading, setLoading] = useState(() => !(seedRoom && seedRoom.code === code));
  // 지금 보고 있는 방 코드 — 코드가 바뀐 뒤 도착한 옛 응답이 새 화면을 덮지 않게 한다.
  const codeRef = useRef(code);
  codeRef.current = code;

  const refresh = useCallback(async () => {
    const target = code;
    if (!target) {
      setRoom(null);
      return null;
    }
    const fresh = await getBattleRoom(target).catch(() => null);
    if (codeRef.current !== target) return fresh;
    setRoom(fresh);
    setLoading(false);
    return fresh;
  }, [code]);

  useEffect(() => {
    codeRef.current = code;
    if (!code) {
      setRoom(null);
      return undefined;
    }
    // 새 방을 만들면(코드 변경) 옛 방의 코드·상태 배지가 한 프레임도 남지 않게 즉시 비운다.
    setRoom((previous) => (previous && previous.code === code ? previous : (seedRoom && seedRoom.code === code ? seedRoom : null)));
    setLoading(true);
    refresh();
    const timer = setInterval(refresh, BATTLE_POLL_MS);
    return () => clearInterval(timer);
    // seedRoom 은 새 방을 만든 순간에만 쓰는 초기값이다(코드가 같으면 effect 재실행 없음).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, refresh]);

  // 화면에는 '지금 code 와 같은 방'만 보여 준다 — 링크(새 코드)와 헤더(옛 코드)가 어긋나는 순간을 없앤다.
  const room = rawRoom && rawRoom.code === code ? rawRoom : null;
  return { room, loading, refresh };
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (e) {
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(el);
      return ok;
    } catch (err) {
      return false;
    }
  }
}

function CopyRow({ label, value, copyLabel, copiedLabel, testId }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="po-gold-soft px-3 py-2.5">
      <p className="text-[10.5px] font-black uppercase tracking-[0.18em] text-amber-200/70">{label}</p>
      <div className="mt-1 flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-slate-200" title={value} data-testid={testId}>{value}</span>
        <button
          type="button"
          onClick={async () => {
            const ok = await copyText(value);
            if (ok) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }
          }}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-200/35 bg-amber-300/15 px-2 py-1 text-[11px] font-black text-amber-100 hover:bg-amber-300/25"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
    </div>
  );
}

function RoomPanel({ code, seedRoom = null, onClosed, t }) {
  const navigate = useNavigate();
  const { room, loading, refresh } = useRoomPoll(code, seedRoom);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const ranked = useMemo(() => rankBattlePlayers(room?.players), [room]);
  const activeCount = ranked.length;
  const waiting = room?.status === 'waiting';
  const canStart = waiting && activeCount >= BATTLE_MIN_PLAYERS;
  const joinUrl = battleJoinUrl(code);
  const stageUrl = battleStageUrl(code);
  const statusKey = room?.status === 'playing'
    ? 'battle.lobby.status.playing'
    : room?.status === 'finished'
      ? 'battle.lobby.status.finished'
      : 'battle.lobby.status.waiting';
  const qr = useMemo(() => {
    try {
      return qrSvg(joinUrl);
    } catch (e) {
      return '';
    }
  }, [joinUrl]);

  async function act(kind) {
    if (busy) return;
    // 참가자 0명(최소 인원 미달)이면 시작하지 않는다 — 버튼 비활성 + 여기서도 한 번 더 막고 이유를 보여 준다.
    if (kind === 'start' && !canStart) {
      setMessage(waiting ? t('battle.lobby.needPlayer') : t('battle.lobby.cannotStart'));
      return;
    }
    setBusy(kind);
    setMessage('');
    try {
      if (kind === 'start') {
        const res = await startBattle(code);
        if (res?.error === 'no_players') {
          setMessage(t('battle.lobby.needPlayer'));
          await refresh();
          return;
        }
        if (res?.error === 'finished') {
          setMessage(t('battle.lobby.cannotStart'));
          return;
        }
        if (res?.error === 'not_found') {
          setMessage(t('battle.lobby.notFound'));
          await refresh();
          return;
        }
      }
      if (kind === 'end') {
        const res = await endBattle(code);
        if (res?.error === 'not_found') {
          setMessage(t('battle.lobby.notFound'));
          await refresh();
          return;
        }
      }
      if (kind === 'close') {
        // 확인 대화상자(window.confirm)는 자동화·일부 인앱 브라우저에서 그냥 닫혀 '먹통'이 됐다.
        // 클릭 즉시 방을 지우고, 성공하면 패널을 초기화하며 부모 화면에 토스트를 띄운다.
        const ok = await closeBattle(code);
        if (!ok) {
          setMessage(t('battle.lobby.closeFailed'));
          return;
        }
        onClosed?.({ code });
        return;
      }
      await refresh();
    } catch (e) {
      setMessage(t('battle.lobby.connection'));
    } finally {
      setBusy('');
    }
  }

  if (!room) {
    if (loading) {
      return (
        <div className="po-gold flex items-center justify-center gap-2 p-8 text-[13px] font-bold text-amber-100" data-testid="battle-room-loading">
          <Loader2 className="h-4 w-4 animate-spin" /> …
        </div>
      );
    }
    return (
      <div className="po-gold p-6 text-center">
        <p className="text-[13px] font-bold text-rose-200" data-testid="battle-room-gone">{t('battle.lobby.notFound')}</p>
      </div>
    );
  }

  return (
    <div className="po-gold p-5 sm:p-6" data-testid="battle-room-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 break-keep text-[10.5px] font-black uppercase tracking-[0.28em] po-gold-text">
            <Swords className="h-3.5 w-3.5" /> {t('battle.lobby.eyebrow')}
          </p>
          <h2 className="mt-1 text-[20px] font-black text-white">{t('battle.lobby.roomTitle')}</h2>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-black ${
            room.status === 'playing'
              ? 'border-rose-400/50 bg-rose-500/15 text-rose-200'
              : room.status === 'finished'
                ? 'border-amber-300/50 bg-amber-400/15 text-amber-200'
                : 'border-emerald-400/40 bg-emerald-500/12 text-emerald-200'
          }`}>
            {room.status === 'playing' ? <Radio className="h-3.5 w-3.5 animate-pulse" /> : null}
            {t(statusKey)}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div>
          <p className="text-[10.5px] font-black uppercase tracking-[0.18em] text-amber-200/70">{t('battle.lobby.code')}</p>
          <p className="font-mono text-[38px] font-black leading-none tracking-[0.16em] po-gold-text" data-testid="battle-room-code">{room.code || code}</p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-bold text-amber-50" data-no-i18n>{room.unit_title}</p>
          <p className="mt-0.5 break-keep break-words text-[11.5px] text-slate-400">
            {room.level ? t(`battle.diff.${room.level}.label`) : (room.level_label || battleDifficulty(room.level).label)} · {t('battle.lobby.count')} {room.question_count} · {t('battle.lobby.hostName')} {room.host_name}
          </p>
        </div>
        {qr ? (
          <div className="hidden shrink-0 flex-col items-center gap-1 sm:flex">
            <div
              className="overflow-hidden rounded-lg bg-white p-1 [&>svg]:block [&>svg]:h-[86px] [&>svg]:w-[86px]"
              dangerouslySetInnerHTML={{ __html: qr }}
              data-testid="battle-room-qr"
            />
            <p className="inline-flex items-center gap-1 text-[9.5px] text-slate-400">
              <QrCode className="h-2.5 w-2.5" /> {t('battle.lobby.qrHint')}
            </p>
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => act('start')}
          disabled={!!busy || !canStart}
          aria-disabled={!!busy || !canStart}
          title={waiting && !canStart ? t('battle.lobby.needPlayer') : undefined}
          data-testid="battle-start-button"
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-4 py-2.5 text-[13.5px] font-black text-[#231803] shadow-[0_10px_30px_-16px_rgba(246,222,148,0.95)] hover:from-amber-200 hover:to-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {busy === 'start' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {t('battle.lobby.start')}
        </button>
        <button
          type="button"
          onClick={() => act('end')}
          disabled={!!busy || room.status === 'finished'}
          data-testid="battle-end-button"
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/40 bg-black/40 px-4 py-2.5 text-[13.5px] font-black text-amber-100 hover:bg-amber-200/10 disabled:opacity-45"
        >
          {busy === 'end' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Flag className="h-4 w-4" />}
          {t('battle.lobby.end')}
        </button>
        <button
          type="button"
          onClick={() => act('close')}
          disabled={!!busy}
          data-testid="battle-close-button"
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-4 py-2.5 text-[13.5px] font-black text-rose-200 hover:bg-rose-500/20 disabled:opacity-45"
        >
          {busy === 'close' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          {t('battle.lobby.close')}
        </button>
        <button
          type="button"
          onClick={() => navigate(`/battle/s/${code}`)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200/40 bg-black/40 px-4 py-2.5 text-[13.5px] font-black text-amber-100 hover:bg-amber-200/10"
        >
          <MonitorPlay className="h-4 w-4" /> {t('battle.lobby.openStage')}
        </button>
      </div>

      {waiting && !canStart ? (
        <p className="mt-2 rounded-lg border border-amber-200/30 bg-amber-300/10 px-3 py-2 text-[12px] font-semibold text-amber-100" data-testid="battle-start-hint">
          {t('battle.lobby.needPlayer')}
        </p>
      ) : null}
      {message ? <p className="mt-2 text-[12px] font-semibold text-amber-200" data-testid="battle-room-message">{message}</p> : null}

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <CopyRow label={t('battle.lobby.joinLink')} value={joinUrl} copyLabel={t('battle.lobby.copy')} copiedLabel={t('battle.lobby.copied')} testId="battle-join-url" />
        <CopyRow label={t('battle.lobby.stageLink')} value={stageUrl} copyLabel={t('battle.lobby.copy')} copiedLabel={t('battle.lobby.copied')} testId="battle-stage-url" />
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between">
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-black uppercase tracking-[0.2em] text-amber-200/80">
            <Users className="h-3.5 w-3.5" /> {t('battle.lobby.players')} {ranked.length} / {BATTLE_MAX_PLAYERS}
          </p>
          {room.status === 'playing' ? (
            <p className="text-[11px] font-bold text-amber-100/60">
              {t('battle.stage.done')} {ranked.filter((p) => p.finished_ms).length} / {ranked.length}
            </p>
          ) : null}
        </div>
        {ranked.length === 0 ? (
          <p className="mt-2 rounded-xl border border-dashed border-amber-200/25 bg-black/25 px-3 py-3 text-[12px] text-slate-400" data-testid="battle-room-empty">
            {t('battle.lobby.noPlayers')}
          </p>
        ) : (
          <ul className="mt-2 grid gap-1.5 sm:grid-cols-2" data-testid="battle-room-players">
            {ranked.map((p) => (
              <li key={p.pid} className="flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 px-2.5 py-1.5">
                <span className="w-6 shrink-0 text-center text-[11.5px] font-black text-amber-200/90">
                  {p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : p.rank}
                </span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-white" data-no-i18n><FlagName flag={p.flag} name={p.name} /></span>
                <span className="shrink-0 text-[11.5px] font-semibold text-slate-400">{p.index}/{room.question_count}</span>
                <span className="shrink-0 text-[12px] font-black tabular-nums text-amber-200">{p.score}</span>
                {p.finished_ms ? <Trophy className="h-3 w-3 shrink-0 text-emerald-300" /> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function BattleLobby() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [difficulty, setDifficulty] = useState('beginner');
  const [count, setCount] = useState(10);
  const [hostName, setHostName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [seedRoom, setSeedRoom] = useState(null);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef(null);
  const [openCode, setOpenCode] = useState('');
  const [opening, setOpening] = useState('');
  const [openError, setOpenError] = useState('');

  // 방을 닫은 뒤 피드백 토스트 — 잠시 뒤 자동으로 사라진다.
  const showToast = useCallback((text) => {
    setToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 4000);
  }, []);
  useEffect(() => () => { if (toastTimerRef.current) clearTimeout(toastTimerRef.current); }, []);

  useEffect(() => {
    if (!hostName) {
      const guess = String(user?.full_name || user?.name || '').split('@')[0].slice(0, 16);
      setHostName(guess);
    }
  }, [user, hostName]);

  const clean = normalizeBattleCode(openCode);
  const canOpen = clean.length === BATTLE_CODE_LENGTH;

  async function onCreate() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const questions = await buildBattleQuestions({ difficultyId: difficulty, count });
      if (questions.length < 3) {
        setError(t('battle.lobby.needQuestions'));
        return;
      }
      const created = await createBattleRoom({
        level: difficulty,
        // 저장되는 방 제목·방장 이름도 지금 언어로 넣는다 — 영어 화면에 한국어 제목이 남지 않게.
        levelLabel: t(`battle.diff.${difficulty}.label`),
        unitTitle: t('battle.lobby.unitTitle', {
          label: t(`battle.diff.${difficulty}.label`),
          desc: t(`battle.diff.${difficulty}.desc`),
          count: questions.length,
        }),
        questions,
        hostName: hostName.trim() || t('battle.lobby.defaultHost'),
      });
      // 새 방 데이터를 그대로 넘겨 헤더·방 코드·상태 배지를 옛 방 화면 없이 한 번에 갈아 끼운다.
      setSeedRoom(created);
      setCode(created.code);
    } catch (e) {
      setError(String(e?.message || '').includes('문제') ? e.message : t('battle.lobby.connection'));
    } finally {
      setBusy(false);
    }
  }

  async function onOpen(kind) {
    if (!canOpen || opening) return;
    setOpening(kind);
    setOpenError('');
    const room = await getBattleRoom(clean).catch(() => null);
    setOpening('');
    if (!room) {
      setOpenError(t('battle.lobby.notFound'));
      return;
    }
    if (kind === 'stage') navigate(`/battle/s/${clean}`);
    else if (kind === 'join') navigate(`/battle/j/${clean}`);
    else {
      setSeedRoom(null);
      setCode(clean);
    }
  }

  return (
    <div className="min-h-screen bg-[#03060d]">
      <SiteHeader />
      <div className="po-navy relative min-h-[70vh] overflow-hidden text-slate-100">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_50%_-10%,rgba(246,222,148,0.16),transparent_66%)]" />
        <div className="pointer-events-none absolute inset-0 po-grid opacity-40" />

        <div className="relative mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
          <Link to="/games" className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-amber-200/70 hover:text-amber-100">
            <ArrowLeft className="h-3.5 w-3.5" /> {t('nav.games')}
          </Link>

          <header className="mt-3">
            <p className="inline-flex items-center gap-1.5 break-keep text-[11px] font-black uppercase tracking-[0.32em] po-gold-text">
              <Swords className="h-3.5 w-3.5" /> {t('battle.lobby.eyebrow')}
            </p>
            <h1 className="mt-1.5 break-keep text-[26px] font-black leading-tight text-white sm:text-[32px]">{t('battle.lobby.title')}</h1>
            <p className="mt-2 max-w-3xl break-keep break-words text-[13px] leading-relaxed text-slate-400">{t('battle.lobby.sub')}</p>
          </header>

          {/* 방 만들기 */}
          <section className="po-gold mt-5 p-5 sm:p-6" data-testid="battle-create-card">
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <div>
                <p className="text-[10.5px] font-black uppercase tracking-[0.2em] text-amber-200/70">{t('battle.lobby.difficulty')}</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BATTLE_DIFFICULTIES.map((d) => {
                    const active = d.id === difficulty;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDifficulty(d.id)}
                        aria-pressed={active}
                        data-testid={`battle-difficulty-${d.id}`}
                        className={`rounded-xl border px-2 py-2.5 text-left transition ${
                          active
                            ? 'border-amber-300/70 bg-[linear-gradient(120deg,rgba(246,222,148,0.22),rgba(10,16,32,0.9))] shadow-[0_0_28px_-14px_rgba(246,222,148,0.95)]'
                            : 'border-white/12 bg-black/35 hover:border-amber-200/40'
                        }`}
                      >
                        <span className="block break-keep break-words text-[13.5px] font-black text-white">{d.emoji} {t(`battle.diff.${d.id}.label`)}</span>
                        <span className="mt-0.5 block break-keep break-words text-[10.5px] leading-snug text-slate-400">{t(`battle.diff.${d.id}.desc`)}</span>
                      </button>
                    );
                  })}
                </div>

                <p className="mt-3 text-[10.5px] font-black uppercase tracking-[0.2em] text-amber-200/70">{t('battle.lobby.count')}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {BATTLE_QUESTION_COUNTS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setCount(n)}
                      aria-pressed={n === count}
                      data-testid={`battle-count-${n}`}
                      className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-black tabular-nums transition ${
                        n === count
                          ? 'border-amber-300/70 bg-amber-300/20 text-amber-100'
                          : 'border-white/12 bg-black/35 text-slate-300 hover:border-amber-200/40'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-3 sm:w-56">
                <div>
                  <label htmlFor="battle-host-name" className="text-[10.5px] font-black uppercase tracking-[0.2em] text-amber-200/70">
                    {t('battle.lobby.hostName')}
                  </label>
                  <input
                    id="battle-host-name"
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value.slice(0, 16))}
                    placeholder={t('battle.lobby.hostNamePh')}
                    className="mt-2 w-full rounded-xl border border-amber-200/30 bg-black/40 px-3 py-2.5 text-[13px] font-bold text-white outline-none placeholder:text-slate-500 focus:border-amber-300/60"
                    data-testid="battle-host-name"
                  />
                </div>
                <button
                  type="button"
                  onClick={onCreate}
                  disabled={busy}
                  data-testid="battle-create-button"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-4 py-3 text-[14px] font-black text-[#231803] shadow-[0_14px_36px_-18px_rgba(246,222,148,0.95)] hover:from-amber-200 hover:to-amber-400 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
                  {busy ? t('battle.lobby.creating') : t('battle.lobby.create')}
                </button>
              </div>
            </div>

            <p className="mt-3 break-keep break-words text-[11px] leading-snug text-slate-500">{t('battle.lobby.bankNote')}</p>
            {error ? (
              <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[12px] font-semibold text-rose-200" data-testid="battle-create-error">
                {error}
              </p>
            ) : null}
          </section>

          {/* 열린 방 관리 — key=code 로 새 방을 만들면 패널을 새로 시작한다 */}
          {code ? (
            <div className="mt-5">
              <RoomPanel
                key={code}
                code={code}
                seedRoom={seedRoom}
                t={t}
                onClosed={() => {
                  setCode('');
                  setSeedRoom(null);
                  showToast(t('battle.lobby.roomClosed'));
                }}
              />
            </div>
          ) : null}

          {/* 코드로 들어가기 */}
          <section className="po-gold mt-5 p-5 sm:p-6" data-testid="battle-open-card">
            <h2 className="text-[15px] font-black text-white">{t('battle.lobby.openTitle')}</h2>
            <p className="mt-1 break-keep break-words text-[12px] leading-relaxed text-slate-400">{t('battle.lobby.openDesc')}</p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                value={openCode}
                onChange={(e) => {
                  setOpenCode(normalizeBattleCode(e.target.value));
                  setOpenError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onOpen('manage');
                }}
                placeholder={t('battle.lobby.codePh')}
                maxLength={BATTLE_CODE_LENGTH}
                aria-label={t('battle.lobby.code')}
                data-testid="battle-open-code"
                className="h-12 flex-1 rounded-xl border border-amber-200/30 bg-black/40 px-3 font-mono text-lg font-black uppercase tracking-[0.3em] text-amber-100 outline-none placeholder:tracking-normal placeholder:text-slate-500 focus:border-amber-300/60"
              />
              <button
                type="button"
                onClick={() => onOpen('stage')}
                disabled={!canOpen || !!opening}
                data-testid="battle-open-stage"
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-4 text-[13.5px] font-black text-[#231803] hover:from-amber-200 hover:to-amber-400 disabled:opacity-45"
              >
                {opening === 'stage' ? <Loader2 className="h-4 w-4 animate-spin" /> : <MonitorPlay className="h-4 w-4" />}
                {t('battle.lobby.openStage')}
              </button>
              <button
                type="button"
                onClick={() => onOpen('join')}
                disabled={!canOpen || !!opening}
                data-testid="battle-open-join"
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-amber-200/40 bg-black/40 px-4 text-[13.5px] font-black text-amber-100 hover:bg-amber-200/10 disabled:opacity-45"
              >
                {opening === 'join' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
                {t('battle.lobby.openJoin')}
              </button>
              <button
                type="button"
                onClick={() => onOpen('manage')}
                disabled={!canOpen || !!opening}
                data-testid="battle-open-manage"
                className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-amber-200/40 bg-black/40 px-4 text-[13.5px] font-black text-amber-100 hover:bg-amber-200/10 disabled:opacity-45"
              >
                {opening === 'manage' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                {t('battle.lobby.manage')}
              </button>
            </div>
            {openError ? (
              <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[12px] font-semibold text-rose-200" data-testid="battle-open-error">
                {openError}
              </p>
            ) : null}
          </section>
        </div>
      </div>
      {toast ? (
        <div
          role="status"
          aria-live="polite"
          data-testid="battle-toast"
          className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center px-4"
        >
          <span className="rounded-full border border-emerald-300/50 bg-emerald-500/90 px-4 py-2.5 text-[13px] font-black text-white shadow-[0_16px_40px_-12px_rgba(16,185,129,0.8)]">
            {toast}
          </span>
        </div>
      ) : null}
      <SiteFooter />
    </div>
  );
}
