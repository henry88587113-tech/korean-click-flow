import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * KoreanTutorAvatar — AI 한국어 선생님 '하늘'의 사람 선생님 아바타 무대 (SVG)
 *
 *  · 사진 대신 직접 그린 캐릭터(SVG)를 쓴다. 어떤 기기에서도 깨지지 않고,
 *    입 모양·눈 깜빡임·호흡을 실시간으로 움직일 수 있다.
 *  · 말할 때: 입이 음성 에너지(energyRef)에 맞춰 벌어지고, 얼굴 뒤 빛이 번지며, 하단에 파형이 뜬다.
 *  · 들을 때: 테두리가 파란색으로 맥동한다.
 *  · 마우스를 올리면 아주 살짝 3D 로 기울어(parallax) 사람이 화면을 보는 느낌을 준다.
 */

const SKIN = '#f7d9be';
const SKIN_DARK = '#e9bd98';
const HAIR = '#2b2533';
const BLAZER = '#1d4ed8';
const BLAZER_DARK = '#1e3a8a';

export default function KoreanTutorAvatar({
  speaking = false,
  listening = false,
  thinking = false,
  energyRef: energyRefProp,
  className,
  name = '하늘 선생님',
  subtitle = '한국어 원어민 선생님 · 언제나 여기 있어요',
  topRight = null,
  compact = false,
}) {
  const localEnergyRef = useRef(0);
  const energyRef = energyRefProp || localEnergyRef;
  const speakingRef = useRef(speaking);
  const mouthRef = useRef(null);
  const glowRef = useRef(null);
  const stageRef = useRef(null);
  const [blink, setBlink] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  /* 눈 깜빡임 — 3~6초마다 아주 짧게 */
  useEffect(() => {
    let timer = 0;
    let off = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        setBlink(true);
        off = window.setTimeout(() => {
          setBlink(false);
          schedule();
        }, 130);
      }, 2800 + Math.random() * 3200);
    };
    schedule();
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(off);
    };
  }, []);

  /* 입 모양 + 얼굴 빛 — 말할 때 음성 에너지에 맞춰 벌어졌다 닫힌다. */
  useEffect(() => {
    let raf = 0;
    let current = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const target = speakingRef.current ? Math.min(1, Math.max(0, energyRef.current || 0)) : 0;
      current += (target - current) * (target > current ? 0.45 : 0.16);
      if (mouthRef.current) {
        mouthRef.current.setAttribute('ry', String(2.6 + current * 8.4));
        mouthRef.current.setAttribute('rx', String(9.5 - current * 1.2));
        mouthRef.current.style.opacity = String(0.55 + current * 0.45);
      }
      if (glowRef.current) {
        glowRef.current.style.opacity = String(0.22 + current * 0.5);
        glowRef.current.style.transform = `scale(${1 + current * 0.06})`;
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [energyRef]);

  const state = thinking ? 'thinking' : speaking ? 'speaking' : listening ? 'listening' : 'ready';
  const statusLabel = {
    thinking: '생각 중…',
    speaking: '말하는 중…',
    listening: '듣는 중…',
    ready: '준비됨',
  }[state];

  const handlePointer = (event) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: Math.max(-1, Math.min(1, px)) * 7, y: Math.max(-1, Math.min(1, py)) * -5 });
  };

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointer}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      className={cn('relative overflow-hidden rounded-3xl bg-slate-900', compact && 'rounded-2xl', className)}
      style={{ background: 'radial-gradient(120% 90% at 50% 8%, #1e3a8a 0%, #172554 55%, #0b1226 100%)' }}
      data-testid="korean-tutor-avatar"
      data-avatar-state={state}
    >
      {/* 무대 조명 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(52% 44% at 50% 32%, rgba(96,165,250,0.32) 0%, transparent 72%)' }}
      />

      <div
        className="absolute inset-0 flex items-center justify-center transition-transform duration-200 ease-out"
        style={{ transform: `perspective(900px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)` }}
      >
        <svg
          viewBox="0 0 320 380"
          className="h-full w-full"
          role="img"
          aria-label="AI 한국어 선생님 하늘 아바타"
        >
          <defs>
            <radialGradient id="ktFace" cx="42%" cy="34%" r="70%">
              <stop offset="0%" stopColor="#fff1e2" />
              <stop offset="60%" stopColor={SKIN} />
              <stop offset="100%" stopColor={SKIN_DARK} />
            </radialGradient>
            <linearGradient id="ktHair" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3a3346" />
              <stop offset="100%" stopColor={HAIR} />
            </linearGradient>
            <linearGradient id="ktBlazer" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#3b82f6" />
              <stop offset="100%" stopColor={BLAZER} />
            </linearGradient>
            <radialGradient id="ktShadow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(2,6,23,0.55)" />
              <stop offset="100%" stopColor="rgba(2,6,23,0)" />
            </radialGradient>
          </defs>

          {/* 바닥 그림자 */}
          <ellipse cx="160" cy="348" rx="96" ry="18" fill="url(#ktShadow)" />

          {/* 몸통 */}
          <g className="kt-breathe">
            <path d="M58 372c4-54 46-86 102-86s98 32 102 86z" fill="url(#ktBlazer)" />
            <path d="M138 292h44l-10 34-12 12-12-12z" fill="#f8fafc" />
            <path d="M160 300l-14 26 14 16 14-16z" fill={BLAZER_DARK} opacity="0.55" />
            <path d="M118 372c2-34 20-58 42-66l-8 66z" fill={BLAZER_DARK} opacity="0.45" />
            <path d="M202 372c-2-34-20-58-42-66l8 66z" fill={BLAZER_DARK} opacity="0.45" />
            {/* 목 */}
            <path d="M142 258h36v40c0 10-8 18-18 18s-18-8-18-18z" fill={SKIN_DARK} />
            <path d="M142 258h36v14c-12 8-24 8-36 0z" fill="#d9a880" opacity="0.55" />
          </g>

          {/* 머리 */}
          <g className="kt-head">
            {/* 귀 */}
            <ellipse cx="83" cy="176" rx="12" ry="18" fill={SKIN} />
            <ellipse cx="237" cy="176" rx="12" ry="18" fill={SKIN} />
            {/* 얼굴 — 턱을 좁혀 부드러운 인상 */}
            <path d="M160 94c42 0 74 31 74 78 0 33-13 61-33 76-11 9-26 15-41 15s-30-6-41-15c-20-15-33-43-33-76 0-47 32-78 74-78z" fill="url(#ktFace)" />
            {/* 앞머리 */}
            <path d="M84 168c-2-46 30-80 76-80s78 34 76 80c-8-18-18-30-30-36-16 12-40 18-70 16-22-2-40-6-52-16-8 8-14 20-16 36z" fill="url(#ktHair)" />
            {/* 옆머리 */}
            <path d="M84 166c-8 26-6 54 4 74-14-6-22-24-22-46 0-16 6-28 18-28z" fill="url(#ktHair)" />
            <path d="M236 166c8 26 6 54-4 74 14-6 22-24 22-46 0-16-6-28-18-28z" fill="url(#ktHair)" />

            {/* 눈썹 */}
            <path d="M112 158c10-7 24-7 34-1" stroke="#3b3345" strokeWidth="4.5" strokeLinecap="round" fill="none" />
            <path d="M174 157c10-6 24-6 34 1" stroke="#3b3345" strokeWidth="4.5" strokeLinecap="round" fill="none" />

            {/* 눈 — 깜빡이면 감긴다 */}
            {blink ? (
              <>
                <path d="M114 180c8 5 20 5 28 0" stroke="#2b2533" strokeWidth="3.4" strokeLinecap="round" fill="none" />
                <path d="M178 180c8 5 20 5 28 0" stroke="#2b2533" strokeWidth="3.4" strokeLinecap="round" fill="none" />
              </>
            ) : (
              <>
                <ellipse cx="128" cy="180" rx="8.5" ry="9.5" fill="#ffffff" />
                <ellipse cx="192" cy="180" rx="8.5" ry="9.5" fill="#ffffff" />
                <circle cx="129" cy="181" r="5.2" fill="#1f2937" />
                <circle cx="193" cy="181" r="5.2" fill="#1f2937" />
                <circle cx="127" cy="178.5" r="1.8" fill="#ffffff" />
                <circle cx="191" cy="178.5" r="1.8" fill="#ffffff" />
              </>
            )}

            {/* 코 */}
            <path d="M160 190c-3 8-6 12-2 15 3 2 6 2 9 0" stroke={SKIN_DARK} strokeWidth="3" strokeLinecap="round" fill="none" />

            {/* 볼 */}
            <ellipse cx="112" cy="206" rx="13" ry="8" fill="#fca5a5" opacity="0.35" />
            <ellipse cx="208" cy="206" rx="13" ry="8" fill="#fca5a5" opacity="0.35" />

            {/* 입 — 말할 때 벌어진다 */}
            <path d="M150 219c6 4 14 4 20 0" stroke="#a2536a" strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.55" />
            <ellipse ref={mouthRef} cx="160" cy="221" rx="9.5" ry="2.6" fill="#9f1239" opacity="0.85" />
          </g>

          {/* 헤드셋 — 통화 모드 느낌 */}
          <path d="M84 172c-6-56 28-92 76-92s82 36 76 92" stroke="#0f172a" strokeWidth="9" fill="none" strokeLinecap="round" />
          <path d="M84 172c-6-56 28-92 76-92s82 36 76 92" stroke="#38bdf8" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.55" />
          <rect x="72" y="164" width="18" height="30" rx="8" fill="#0f172a" />
          <rect x="230" y="164" width="18" height="30" rx="8" fill="#0f172a" />
          <path d="M240 190c10 10 6 26-8 32" stroke="#0f172a" strokeWidth="5" fill="none" strokeLinecap="round" />
          <ellipse cx="228" cy="226" rx="8" ry="6" fill="#0f172a" />
          <ellipse cx="228" cy="225" rx="4" ry="3" fill="#38bdf8" opacity="0.8" />

          {/* 말할 때 번지는 빛 */}
          <circle
            ref={glowRef}
            cx="160"
            cy="180"
            r="96"
            fill="url(#ktGlow)"
            style={{ opacity: 0.22, transformOrigin: '160px 180px', mixBlendMode: 'screen', transition: 'transform 120ms linear' }}
          />
          <defs>
            <radialGradient id="ktGlow">
              <stop offset="0%" stopColor="rgba(96,165,250,0.55)" />
              <stop offset="60%" stopColor="rgba(96,165,250,0.16)" />
              <stop offset="100%" stopColor="rgba(96,165,250,0)" />
            </radialGradient>
          </defs>
        </svg>
      </div>

      {/* 들을 때 테두리 맥동 */}
      {listening && (
        <div
          className="kt-listen-ring pointer-events-none absolute inset-0 rounded-3xl"
          style={{ boxShadow: 'inset 0 0 0 2px #38bdf8, inset 0 0 28px rgba(56,189,248,0.35)' }}
        />
      )}

      {/* 상태 배지 */}
      <div className="absolute left-3 top-3 flex items-center gap-1.5">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md transition-colors',
            state === 'speaking' && 'bg-emerald-400/25 text-emerald-100',
            state === 'listening' && 'bg-sky-400/25 text-sky-100',
            state === 'thinking' && 'bg-amber-300/25 text-amber-100',
            state === 'ready' && 'bg-white/12 text-white/80',
          )}
          data-testid="korean-tutor-status"
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              state === 'speaking' && 'animate-pulse bg-emerald-300',
              state === 'listening' && 'animate-pulse bg-sky-300',
              state === 'thinking' && 'animate-ping bg-amber-300',
              state === 'ready' && 'bg-emerald-300/80',
            )}
          />
          {statusLabel}
        </span>
        <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-medium text-white/60 backdrop-blur-md">LIVE AI</span>
      </div>

      {topRight && <div className="absolute right-3 top-3">{topRight}</div>}

      {/* 이름표 */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent px-4 pb-3 pt-10">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-bold text-white">
            {name}
            <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-200">원어민 선생님</span>
          </p>
          <p className="truncate text-[10px] text-white/65">{subtitle}</p>
        </div>
        {speaking ? (
          <span className="flex h-5 items-end gap-[2px]" data-testid="korean-tutor-wave" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="kt-bar w-[2px] rounded-full bg-emerald-300/90"
                style={{ animationDelay: `${i * 0.12}s`, height: `${6 + (i % 3) * 4}px` }}
              />
            ))}
          </span>
        ) : (
          <span className="rounded-full bg-white/12 px-2 py-0.5 text-[10px] font-medium text-white/75">
            {state === 'listening' ? 'Listening' : state === 'thinking' ? 'Thinking' : 'Ready'}
          </span>
        )}
      </div>

      <style>{`
        @keyframes ktBreathe { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-2.5px); } }
        @keyframes ktHeadSway { 0%,100% { transform: rotate(-0.6deg); } 50% { transform: rotate(0.6deg); } }
        @keyframes ktBar { 0%,100% { transform: scaleY(0.5); } 50% { transform: scaleY(1.5); } }
        @keyframes ktRing { 0%,100% { box-shadow: inset 0 0 0 2px #38bdf8, inset 0 0 22px rgba(56,189,248,0.25); } 50% { box-shadow: inset 0 0 0 3px #7dd3fc, inset 0 0 34px rgba(56,189,248,0.55); } }
        .kt-breathe { animation: ktBreathe 4.6s ease-in-out infinite; }
        .kt-head { animation: ktHeadSway 6.2s ease-in-out infinite; transform-origin: 160px 250px; }
        .kt-bar { animation: ktBar 0.72s ease-in-out infinite; transform-origin: bottom; }
        .kt-listen-ring { animation: ktRing 1.5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .kt-breathe, .kt-head, .kt-bar, .kt-listen-ring { animation: none; }
        }
      `}</style>
    </div>
  );
}
