import React from 'react';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX, ChevronDown, Sparkles, Cpu, Send } from 'lucide-react';
import { cn } from '@/lib/utils';
import VoiceWaveBars from '@/components/ai-tutor/VoiceWaveBars';

/**
 * VideoCallStage — AI 선생님과의 대화를 '화상통화' 화면으로 보여 주는 전체 화면 무대. (말문클릭판)
 *
 *  · 위:  🔴 LIVE · 통화 시간 · 지금 어느 엔진이 답하는지(티키타카) · 상태
 *  · 가운데: 선생님 아바타가 화면 가득, 아래쪽에 자막(선생님이 말하는 문장 / 내가 한 말)
 *  · 오른쪽 아래: 내 화면(셀프뷰) — 마이크 상태와 음량 막대
 *  · 아래: 내 마이크 · 티키타카 상태 · 소리 · 통화 종료
 *
 *  아바타의 입 모양·눈 깜박임은 KoreanTutorAvatar 가 담당한다. 이 컴포넌트는 '화상통화 틀'만 그린다.
 */
function mmss(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export default function VideoCallStage({
  open = false,
  onEnd,
  onMinimize,
  avatar = null,
  name = '민준 선생님',
  subtitle = '',
  speaking = false,
  listening = false,
  thinking = false,
  seconds = 0,
  limitSeconds = 0,
  engine = 'local',
  engineLabel = '✨ 실시간 회화',
  localEngineLabel = '내장 엔진',
  caption = '',
  captionKo = '',
  heard = '',
  micOn = true,
  micLabel = '내 마이크',
  soundOn = true,
  onToggleSound,
  onSendNow,
  onHoldStart,
  onHoldEnd,
  holdLabel = '누르고 말하기',
  canSend = false,
  sendLabel = '말 끝',
  turns = 0,
  primaryColor = '#10b981',
  energyRef = null,
  labels = {},
}) {
  if (!open) return null;

  const limited = Number(limitSeconds) > 0;
  const shown = limited ? Math.max(0, limitSeconds - seconds) : seconds;
  const urgent = limited && shown <= 30;
  const statusText = thinking
    ? (labels.thinking || '생각하는 중…')
    : speaking
      ? (labels.speaking || '선생님이 말하고 있어요')
      : listening
        ? (labels.listening || '듣고 있어요 — 편하게 말해 보세요')
        : (labels.ready || '연결됨');

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-[#05070d] text-white"
      data-testid="video-call-stage"
      data-call-state={thinking ? 'thinking' : speaking ? 'speaking' : listening ? 'listening' : 'ready'}
      role="dialog"
      aria-label={labels.title || 'AI 선생님과 화상통화'}
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: `radial-gradient(70% 50% at 50% 0%, ${primaryColor}22 0%, transparent 70%)` }}
      />

      {/* 위: LIVE · 시간 · 엔진 */}
      <div className="relative z-10 flex items-center gap-2 px-3 pt-3 sm:px-5 sm:pt-4">
        <span
          className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-1 text-[11px] font-black tracking-wider shadow-sm"
          data-testid="video-call-live"
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          LIVE
        </span>
        <span
          className={cn(
            'rounded-md bg-black/45 px-2 py-1 text-[12px] font-black tabular-nums ring-1 ring-inset ring-white/15',
            urgent && 'animate-pulse bg-rose-600 text-white ring-rose-300'
          )}
          data-testid="video-call-clock"
        >
          {limited ? '⏱ ' : ''}{mmss(shown)}
        </span>
        <span
          className={cn(
            'inline-flex max-w-[46%] items-center gap-1 truncate rounded-md px-2 py-1 text-[10.5px] font-bold ring-1 ring-inset',
            engine === 'gemini'
              ? 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/30'
              : 'bg-white/10 text-white/70 ring-white/15'
          )}
          data-testid="video-call-engine"
        >
          {engine === 'gemini' ? <Sparkles className="h-3 w-3" /> : <Cpu className="h-3 w-3" />}
          <span className="truncate">{engine === 'gemini' ? engineLabel : localEngineLabel}</span>
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          {onMinimize && (
            <button
              type="button"
              onClick={onMinimize}
              className="rounded-full bg-white/10 p-2 text-white/80 transition hover:bg-white/20"
              aria-label={labels.minimize || '화면 접기 (통화는 계속)'}
              data-testid="video-call-minimize"
            >
              <ChevronDown className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 가운데: 아바타 + 자막 + 내 화면 */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-2 pb-1 pt-2 sm:px-4">
        <div className="relative h-full w-full max-w-[560px] overflow-hidden rounded-3xl bg-slate-900 ring-1 ring-inset ring-white/10">
          {avatar}

          <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-2">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold backdrop-blur-md',
                speaking && 'bg-emerald-500/85 text-white',
                listening && 'bg-sky-500/85 text-white',
                thinking && 'bg-amber-400/90 text-amber-950',
                !speaking && !listening && !thinking && 'bg-black/45 text-white/80'
              )}
              data-testid="video-call-status"
            >
              {speaking ? (
                <VoiceWaveBars
                  speaking
                  energyRef={energyRef}
                  height={12}
                  barWidth={2.5}
                  gap={2}
                  className="text-current"
                  testId="video-call-wave"
                />
              ) : (
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full bg-current',
                    listening && 'animate-pulse',
                    thinking && 'animate-ping'
                  )}
                />
              )}
              {statusText}
            </span>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-3 pb-3 pt-10 sm:px-4">
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1 space-y-1" data-testid="video-call-caption" aria-live="polite">
                {speaking && caption ? (
                  <>
                    <p className="text-[15px] font-bold leading-snug text-white drop-shadow sm:text-[17px]">{caption}</p>
                    {captionKo ? (
                      <p className="text-[12px] leading-snug text-white/75 sm:text-[13px]">{captionKo}</p>
                    ) : null}
                  </>
                ) : listening && heard ? (
                  <p className="text-[14px] font-semibold leading-snug text-sky-100" data-testid="video-call-heard">
                    <span className="text-white/60">{labels.heard || '내 말'}: </span>“{heard}”
                  </p>
                ) : (
                  <p className="text-[13px] font-medium leading-snug text-white/70">
                    {thinking
                      ? (labels.thinking || '생각하는 중…')
                      : listening
                        ? (labels.speakHint || '편하게 말해 보세요. 다 들으면 선생님이 바로 답해요.')
                        : (labels.ready || '연결됨')}
                  </p>
                )}
              </div>

              <div
                className="relative w-[74px] shrink-0 overflow-hidden rounded-xl border border-white/25 bg-slate-800/90 shadow-lg sm:w-[92px]"
                style={{ aspectRatio: '3 / 4' }}
                data-testid="video-call-self"
              >
                <div className="flex h-full w-full flex-col items-center justify-center gap-1">
                  <span
                    className={cn(
                      'flex h-7 w-7 items-center justify-center rounded-full',
                      micOn ? 'bg-white/15 text-white' : 'bg-rose-600/90 text-white'
                    )}
                  >
                    {micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                  </span>
                  <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                    {[0, 1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={cn(
                          'w-[2px] rounded-full',
                          listening && micOn ? 'animate-pulse bg-sky-300' : 'bg-white/25'
                        )}
                        style={{ animationDelay: `${i * 0.13}s`, height: `${4 + (i % 3) * 3}px` }}
                      />
                    ))}
                  </span>
                </div>
                <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-[9px] font-bold text-white/80">
                  {labels.me || '나'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 아래: 컨트롤 */}
      <div className="relative z-10 px-3 pb-4 pt-2 sm:px-5">
        {onHoldStart ? (
          <div className="mb-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
                onHoldStart();
              }}
              onPointerUp={(e) => { e.preventDefault(); onHoldEnd?.(); }}
              onPointerCancel={() => onHoldEnd?.()}
              onLostPointerCapture={() => onHoldEnd?.()}
              onContextMenu={(e) => e.preventDefault()}
              className="flex h-14 w-full touch-none select-none items-center justify-center gap-2 rounded-2xl bg-blue-600 text-[14px] font-black text-white shadow-lg transition active:scale-[0.99] active:bg-blue-700"
              data-testid="video-call-hold"
            >
              <Mic className="h-5 w-5" />
              {holdLabel}
              <span className="text-[11px] font-bold text-blue-100">· 손 떼면 바로 보내기</span>
            </button>
            <p className="mt-1 text-center text-[10px] leading-snug text-white/45">
              누르고 있는 동안은 숨 고르기로 끊기지 않아요. 길게 말할 때 쓰세요.
            </p>
          </div>
        ) : null}
        <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5 text-[10.5px]">
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-1 font-bold',
              micOn ? 'bg-white/12 text-white/85' : 'bg-rose-600/25 text-rose-200'
            )}
            data-testid="video-call-mic"
          >
            {micOn ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
            {micLabel}
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full px-2 py-1 font-bold',
              engine === 'gemini' ? 'bg-emerald-500/20 text-emerald-200' : 'bg-white/12 text-white/80'
            )}
            data-testid="video-call-tikitaka"
          >
            <Sparkles className="h-3 w-3" />
            {(labels.tikitaka || '티키타카 진행 중')}{turns > 0 ? ` · ${turns}턴` : ''}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2 py-1 font-bold text-white/80">
            {name}
          </span>
        </div>

        <div className="flex items-center justify-center gap-3">
          {onSendNow && (
            <button
              type="button"
              onClick={onSendNow}
              className={cn(
                'flex h-12 items-center gap-1.5 rounded-full px-4 text-[13px] font-black transition active:scale-95',
                canSend
                  ? 'bg-emerald-500 text-white shadow-lg hover:bg-emerald-400'
                  : 'bg-emerald-500/40 text-white/70'
              )}
              aria-label={sendLabel}
              data-testid="video-call-send-now"
            >
              <Send className="h-4 w-4" />
              {sendLabel}
            </button>
          )}
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/20"
              aria-label={soundOn ? (labels.soundOff || '소리 끄기') : (labels.soundOn || '소리 켜기')}
              data-testid="video-call-sound"
            >
              {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>
          )}
          <button
            type="button"
            onClick={onEnd}
            className="flex h-14 items-center gap-2 rounded-full bg-rose-600 px-6 text-[14px] font-black text-white shadow-lg transition hover:bg-rose-700 active:scale-95"
            data-testid="video-call-end"
          >
            <PhoneOff className="h-5 w-5" />
            {labels.end || '통화 종료'}
          </button>
        </div>
        {subtitle ? (
          <p className="mt-2 text-center text-[10.5px] leading-relaxed text-white/45">{subtitle}</p>
        ) : null}
      </div>
    </div>
  );
}
