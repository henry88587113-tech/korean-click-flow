import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  CheckCircle2, Crown, Eye, Loader2, MonitorPlay, QrCode, Radio, Swords, Timer, Trophy, Users, Volume2, VolumeX, XCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useI18n } from '@/i18n/I18nContext';
import {
  BATTLE_MAX_PLAYERS, BATTLE_POLL_MS, battleCurrentIndex, getBattleRoom, normalizeBattleCode, rankBattlePlayers,
} from '@/lib/battleRoom.js';
import { qrSvg } from '@/lib/qrEncode.js';
import { withFlag } from '@/lib/battleFlags.js';
import { trackLiveActivity } from '@/lib/liveActivityTracker';
import FlagName, { FlagText } from '@/components/battle/FlagName.jsx';

/**
 * BattleStage — 줌 화면 공유용 16:9 실시간 중계화면 (#/battle/s/:code)
 *
 * 2026-12-18 성헌님 요청([#37941]) — 영고 이식판에서 검증한 중계화면을 말문클릭에 그대로.
 *  구도: 왼쪽 위 = 고른 선수의 큰 문제 + 보기 4칸 + 정답/해설,
 *        왼쪽 아래 = 상위 4명 미니 핸드폰 4대(터치한 보기·정답 여부 실시간),
 *        오른쪽 = 클릭해서 고르는 실시간 순위표, 종료 시 CHAMPION 시상대 + 폭죽/팡파레.
 *
 *  · 방 문서 1건을 1.2초마다 읽어 순위표·진행도·지금 푸는 문제를 그린다(읽기 1건/1.2초).
 *  · 학생이 문제를 풀면 그 자리에서 순위가 움직이고, 미니 폰이 그 학생의 보기를 그대로 비춘다.
 *  · 방장이 [게임 끝내기]를 누르면(또는 전원 완주) 우승 화면이 뜬다.
 */
const OPTION_LABELS = ['①', '②', '③', '④'];

/** 팡파레 — 오디오 파일 없이 WebAudio 로 만든다(비용 0원) */
function playFanfare() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.25, now + i * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.45);
    });
    setTimeout(() => ctx.close?.(), 1800);
  } catch (e) {
    /* 소리가 막혀도 화면은 그대로 */
  }
}

function burstConfetti() {
  try {
    const colors = ['#F6DE94', '#FBBF24', '#E7C873', '#FFFFFF', '#93C5FD'];
    confetti({ particleCount: 130, spread: 84, origin: { y: 0.62 }, colors });
    setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 60, origin: { x: 0 }, colors }), 250);
    setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 60, origin: { x: 1 }, colors }), 400);
  } catch (e) {
    /* 색종이 실패는 무시 */
  }
}

const MEDALS = ['🥇', '🥈', '🥉'];

/** 긴 보기 문장이 저장하며 잘렸어도 같은 보기로 알아본다 */
function sameOption(opt, choice) {
  const a = String(opt ?? '');
  const b = String(choice ?? '');
  if (!b) return false;
  return a === b || (b.length >= 160 && a.slice(0, 160) === b);
}

function formatClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/** 상단 라이브 티커 문장 — 난이도·문제·선두 3명을 한 줄로 흘린다 */
function buildTickerText({ room, ranked, total, currentIndex, finished, t }) {
  if (!room) return t('battle.stage.tickerIdle');
  const parts = [];
  parts.push(String(room.unit_title || '').trim());
  parts.push(`${t('battle.lobby.code')} ${room.code}`);
  if (finished) {
    parts.push(t('battle.stage.finalTicker'));
  } else if (room.status === 'playing') {
    parts.push(t('battle.stage.playingTicker', { now: Math.min(currentIndex + 1, total || 0), total: total || 0 }));
  } else {
    parts.push(t('battle.stage.waitingStudentsTicker'));
  }
  parts.push(`${t('battle.lobby.players')} ${ranked.length}`);
  ranked.slice(0, 3).forEach((p, i) => {
    parts.push(`${i + 1} ${withFlag(p.flag, p.name)} ${p.score}`);
  });
  return parts.join('     •     ');
}

/**
 * 선수 1명이 화면에 보여 줄 문제.
 *  · 방금 그 학생이 제출한 문제(q_index + last_choice)가 있으면 → 그 문제 + 터치한 보기 + 정답 여부.
 *  · 아직 아무것도 안 풀었거나 예전 방(필드 없음) → 지금 풀 문제(index) + '풀이 중'.
 */
function playerView(player, room, total) {
  const list = room?.questions || [];
  const totalQ = Number(total) || list.length || 0;
  if (!player) {
    return {
      question: null, qIndex: 0, answered: false, choice: '', lastCorrect: null, finished: false, index: 0, totalQ,
    };
  }
  const index = Math.min(Math.max(0, Number(player.index) || 0), Math.max(0, totalQ - 1));
  const answeredQ = Number(player.q_index);
  const choice = typeof player.last_choice === 'string' ? player.last_choice : '';
  const answered = !!choice
    && Number.isFinite(answeredQ) && answeredQ >= 0 && answeredQ < totalQ;
  const qIndex = answered ? answeredQ : index;
  return {
    question: list[qIndex] || null,
    qIndex,
    answered,
    choice: answered ? choice : '',
    lastCorrect: answered ? player.last_correct === true : null,
    finished: !!player.finished_ms,
    index,
    totalQ,
  };
}

/** 미니 핸드폰 1대 — 학생이 지금 터치한 보기와 결과를 그대로 비춘다 */
function MiniPhone({ player, room, total, playing, active, t }) {
  const view = playerView(player, room, total);
  const q = view.question;
  const options = q?.options || [];
  const scorePer = Number(room?.score_per_answer) || 100;
  const qNo = (view.answered ? view.qIndex : view.index) + 1;
  const statusTone = view.finished
    ? 'border-amber-300/50 bg-amber-400/15 text-amber-100'
    : view.answered
      ? (view.lastCorrect
        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
        : 'border-rose-400/60 bg-rose-500/15 text-rose-200')
      : 'border-sky-400/40 bg-sky-500/10 text-sky-200';

  return (
    <div
      className={`po-phone relative flex min-h-0 flex-col overflow-hidden px-[0.4vw] pb-[0.32vw] pt-[0.18vw] ${active ? 'po-phone--active' : ''}`}
      data-testid={`battle-stage-mini-phone-${player.rank}`}
      data-active={active ? 'true' : 'false'}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[38%] bg-[radial-gradient(ellipse_at_50%_-30%,rgba(246,222,148,0.16),transparent_70%)]" />
      <div className="relative mx-auto mb-[0.14vw] h-[clamp(3px,0.3vw,6px)] w-[34%] shrink-0 rounded-full bg-white/15" />

      <div className="relative flex shrink-0 items-center justify-between gap-[0.25vw]">
        <span className="inline-flex min-w-0 items-center gap-[0.22vw]">
          <span className="shrink-0 rounded-[4px] border border-amber-200/55 bg-amber-200/15 px-[0.24vw] py-[0.03vw] text-[clamp(7px,0.66vw,12px)] font-black leading-tight text-amber-100">
            P{player.rank}
          </span>
          <span className="truncate text-[clamp(9px,0.86vw,15px)] font-black leading-tight text-white" data-no-i18n>
            <FlagName flag={player.flag} name={player.name} />
          </span>
        </span>
        <span className="shrink-0 text-[clamp(9px,0.86vw,15px)] font-black tabular-nums leading-tight text-amber-200">
          {player.score}
          <span className="text-[clamp(6px,0.58vw,10px)] font-bold text-amber-200/70">P</span>
        </span>
      </div>

      <div className="relative mt-[0.16vw] flex shrink-0 items-center justify-between text-[clamp(7px,0.64vw,11px)] font-black tracking-[0.08em]">
        <span className="inline-flex items-center gap-[0.18vw] text-rose-300">
          <span className={`h-[clamp(3px,0.24vw,5px)] w-[clamp(3px,0.24vw,5px)] rounded-full ${playing && !view.finished ? 'animate-pulse bg-rose-400' : 'bg-rose-400/50'}`} />
          LIVE
        </span>
        <span className="tabular-nums text-amber-100/75">Q{qNo}/{Math.max(1, view.totalQ)}</span>
      </div>

      <p className="relative mt-[0.2vw] line-clamp-2 shrink-0 text-[clamp(9px,0.86vw,14.5px)] font-bold leading-snug text-amber-50" data-no-i18n>
        {q ? q.q : (view.finished ? t('battle.stage.doneAll') : t('battle.stage.ready'))}
      </p>

      <div className="relative mt-[0.22vw] flex min-h-0 flex-1 flex-col gap-[0.14vw] overflow-hidden">
        {options.map((opt, i) => {
          const isPick = view.answered && sameOption(opt, view.choice);
          const isAnswer = view.answered && opt === q.answer;
          const tone = isAnswer
            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-50'
            : isPick
              ? 'border-rose-400/70 bg-rose-500/20 text-rose-50'
              : 'border-white/10 bg-black/35 text-slate-300';
          return (
            <div
              key={`mp-${player.pid}-${i}`}
              className={`flex min-h-0 items-center gap-[0.22vw] overflow-hidden rounded-[4px] border px-[0.24vw] py-[0.06vw] ${tone}`}
            >
              <span className={`shrink-0 text-[clamp(6px,0.58vw,10px)] font-black ${isAnswer ? 'text-emerald-300' : isPick ? 'text-rose-300' : 'text-slate-500'}`}>
                {i + 1}
              </span>
              <span className="truncate text-[clamp(8.5px,0.82vw,13.5px)] font-semibold leading-tight" data-no-i18n>
                {opt}
              </span>
              {(isAnswer || isPick) && (
                <span className="ml-auto shrink-0">
                  {isAnswer
                    ? <CheckCircle2 className="h-[clamp(7px,0.66vw,12px)] w-[clamp(7px,0.66vw,12px)] text-emerald-300" />
                    : <XCircle className="h-[clamp(7px,0.66vw,12px)] w-[clamp(7px,0.66vw,12px)] text-rose-300" />}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <div className={`relative mt-[0.22vw] flex shrink-0 items-center justify-center gap-[0.24vw] rounded-[5px] border px-[0.3vw] py-[0.12vw] text-[clamp(8px,0.72vw,12px)] font-black ${statusTone}`}>
        {view.finished ? (
          <>🏁 {t('battle.stage.done')}</>
        ) : view.answered ? (
          view.lastCorrect ? (
            <><CheckCircle2 className="h-[clamp(8px,0.72vw,13px)] w-[clamp(8px,0.72vw,13px)]" /> {t('battle.stage.correct')} +{scorePer}P</>
          ) : (
            <><XCircle className="h-[clamp(8px,0.72vw,13px)] w-[clamp(8px,0.72vw,13px)]" /> {t('battle.stage.wrong', { answer: String(q?.answer || '').length > 8 ? `${String(q?.answer || '').slice(0, 8)}…` : String(q?.answer || '') })}</>
          )
        ) : (
          <><span className="h-[clamp(4px,0.3vw,6px)] w-[clamp(4px,0.3vw,6px)] animate-pulse rounded-full bg-sky-300" /> {playing ? t('battle.stage.solving') : t('battle.stage.waiting')}</>
        )}
      </div>
    </div>
  );
}

export default function BattleStage() {
  const { t } = useI18n();
  const { code: rawCode } = useParams();
  const code = normalizeBattleCode(rawCode);
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [soundOn, setSoundOn] = useState(true);
  const [liveDown, setLiveDown] = useState(false);
  const [selectedPid, setSelectedPid] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const celebratedRef = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const fresh = await getBattleRoom(code);
      setRoom(fresh);
      setLiveDown(false);
    } catch (e) {
      setLiveDown(true);
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    if (!code) {
      setLoading(false);
      return undefined;
    }
    refresh();
    const timer = setInterval(refresh, BATTLE_POLL_MS);
    return () => clearInterval(timer);
  }, [code, refresh]);

  const ranked = useMemo(() => rankBattlePlayers(room?.players), [room]);
  const total = room?.questions?.length || room?.question_count || 0;
  const currentIndex = room ? battleCurrentIndex(room) : 0;
  const playing = room?.status === 'playing';
  const isFinished = room?.status === 'finished';

  // 👥 관제탑 「실제 사람 실시간 활동」 — 대결이 끝나고 결과(우승자) 화면이 뜨면 완주 1건 (화면당 세션 1번 · QA·로봇 제외)
  useEffect(() => {
    if (isFinished) { try { trackLiveActivity('game_complete'); } catch (e) { /* 무시 */ } }
  }, [isFinished]);

  const selectedPlayer = useMemo(() => {
    if (!ranked.length) return null;
    const picked = selectedPid ? ranked.find((p) => p.pid === selectedPid) : null;
    return picked || ranked[0];
  }, [ranked, selectedPid]);

  const phonePlayers = useMemo(() => {
    const top = ranked.slice(0, 4);
    if (selectedPlayer && selectedPlayer.rank > 4) {
      if (top.length >= 4) top[3] = selectedPlayer;
      else top.push(selectedPlayer);
    }
    return top;
  }, [ranked, selectedPlayer]);

  const selectedView = playerView(selectedPlayer, room, total);
  const bigQuestion = selectedView.question;
  const bigOptions = bigQuestion?.options || [];
  const answerIndex = bigQuestion ? bigOptions.findIndex((o) => o === bigQuestion.answer) : -1;
  const bigQNo = Math.min((selectedView.answered ? selectedView.qIndex : selectedView.index) + 1, Math.max(1, total));

  useEffect(() => {
    if (!playing && !isFinished) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [playing, isFinished]);

  const startMs = Number(room?.started_ms || room?.created_ms || 0);
  const endMs = isFinished ? Number(room?.ended_ms || 0) || now : now;
  const elapsed = startMs ? Math.max(0, endMs - startMs) : 0;

  /* 중계화면은 줌 화면 공유용 — 떠 있는 AI 도우미·신고·데모 버튼은 이 화면에서만 숨긴다 */
  useEffect(() => {
    document.body.classList.add('po-broadcast-live');
    return () => {
      document.body.classList.remove('po-broadcast-live');
      try {
        confetti.reset();
      } catch (e) {
        /* noop */
      }
    };
  }, []);

  useEffect(() => {
    if (!isFinished || celebratedRef.current) return;
    celebratedRef.current = true;
    burstConfetti();
    if (soundOn) playFanfare();
  }, [isFinished, soundOn]);

  if (loading) {
    return (
      <div className="po-navy flex min-h-screen items-center justify-center text-amber-100">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="po-navy flex min-h-screen flex-col items-center justify-center gap-3 p-8 text-center text-white" data-testid="battle-stage-not-found">
        <Swords className="h-9 w-9 text-amber-300/70" />
        <h1 className="text-2xl font-black">{t('battle.stage.notFound')}</h1>
        <p className="max-w-md text-sm text-slate-400">{t('battle.stage.notFoundDesc')}</p>
      </div>
    );
  }

  const joinUrl = (() => {
    try {
      return `${window.location.origin}${window.location.pathname}#/battle/j/${room.code}`;
    } catch (e) {
      return '';
    }
  })();

  const tickerText = buildTickerText({ room, ranked, total, currentIndex, finished: isFinished, t });
  const tickerSeconds = Math.max(18, Math.min(60, Math.round(tickerText.length * 0.16)));
  const done = ranked.filter((p) => p.finished_ms).length;

  return (
    <div className="flex h-screen w-full items-center justify-center overflow-hidden bg-[#03060d] p-0 sm:p-3">
      <div
        className="po-navy relative flex aspect-video flex-col overflow-hidden text-slate-100 ring-1 ring-amber-200/25"
        style={{
          width: 'min(1600px, 100%, calc((100vh - 1.5rem) * 16 / 9))',
          boxShadow: '0 0 0 1px rgba(246,222,148,.12), 0 40px 90px rgba(0,0,0,.7)',
        }}
        data-testid="battle-stage"
      >
        <div className="pointer-events-none absolute -left-[8%] top-0 h-[62%] w-[46%] bg-[radial-gradient(circle_at_top_left,rgba(190,18,60,0.18),transparent_66%)]" />
        <div className="pointer-events-none absolute -right-[8%] top-0 h-[62%] w-[46%] bg-[radial-gradient(circle_at_top_right,rgba(29,78,216,0.2),transparent_66%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] bg-[radial-gradient(ellipse_at_50%_120%,rgba(246,222,148,0.14),transparent_68%)]" />
        <div className="pointer-events-none absolute inset-0 po-grid opacity-[0.55]" />

        {/* ── 상단 챔피언십 골드 헤더 ─────────────────────────── */}
        <header className="po-gold relative mx-[1.5%] mt-[1.2%] flex shrink-0 items-center gap-[1vw] px-[1.2%] py-[0.7%]">
          <span className="pointer-events-none absolute inset-x-[6%] top-0 h-px bg-gradient-to-r from-transparent via-amber-100/70 to-transparent" />

          <span className="relative grid h-[clamp(30px,3.1vw,52px)] w-[clamp(30px,3.1vw,52px)] shrink-0 place-items-center rounded-full border border-amber-200/60 bg-[radial-gradient(circle_at_35%_28%,#fdf3c8,#c9a250_52%,#6d5218)] shadow-[0_0_30px_-8px_rgba(246,222,148,0.95)]">
            <span className="text-[clamp(12px,1.2vw,20px)] font-black text-[#0a0f1e]">말</span>
          </span>

          <div className="min-w-0">
            <p className="truncate text-[clamp(9px,0.78vw,14px)] font-black uppercase leading-none tracking-[0.32em] po-gold-text">
              {t('battle.lobby.eyebrow')}
            </p>
            <p className="mt-[0.35vw] truncate text-[clamp(13px,1.42vw,26px)] font-black leading-none text-white">
              {t('battle.stage.brand')}
            </p>
          </div>

          <div className="mx-[0.4vw] flex min-w-0 flex-1 items-center gap-[0.7vw] rounded-full border border-amber-200/25 bg-black/35 px-[0.9vw] py-[0.4vw] shadow-[inset_0_1px_0_rgba(255,241,196,0.12)]">
            <span className="grid h-[clamp(16px,1.5vw,26px)] w-[clamp(16px,1.5vw,26px)] shrink-0 place-items-center rounded-md bg-amber-300 text-[clamp(8px,0.8vw,13px)] font-black text-[#231803]" aria-hidden="true">
              KO
            </span>
            <span data-no-i18n className="min-w-0 truncate text-[clamp(10px,1.02vw,18px)] font-bold text-amber-50">
              {room.unit_title}
            </span>
            <span className="h-[1vw] w-px shrink-0 bg-amber-200/25" />
            <span className="shrink-0 font-mono text-[clamp(9px,0.86vw,15px)] font-bold tracking-[0.12em] text-amber-100/80" data-no-i18n>
              {room.code}
            </span>
            {room.level_label && !String(room.unit_title || '').includes(room.level_label) ? (
              <>
                <span className="h-[1vw] w-px shrink-0 bg-amber-200/25" />
                <span className="shrink-0 truncate text-[clamp(9px,0.82vw,14px)] font-semibold text-slate-400">{room.level_label}</span>
              </>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-[0.7vw]">
            {isFinished ? (
              <span className="inline-flex items-center gap-[0.35vw] rounded-full border border-amber-300/50 bg-amber-400/15 px-[0.8vw] py-[0.35vw] text-[clamp(9px,0.85vw,15px)] font-black tracking-[0.14em] text-amber-200">
                <Trophy className="h-[clamp(10px,0.95vw,16px)] w-[clamp(10px,0.95vw,16px)]" /> {t('battle.stage.finishedBadge')}
              </span>
            ) : playing ? (
              <span className="inline-flex items-center gap-[0.35vw] rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-[0.8vw] py-[0.35vw] text-[clamp(9px,0.85vw,15px)] font-black tracking-[0.14em] text-white shadow-[0_0_26px_-8px_rgba(244,63,94,0.95)]">
                <Radio className="h-[clamp(10px,0.95vw,16px)] w-[clamp(10px,0.95vw,16px)] animate-pulse" /> LIVE
              </span>
            ) : (
              <span className="inline-flex items-center gap-[0.35vw] rounded-full border border-amber-200/40 bg-amber-400/10 px-[0.8vw] py-[0.35vw] text-[clamp(9px,0.85vw,15px)] font-black tracking-[0.14em] text-amber-200">
                <Timer className="h-[clamp(10px,0.95vw,16px)] w-[clamp(10px,0.95vw,16px)]" /> {t('battle.stage.waiting')}
              </span>
            )}
            <span className="inline-flex items-center gap-[0.3vw] rounded-full border border-amber-200/20 bg-black/40 px-[0.7vw] py-[0.35vw] font-mono text-[clamp(9px,0.85vw,15px)] tabular-nums text-amber-100/90">
              <Timer className="h-[clamp(10px,0.9vw,15px)] w-[clamp(10px,0.9vw,15px)] text-amber-200/70" /> {formatClock(elapsed)}
            </span>
            <span className="inline-flex items-center gap-[0.3vw] rounded-full border border-amber-200/20 bg-black/40 px-[0.7vw] py-[0.35vw] font-mono text-[clamp(9px,0.85vw,15px)] tabular-nums text-slate-200">
              <Users className="h-[clamp(10px,0.9vw,15px)] w-[clamp(10px,0.9vw,15px)] text-amber-200/70" /> {ranked.length}
            </span>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="rounded-full border border-amber-200/25 bg-black/40 p-[0.45vw] text-amber-100 hover:bg-amber-200/15"
              aria-label={soundOn ? 'sound off' : 'sound on'}
              title={soundOn ? 'sound off' : 'sound on'}
            >
              {soundOn
                ? <Volume2 className="h-[clamp(11px,1vw,17px)] w-[clamp(11px,1vw,17px)]" />
                : <VolumeX className="h-[clamp(11px,1vw,17px)] w-[clamp(11px,1vw,17px)]" />}
            </button>
          </div>
        </header>

        {/* ── 상단 라이브 티커 ─────────────────────────────── */}
        <div className="po-gold-soft relative mx-[1.5%] mt-[0.7%] flex shrink-0 items-center gap-[0.8vw] overflow-hidden px-[0.9%] py-[0.42%]">
          <span className="inline-flex shrink-0 items-center gap-[0.3vw] rounded-full bg-gradient-to-r from-rose-600 to-rose-500 px-[0.7vw] py-[0.18vw] text-[clamp(8px,0.72vw,13px)] font-black tracking-[0.16em] text-white">
            <Radio className="h-[clamp(9px,0.8vw,14px)] w-[clamp(9px,0.8vw,14px)]" /> LIVE
          </span>
          <div className="po-ticker-mask relative min-w-0 flex-1 overflow-hidden">
            <div className="po-ticker-track" style={{ animationDuration: `${tickerSeconds}s` }}>
              <span data-no-i18n className="whitespace-nowrap pr-[4vw] text-[clamp(9px,0.92vw,16px)] font-semibold leading-none text-amber-50/90">
                <FlagText text={tickerText} />
              </span>
              <span aria-hidden="true" data-no-i18n className="whitespace-nowrap pr-[4vw] text-[clamp(9px,0.92vw,16px)] font-semibold leading-none text-amber-50/90">
                <FlagText text={tickerText} />
              </span>
            </div>
          </div>
          <span className="hidden shrink-0 text-[clamp(8px,0.7vw,12px)] font-bold tracking-[0.24em] text-amber-200/50 sm:block">
            {room.status === 'playing' ? 'ON AIR' : isFinished ? 'FINAL' : 'STANDBY'}
          </span>
        </div>

        {/* ── 본문 — 좌: 큰 문제 풀이 + 미니 핸드폰 4대 / 우: 실시간 리더보드 ── */}
        <main className="grid min-h-0 flex-1 grid-cols-[1.62fr_1fr] gap-[1.1%] px-[1.5%] py-[0.9%]">
          <div className="flex min-h-0 flex-col gap-[0.7%]">
            {/* ─ 왼쪽 위: 큰 문제 풀이 ─ */}
            <section className="po-gold relative flex min-h-0 flex-1 flex-col overflow-hidden p-[1.1%]" data-testid="battle-stage-question-card">
              <div className="pointer-events-none absolute inset-0 po-stage-glow" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%] po-arena-floor opacity-30" />

              {isFinished ? (
                <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-[0.6vw]" data-testid="battle-stage-winner">
                  <p className="inline-flex items-center gap-[0.4vw] rounded-full border border-amber-300/50 bg-amber-400/12 px-[1vw] py-[0.3vw] text-[clamp(10px,0.95vw,17px)] font-black tracking-[0.18em] text-amber-200">
                    <Crown className="h-[clamp(11px,1vw,17px)] w-[clamp(11px,1vw,17px)]" /> {t('battle.stage.champion')}
                  </p>
                  <p className="max-w-[92%] truncate text-center text-[clamp(18px,2.6vw,46px)] font-black leading-none po-gold-text">
                    {ranked[0] ? <FlagName flag={ranked[0].flag} name={ranked[0].name} /> : '—'}
                  </p>
                  <p className="text-[clamp(11px,1.05vw,19px)] font-bold text-slate-300">
                    {ranked[0] ? `${ranked[0].score}P · ${ranked[0].correct || 0}` : ''}
                  </p>

                  <div className="mt-[0.4vw] flex w-full items-end justify-center gap-[1.4vw] px-[4%]">
                    {[1, 0, 2].map((slot) => {
                      const p = ranked[slot];
                      const heights = slot === 0
                        ? 'h-[clamp(64px,9.2vw,160px)]'
                        : slot === 1
                          ? 'h-[clamp(44px,6.6vw,115px)]'
                          : 'h-[clamp(34px,5.2vw,90px)]';
                      const face = slot === 0 ? 'po-podium-gold' : slot === 1 ? 'po-podium-silver' : 'po-podium-bronze';
                      const label = slot === 0 ? '1 · GOLD' : slot === 1 ? '2 · SILVER' : '3 · BRONZE';
                      return (
                        <div key={`podium-${slot}`} className="flex w-[24%] flex-col items-center">
                          <span className="text-[clamp(14px,1.6vw,28px)] leading-none">{MEDALS[slot]}</span>
                          <p className="mt-[0.2vw] w-full truncate text-center text-[clamp(10px,1.05vw,19px)] font-black text-white" data-no-i18n>
                            {p ? <FlagName flag={p.flag} name={p.name} /> : '—'}
                          </p>
                          <p className="text-[clamp(9px,0.82vw,15px)] font-bold text-amber-100/80">
                            {p ? `${p.score}P` : ''}
                          </p>
                          <div className={`mt-[0.3vw] flex w-full items-center justify-center rounded-t-lg ${heights} ${face}`}>
                            <span className="text-[clamp(9px,0.92vw,17px)] font-black tracking-[0.14em] text-[#231803]">
                              {label}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[clamp(8.5px,0.78vw,14px)] text-slate-400">
                    {t('battle.stage.participants', { n: ranked.length, q: total, time: formatClock(elapsed) })}
                  </p>
                </div>
              ) : ranked.length === 0 ? (
                <div className="relative flex min-h-0 flex-1 items-center justify-center gap-[2vw]">
                  <div className="flex shrink-0 flex-col items-center gap-[0.5vw]">
                    <div
                      className="overflow-hidden rounded-xl bg-white p-[0.3vw] shadow-[0_20px_50px_-24px_rgba(246,222,148,0.7)] [&>svg]:block [&>svg]:h-full [&>svg]:w-full"
                      style={{ width: 'clamp(96px,12.5vw,210px)', height: 'clamp(96px,12.5vw,210px)' }}
                      dangerouslySetInnerHTML={{ __html: qrSvg(joinUrl) }}
                    />
                    <p className="inline-flex items-center gap-[0.3vw] text-[clamp(8px,0.76vw,13px)] text-slate-400">
                      <QrCode className="h-[clamp(9px,0.8vw,14px)] w-[clamp(9px,0.8vw,14px)]" /> {t('battle.lobby.qrHint')}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[clamp(14px,2vw,36px)] font-black leading-tight text-white">{t('battle.stage.waitingTitle')}</p>
                    <p className="mt-[0.4vw] text-[clamp(9px,0.92vw,17px)] font-semibold text-amber-100/70">
                      {t('battle.stage.waitingDesc')}
                    </p>
                    <p className="mt-[0.6vw] max-w-[26vw] break-all text-[clamp(8px,0.72vw,13px)] leading-snug text-slate-500">
                      {joinUrl}
                    </p>
                    <p className="mt-[0.5vw] inline-flex items-center gap-[0.3vw] rounded-full border border-amber-200/25 bg-black/40 px-[0.6vw] py-[0.2vw] text-[clamp(8px,0.74vw,13px)] font-bold text-amber-200">
                      <MonitorPlay className="h-[clamp(9px,0.8vw,14px)] w-[clamp(9px,0.8vw,14px)]" /> {t('battle.stage.startHint')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="relative flex min-h-0 flex-1 flex-col justify-center">
                  <div className="flex shrink-0 items-center justify-between gap-[0.8vw]">
                    <div className="flex min-w-0 items-center gap-[0.6vw]">
                      <span className="shrink-0 rounded-md border border-amber-200/45 bg-amber-200/12 px-[0.6vw] py-[0.18vw] text-[clamp(9px,0.86vw,16px)] font-black tracking-[0.04em] text-amber-100">
                        {playing ? t('battle.stage.qLabel', { now: bigQNo, total: Math.max(1, total) }) : 'STANDBY'}
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-[0.35vw] rounded-md border border-amber-200/25 bg-black/35 px-[0.5vw] py-[0.16vw] text-[clamp(8.5px,0.8vw,15px)] font-bold text-amber-100/90">
                        <Eye className="h-[clamp(9px,0.8vw,14px)] w-[clamp(9px,0.8vw,14px)] text-amber-300" />
                        <span className="truncate" data-no-i18n>{selectedPlayer ? <FlagName flag={selectedPlayer.flag} name={selectedPlayer.name} /> : '—'}</span>
                        <span className="shrink-0 text-amber-200/60">{t('battle.stage.watching')}</span>
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-[0.4vw]">
                      <span className="rounded-md border border-white/10 bg-black/40 px-[0.5vw] py-[0.16vw] text-[clamp(8px,0.76vw,14px)] font-semibold text-slate-300">
                        {t('battle.stage.done')} <b className="text-white">{done}</b> / {ranked.length}
                      </span>
                      {selectedView.answered ? (
                        <span className={`inline-flex items-center gap-[0.25vw] rounded-md border px-[0.5vw] py-[0.16vw] text-[clamp(8px,0.76vw,14px)] font-black ${
                          selectedView.lastCorrect
                            ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200'
                            : 'border-rose-400/55 bg-rose-500/15 text-rose-200'
                        }`}>
                          {selectedView.lastCorrect
                            ? <CheckCircle2 className="h-[clamp(9px,0.8vw,14px)] w-[clamp(9px,0.8vw,14px)]" />
                            : <XCircle className="h-[clamp(9px,0.8vw,14px)] w-[clamp(9px,0.8vw,14px)]" />}
                          {selectedView.lastCorrect ? t('battle.stage.correct') : t('battle.stage.wrongShort')}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-[0.5vw] h-[0.3vw] min-h-[3px] w-full shrink-0 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-300/80 to-amber-500 transition-all duration-500"
                      style={{
                        width: `${total
                          ? Math.round(((isFinished ? total : playing ? Math.min(currentIndex + 1, total) : 0) / total) * 100)
                          : 0}%`,
                      }}
                    />
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col justify-center gap-[0.5vw] py-[0.3vw]">
                    {bigQuestion?.passage ? (
                      <p
                        className="mb-[0.4vw] line-clamp-2 shrink-0 rounded-lg border border-amber-200/15 bg-black/30 px-[0.6vw] py-[0.35vw] text-[clamp(9px,0.92vw,16px)] leading-snug text-amber-100/85"
                        data-testid="battle-stage-passage"
                        data-no-i18n
                      >
                        {bigQuestion.passage}
                      </p>
                    ) : null}
                    <p
                      className="line-clamp-3 shrink-0 text-[clamp(15px,1.95vw,38px)] font-black leading-[1.22] text-white [text-shadow:0_0_26px_rgba(246,222,148,0.25)]"
                      data-testid="battle-stage-question"
                      data-no-i18n
                    >
                      {bigQuestion ? bigQuestion.q : playing ? t('battle.stage.ready') : t('battle.stage.startHint')}
                    </p>

                    {bigQuestion ? (
                      <div className="grid shrink-0 auto-rows-[clamp(46px,4.9vw,96px)] grid-cols-2 gap-[0.6vw]" data-testid="battle-stage-options">
                        {bigOptions.map((opt, i) => {
                          const isAnswer = selectedView.answered && opt === bigQuestion.answer;
                          const isPick = selectedView.answered && sameOption(opt, selectedView.choice);
                          const tone = isAnswer
                            ? 'border-emerald-400/80 bg-[linear-gradient(105deg,rgba(16,185,129,0.28),rgba(6,32,24,0.9))] shadow-[0_0_32px_-14px_rgba(110,231,183,0.85)]'
                            : isPick
                              ? 'border-rose-400/80 bg-[linear-gradient(105deg,rgba(244,63,94,0.24),rgba(38,10,18,0.9))]'
                              : 'border-amber-200/20 bg-[linear-gradient(105deg,rgba(16,25,48,0.96),rgba(7,12,26,0.94))] shadow-[inset_0_1px_0_rgba(255,241,196,0.07)]';
                          return (
                            <div
                              key={`${bigQuestion.id || 'q'}-${i}`}
                              className={`flex h-full min-h-[clamp(40px,4.2vw,80px)] items-center gap-[0.7vw] overflow-hidden rounded-xl border px-[0.8vw] ${tone}`}
                              data-testid={`battle-stage-option-${i}`}
                            >
                              <span className={`grid h-[clamp(20px,1.9vw,34px)] w-[clamp(20px,1.9vw,34px)] shrink-0 place-items-center rounded-lg border text-[clamp(11px,1.1vw,18px)] font-black ${
                                isAnswer
                                  ? 'border-emerald-300/70 bg-emerald-400/20 text-emerald-100'
                                  : isPick
                                    ? 'border-rose-300/70 bg-rose-400/20 text-rose-100'
                                    : 'border-amber-200/40 bg-amber-200/10 text-amber-100'
                              }`}>
                                {i + 1}
                              </span>
                              <span className={`line-clamp-2 text-[clamp(13px,1.5vw,28px)] font-bold leading-tight ${isAnswer ? 'text-emerald-50' : isPick ? 'text-rose-50' : 'text-slate-100'}`} data-no-i18n>
                                {opt}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center">
                        <p className="text-[clamp(10px,1vw,18px)] font-semibold text-slate-400">
                          {playing ? t('battle.stage.ready') : t('battle.stage.startHint')}
                        </p>
                      </div>
                    )}

                    <div className="mt-[0.45vw] flex shrink-0 items-center gap-[0.5vw]" data-testid="battle-stage-answer">
                      {bigQuestion && selectedView.answered ? (
                        <div className="flex min-w-0 flex-1 items-center gap-[0.5vw] rounded-lg border border-emerald-300/35 bg-emerald-500/10 px-[0.7vw] py-[0.22vw]">
                          <span className="shrink-0 rounded border border-emerald-300/55 bg-emerald-400/15 px-[0.4vw] py-[0.04vw] text-[clamp(9px,0.82vw,15px)] font-black tracking-[0.06em] text-emerald-200">
                            {t('battle.stage.answerLabel', { label: OPTION_LABELS[answerIndex] || answerIndex + 1 })}
                          </span>
                          <span className="min-w-0 truncate text-[clamp(11px,1.08vw,20px)] font-black text-emerald-50" data-no-i18n>
                            {bigQuestion.answer}
                          </span>
                          {bigQuestion.why ? (
                            <span className="min-w-0 truncate text-[clamp(9px,0.86vw,16px)] font-semibold text-emerald-200/75" data-no-i18n>
                              · {bigQuestion.why}
                            </span>
                          ) : null}
                          <span className="ml-auto shrink-0 text-[clamp(8px,0.76vw,14px)] font-bold text-emerald-200/60">
                            {t('battle.stage.pointPer', { p: room.score_per_answer || 100 })}
                          </span>
                        </div>
                      ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-[0.5vw] rounded-lg border border-amber-200/20 bg-black/30 px-[0.7vw] py-[0.22vw]">
                          <Timer className="h-[clamp(10px,0.86vw,15px)] w-[clamp(10px,0.86vw,15px)] shrink-0 text-amber-200/70" />
                          <span className="min-w-0 truncate text-[clamp(9px,0.88vw,16px)] font-bold text-amber-100/70">
                            {t('battle.stage.answerHint', { p: room.score_per_answer || 100 })}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* ─ 왼쪽 아래: 상위 4명 실시간 미니 핸드폰 ─ */}
            <section
              className="relative flex min-h-0 shrink-0 flex-col"
              style={{ flexBasis: '37%' }}
              data-testid="battle-stage-mini-phones"
            >
              <div className="flex shrink-0 items-center justify-between px-[0.2vw] pb-[0.28vw]">
                <p className="inline-flex items-center gap-[0.35vw] text-[clamp(8.5px,0.76vw,14px)] font-black uppercase tracking-[0.24em] text-amber-200/80">
                  {t('battle.stage.miniPhone')}
                  <span className="tracking-[0.1em] text-amber-200/45">{t('battle.stage.top4')}</span>
                </p>
                <p className="text-[clamp(7.5px,0.68vw,12px)] text-slate-500">{t('battle.stage.selectHint')}</p>
              </div>
              <div className="grid min-h-0 flex-1 grid-cols-4 gap-[0.55vw]">
                {[0, 1, 2, 3].map((slot) => {
                  const p = phonePlayers[slot];
                  if (!p) {
                    return (
                      <div
                        key={`empty-${slot}`}
                        className="flex min-h-0 flex-col items-center justify-center gap-[0.2vw] rounded-[16px] border border-dashed border-amber-200/20 bg-black/25"
                        data-testid={`battle-stage-mini-phone-empty-${slot + 1}`}
                      >
                        <Users className="h-[clamp(10px,1vw,18px)] w-[clamp(10px,1vw,18px)] text-slate-600" />
                        <span className="text-[clamp(8px,0.74vw,13px)] font-bold text-slate-500">{t('battle.stage.phoneWaiting')}</span>
                      </div>
                    );
                  }
                  return (
                    <MiniPhone
                      key={`phone-${p.pid}`}
                      player={p}
                      room={room}
                      total={total}
                      playing={playing}
                      active={selectedPlayer?.pid === p.pid}
                      t={t}
                    />
                  );
                })}
              </div>
            </section>
          </div>

          {/* 우측 — 실시간 리더보드(클릭하면 왼쪽 큰 문제·미니 폰이 그 선수로 바뀐다) */}
          <aside className="po-gold relative flex min-h-0 flex-col overflow-hidden p-[1%]" data-testid="battle-stage-leaderboard">
            <span className="pointer-events-none absolute inset-x-[8%] top-0 h-px bg-gradient-to-r from-transparent via-amber-100/60 to-transparent" />
            <div className="flex shrink-0 items-center justify-between">
              <p className="inline-flex items-center gap-[0.35vw] text-[clamp(9px,0.9vw,16px)] font-black uppercase tracking-[0.24em] text-amber-100">
                <Trophy className="h-[clamp(10px,0.9vw,16px)] w-[clamp(10px,0.9vw,16px)] text-amber-300" /> {t('battle.stage.leaderboard')}
              </p>
              <span className="inline-flex items-center gap-[0.25vw] rounded-full border border-amber-200/25 bg-black/40 px-[0.5vw] py-[0.12vw] text-[clamp(7.5px,0.66vw,12px)] font-black tracking-[0.14em] text-amber-100/80">
                <span className={`h-[0.32vw] w-[0.32vw] min-h-[3px] min-w-[3px] rounded-full ${playing ? 'animate-pulse bg-rose-400' : 'bg-amber-300'}`} />
                {isFinished ? 'FINAL' : playing ? 'LIVE' : t('battle.stage.waiting')}
              </span>
            </div>

            <ul className="mt-[0.5vw] flex min-h-0 flex-1 flex-col gap-[0.35vw] overflow-hidden">
              {ranked.length === 0 && (
                <li className="flex flex-1 flex-col items-center justify-center gap-[0.4vw] text-center">
                  <Users className="h-[1.6vw] w-[1.6vw] text-slate-600" />
                  <p className="text-[clamp(8.5px,0.8vw,15px)] text-slate-500">{t('battle.stage.noPlayers')}</p>
                </li>
              )}
              {ranked.slice(0, 8).map((p) => {
                const pct = total ? Math.min(100, Math.round(((Number(p.index) || 0) / total) * 100)) : 0;
                const top3 = p.rank <= 3;
                const selected = selectedPlayer?.pid === p.pid;
                const rowTone = p.rank === 1
                  ? 'border-amber-300/55 bg-[linear-gradient(100deg,rgba(246,222,148,0.2),rgba(10,16,32,0.9))]'
                  : p.rank === 2
                    ? 'border-slate-300/30 bg-[linear-gradient(100deg,rgba(203,213,225,0.12),rgba(10,16,32,0.9))]'
                    : p.rank === 3
                      ? 'border-orange-400/30 bg-[linear-gradient(100deg,rgba(217,119,6,0.14),rgba(10,16,32,0.9))]'
                      : 'border-white/10 bg-black/35';
                return (
                  <li key={p.pid} className="flex min-h-0 max-h-[clamp(56px,5.8vw,104px)] flex-1">
                    <button
                      type="button"
                      onClick={() => setSelectedPid(p.pid)}
                      aria-pressed={selected}
                      title={withFlag(p.flag, p.name)}
                      data-testid={`battle-stage-player-${p.rank}`}
                      data-selected={selected ? 'true' : 'false'}
                      className={`flex min-h-0 w-full flex-1 flex-col justify-center rounded-lg border px-[0.55vw] py-[0.35vw] text-left transition-colors ${rowTone} ${
                        selected ? 'ring-1 ring-amber-300/70 shadow-[0_0_28px_-14px_rgba(246,222,148,0.95)]' : 'hover:border-amber-200/40'
                      }`}
                    >
                      <div className="flex items-center gap-[0.45vw]">
                        <span className="w-[1.5vw] shrink-0 text-center text-[clamp(9px,0.9vw,16px)] font-black text-amber-200/90">
                          {MEDALS[p.rank - 1] || p.rank}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[clamp(10px,1vw,18px)] font-bold text-white" data-no-i18n>
                          <FlagName flag={p.flag} name={p.name} />
                        </span>
                        {selected ? (
                          <span className="shrink-0 rounded-full border border-amber-300/60 bg-amber-400/20 px-[0.32vw] py-[0.02vw] text-[clamp(6.5px,0.58vw,10px)] font-black tracking-[0.06em] text-amber-100">
                            {t('battle.stage.watching')}
                          </span>
                        ) : null}
                        <span className={`shrink-0 text-[clamp(11px,1.05vw,19px)] font-black tabular-nums ${top3 ? 'text-amber-200' : 'text-slate-200'}`}>
                          {p.score}
                        </span>
                      </div>
                      <div className="mt-[0.22vw] flex items-center gap-[0.4vw]">
                        <div className="h-[0.3vw] min-h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-white/10">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${Math.max(pct, 2)}%`,
                              background: p.finished_ms ? 'linear-gradient(90deg,#34d399,#a7f3d0)' : 'linear-gradient(90deg,#b45309,#f6de94)',
                            }}
                          />
                        </div>
                        <span className="w-[2.2vw] shrink-0 text-right text-[clamp(7.5px,0.66vw,12px)] font-semibold tabular-nums text-slate-400">
                          {p.finished_ms ? t('battle.stage.done') : `${pct}%`}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>

            <p className="mt-[0.4vw] shrink-0 border-t border-amber-200/15 pt-[0.35vw] text-[clamp(7.5px,0.66vw,12px)] leading-snug text-slate-500">
              {t('battle.stage.progressNote', { n: ranked.length, max: BATTLE_MAX_PLAYERS })}
            </p>
          </aside>
        </main>

        <footer className="flex shrink-0 items-center justify-between gap-[1vw] px-[1.5%] pb-[0.9%] text-[clamp(7.5px,0.68vw,12px)] text-slate-500">
          <span className="inline-flex items-center gap-[0.35vw]">
            <span className="font-black tracking-[0.24em] po-gold-text">MALMOON</span>
            <span className="text-slate-600">|</span>
            <span className="truncate">{t('battle.stage.footer')}</span>
          </span>
          <span className="min-w-0 truncate font-mono text-slate-500">{t('battle.stage.studentLink')} {joinUrl}</span>
        </footer>

        {liveDown ? (
          <p className="pointer-events-none absolute bottom-[2%] right-[1.5%] rounded-full border border-amber-200/25 bg-black/70 px-[0.8vw] py-[0.2vw] text-[clamp(8px,0.72vw,12px)] font-bold text-amber-200/80">
            {t('battle.lobby.connection')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
