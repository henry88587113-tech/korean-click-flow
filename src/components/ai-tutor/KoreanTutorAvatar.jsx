import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { syntheticLipSyncLevel } from '@/lib/lipSync';

/**
 * KoreanTutorAvatar — AI 한국어 선생님 '하늘'의 무대.
 *
 *  · 기본은 실사 사진(public/avatars/tutor-haneul-portrait.jpg) — 단아한 한국인 여성 선생님.
 *    사진은 표정이 자연스럽고 잘리지 않도록 object-cover object-top 으로 채운다.
 *  · 사진을 못 불러오면(오프라인·차단) 같은 자리에 직접 그린 SVG 얼굴로 자동 대체한다.
 *  · 말할 때: 얼굴 뒤 빛이 번지고 하단에 파형이 뜬다. 들을 때: 테두리가 파란색으로 맥동한다.
 *  · 마우스를 올리면 아주 살짝 3D 로 기울어(parallax) 사람이 화면을 보는 느낌을 준다.
 */

const PHOTO_SRC = `${import.meta.env.BASE_URL}avatars/tutor-haneul-portrait.jpg`;
/** 사진 원본 크기 — 입·눈 오버레이 위치를 정확히 얹기 위한 기준 */
const IMG_W = 760;
const IMG_H = 836;
/** 사진 안에서의 입 위치 (비율) */
const MOUTH = { x: 0.468, y: 0.566 };
/** 사진 안에서의 눈 위치 (비율) — 깜박임 오버레이용 */
const EYES = [{ x: 0.415, y: 0.388 }, { x: 0.593, y: 0.388 }];

function nextBlinkDelay() {
  return 2200 + Math.random() * 3600;
}

const SKIN = '#f7d9be';
const SKIN_DARK = '#e9bd98';
const HAIR = '#2b2533';
const BLAZER = '#1d4ed8';
const BLAZER_DARK = '#1e3a8a';

/** 사진 로드 실패 시 쓰는 도형 얼굴 (기존 SVG 아바타 보존) */
function SvgTutorFace({ mouthRef, glowRef }) {
  return (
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
      <g>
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
      <g>
        {/* 귀 */}
        <ellipse cx="83" cy="176" rx="12" ry="18" fill={SKIN} />
        <ellipse cx="237" cy="176" rx="12" ry="18" fill={SKIN} />
        {/* 얼굴 */}
        <path d="M160 94c42 0 74 31 74 78 0 33-13 61-33 76-11 9-26 15-41 15s-30-6-41-15c-20-15-33-43-33-76 0-47 32-78 74-78z" fill="url(#ktFace)" />
        {/* 앞머리 */}
        <path d="M84 168c-2-46 30-80 76-80s78 34 76 80c-8-18-18-30-30-36-16 12-40 18-70 16-22-2-40-6-52-16-8 8-14 20-16 36z" fill="url(#ktHair)" />
        {/* 옆머리 */}
        <path d="M84 166c-8 26-6 54 4 74-14-6-22-24-22-46 0-16 6-28 18-28z" fill="url(#ktHair)" />
        <path d="M236 166c8 26 6 54-4 74 14-6 22-24 22-46 0-16-6-28-18-28z" fill="url(#ktHair)" />

        {/* 눈썹 */}
        <path d="M112 158c10-7 24-7 34-1" stroke="#3b3345" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <path d="M174 157c10-6 24-6 34 1" stroke="#3b3345" strokeWidth="4.5" strokeLinecap="round" fill="none" />

        {/* 눈 */}
        <ellipse cx="128" cy="180" rx="8.5" ry="9.5" fill="#ffffff" />
        <ellipse cx="192" cy="180" rx="8.5" ry="9.5" fill="#ffffff" />
        <circle cx="129" cy="181" r="5.2" fill="#1f2937" />
        <circle cx="193" cy="181" r="5.2" fill="#1f2937" />
        <circle cx="127" cy="178.5" r="1.8" fill="#ffffff" />
        <circle cx="191" cy="178.5" r="1.8" fill="#ffffff" />

        {/* 코 */}
        <path d="M160 190c-3 8-6 12-2 15 3 2 6 2 9 0" stroke={SKIN_DARK} strokeWidth="3" strokeLinecap="round" fill="none" />

        {/* 볼 */}
        <ellipse cx="112" cy="206" rx="13" ry="8" fill="#fca5a5" opacity="0.35" />
        <ellipse cx="208" cy="206" rx="13" ry="8" fill="#fca5a5" opacity="0.35" />

        {/* 입 */}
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
  );
}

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
  minimal = false,
}) {
  const localEnergyRef = useRef(0);
  const energyRef = energyRefProp || localEnergyRef;
  const speakingRef = useRef(speaking);
  const listeningRef = useRef(listening);
  const mouthRef = useRef(null);
  const glowRef = useRef(null);
  const stageRef = useRef(null);
  const faceRef = useRef(null);
  const photoMouthRef = useRef(null);
  const photoLipRef = useRef(null);
  const lidRefs = useRef([null, null]);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [photoFailed, setPhotoFailed] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0, left: 0, top: 0 });

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  useEffect(() => {
    listeningRef.current = listening;
  }, [listening]);

  /* 사진이 잘려도 입·눈 위치가 맞도록 표시 영역을 계산한다 */
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (!cw || !ch) return;
      const scale = Math.max(cw / IMG_W, ch / IMG_H);
      const w = IMG_W * scale;
      const h = IMG_H * scale;
      const idealTop = ch * 0.56 - MOUTH.y * h; // 입이 아래쪽 이름표에 가리지 않게
      const top = Math.max(ch - h, Math.min(0, idealTop));
      setBox({ w, h, left: (cw - w) / 2, top });
    };
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro) ro.observe(el);
    else window.addEventListener('resize', measure);
    return () => {
      if (ro) ro.disconnect();
      else window.removeEventListener('resize', measure);
    };
  }, [photoFailed, compact]);

  /* 입·눈·호흡 — 한 프레임 루프에서 모두 처리 (실제 음성 파형 → 입 벌림) */
  useEffect(() => {
    let raf = 0;
    let current = 0;
    let lid = 0;
    let blinkAt = performance.now() + nextBlinkDelay();
    let blinkStart = 0;
    let last = performance.now();
    let quietMs = 0; // 실제 음성이 0으로만 들어오는 환경(무음 기기·미리듣기 차단) 감지용
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const t = now / 1000;
      const rawEnergy = Math.min(1, Math.max(0, energyRef.current || 0));
      if (rawEnergy > 0.05) quietMs = 0;
      else if (speakingRef.current) quietMs += dt * 1000;
      // 실제 파형이 계속 0 이면(무음 장치·오디오 잠금) 말소리 대체 파형으로 입을 계속 움직인다
      const useFallback = speakingRef.current && quietMs > 650;
      const target = speakingRef.current ? (useFallback ? syntheticLipSyncLevel(t) : rawEnergy) : 0;
      current += (target - current) * (target > current ? 0.5 : 0.22);
      const open = current;

      if (mouthRef.current) { // SVG 대체 아바타의 입
        mouthRef.current.setAttribute('ry', String(2.6 + open * 8.4));
        mouthRef.current.setAttribute('rx', String(9.5 - open * 1.2));
        mouthRef.current.style.opacity = String(0.55 + open * 0.45);
      }
      if (photoMouthRef.current) { // 사진 위 입 모양
        photoMouthRef.current.style.transform =
          `translate(-50%, -50%) scale(${1 + open * 0.3}, ${0.45 + open * 1.7})`;
        photoMouthRef.current.style.opacity = String(Math.min(0.9, open * 0.7));
        // QA 확인용: 지금 입 모양이 실제 음성 파형인지(analyser) 대체 파형인지(fallback)
        photoMouthRef.current.dataset.lip = useFallback ? 'fallback' : rawEnergy > 0.05 ? 'analyser' : 'silent';
      }
      if (photoLipRef.current) {
        photoLipRef.current.style.transform = `translate(-50%, ${open * 44}%) scaleX(${1 + open * 0.14})`;
        photoLipRef.current.style.opacity = String(0.16 + open * 0.45);
      }
      if (glowRef.current) {
        glowRef.current.style.opacity = String(0.22 + open * 0.5);
        glowRef.current.style.transform = `scale(${1 + open * 0.06})`;
      }

      /* 눈 깜박임 */
      if (blinkStart === 0 && now >= blinkAt) blinkStart = now;
      if (blinkStart > 0) {
        const p = (now - blinkStart) / 150;
        if (p >= 1) { blinkStart = 0; lid = 0; blinkAt = now + nextBlinkDelay(); }
        else lid = p < 0.5 ? p * 2 : (1 - p) * 2;
      }
      lidRefs.current.forEach((el) => {
        if (!el) return;
        el.style.opacity = String(lid * 0.85);
        el.style.transform = `translate(-50%, -50%) scaleY(${0.15 + lid * 0.85})`;
      });

      /* 고개 — 호흡 + 들을 때 끄덕임 + 말할 때 미세한 움직임 */
      if (faceRef.current) {
        const breath = Math.sin(t * 1.15) * 1.6;
        const nod = listeningRef.current ? Math.sin(t * 3.4) * 1.1 : 0;
        const talk = open * Math.sin(t * 7.2) * 0.9;
        faceRef.current.style.transform =
          `translateY(${breath + nod + talk}px) scale(${1 + Math.sin(t * 1.15) * 0.002})`;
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
    setTilt({ x: Math.max(-1, Math.min(1, px)) * 5, y: Math.max(-1, Math.min(1, py)) * -4 });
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
      <div
        className="absolute inset-0 transition-transform duration-200 ease-out"
        style={{ transform: `perspective(900px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg)` }}
      >
        {photoFailed ? (
          <SvgTutorFace mouthRef={mouthRef} glowRef={glowRef} />
        ) : (
          box.w > 0 && (
            <div className="absolute" style={{ width: box.w, height: box.h, left: box.left, top: box.top }}>
              <div ref={faceRef} className="h-full w-full will-change-transform" style={{ transformOrigin: '50% 62%' }}>
                <img
                  src={PHOTO_SRC}
                  alt="AI 한국어 선생님 하늘"
                  className="h-full w-full select-none object-cover"
                  draggable="false"
                  onError={() => setPhotoFailed(true)}
                  data-testid="korean-tutor-photo"
                />

                {/* 눈꺼풀 — 깜박임 */}
                {EYES.map((eye, i) => (
                  <span
                    key={i}
                    ref={(el) => { lidRefs.current[i] = el; }}
                    className="pointer-events-none absolute"
                    style={{
                      left: `${eye.x * 100}%`,
                      top: `${eye.y * 100}%`,
                      width: '4.6%',
                      height: '2%',
                      borderRadius: '999px',
                      background: 'linear-gradient(to bottom, rgba(38,26,22,0.85) 0%, rgba(60,42,34,0.32) 100%)',
                      filter: 'blur(0.7px)',
                      transform: 'translate(-50%, -50%) scaleY(0.15)',
                      opacity: 0,
                      willChange: 'transform, opacity',
                    }}
                    aria-hidden="true"
                  />
                ))}

                {/* 입 — 실제 음성 파형에 맞춰 열린다 */}
                <div
                  ref={photoMouthRef}
                  className="pointer-events-none absolute rounded-full"
                  data-testid="korean-tutor-mouth"
                  style={{
                    left: `${MOUTH.x * 100}%`,
                    top: `${MOUTH.y * 100}%`,
                    width: '10%',
                    height: '5.4%',
                    transform: 'translate(-50%, -50%) scale(1, 0.45)',
                    background:
                      'radial-gradient(ellipse at 50% 42%, rgba(58,14,22,0.95) 0%, rgba(96,32,42,0.7) 52%, rgba(120,50,55,0.18) 88%, transparent 100%)',
                    boxShadow: '0 0 10px rgba(0,0,0,0.2)',
                    filter: 'blur(1.6px)',
                    opacity: 0,
                    willChange: 'transform, opacity',
                  }}
                />
                <div
                  ref={photoLipRef}
                  className="pointer-events-none absolute rounded-full"
                  aria-hidden="true"
                  style={{
                    left: `${MOUTH.x * 100}%`,
                    top: `${MOUTH.y * 100 + 2.3}%`,
                    width: '7%',
                    height: '2.4%',
                    transform: 'translate(-50%, 0)',
                    background: 'radial-gradient(ellipse at 50% 30%, rgba(255,238,234,0.8) 0%, rgba(240,150,150,0.32) 60%, transparent 100%)',
                    filter: 'blur(1.5px)',
                    opacity: 0.16,
                    willChange: 'transform, opacity',
                  }}
                />
              </div>
            </div>
          )
        )}

        {/* 무대 조명 — 사진 위에 은은하게 (얼굴은 가리지 않게) */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(60% 46% at 50% 30%, rgba(96,165,250,0.16) 0%, transparent 70%)' }}
        />
      </div>

      {/* 들을 때 테두리 맥동 */}
      {listening && (
        <div
          className="kt-listen-ring pointer-events-none absolute inset-0 rounded-3xl"
          style={{ boxShadow: 'inset 0 0 0 2px #38bdf8, inset 0 0 28px rgba(56,189,248,0.35)' }}
        />
      )}

      {/* 상태 배지 */}
      {!minimal && (
      <>
      <div className="absolute left-3 top-3 flex items-center gap-1.5">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold backdrop-blur-md transition-colors',
            state === 'speaking' && 'bg-emerald-500/85 text-white',
            state === 'listening' && 'bg-sky-500/85 text-white',
            state === 'thinking' && 'bg-amber-400/90 text-amber-950',
            state === 'ready' && 'bg-black/45 text-white/85',
          )}
          data-testid="korean-tutor-status"
        >
          <span
            className={cn(
              'h-1.5 w-1.5 rounded-full',
              state === 'speaking' && 'animate-pulse bg-white',
              state === 'listening' && 'animate-pulse bg-white',
              state === 'thinking' && 'animate-ping bg-amber-800',
              state === 'ready' && 'bg-emerald-300',
            )}
          />
          {statusLabel}
        </span>
        <span className="rounded-full bg-black/40 px-2 py-0.5 text-[10px] font-medium text-white/75 backdrop-blur-md">LIVE AI</span>
      </div>

      {topRight && <div className="absolute right-3 top-3">{topRight}</div>}

      {/* 이름표 */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent px-4 pb-3 pt-12">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-bold text-white">
            {name}
            <span className="rounded-full bg-emerald-400/25 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-100">
              원어민 선생님
            </span>
          </p>
          <p className="truncate text-[10px] text-white/70">{subtitle}</p>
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
          <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-medium text-white/80">
            {state === 'listening' ? 'Listening' : state === 'thinking' ? 'Thinking' : 'Ready'}
          </span>
        )}
      </div>
      </>
      )}

      <style>{`
        @keyframes ktBar { 0%,100% { transform: scaleY(0.5); } 50% { transform: scaleY(1.5); } }
        @keyframes ktRing { 0%,100% { box-shadow: inset 0 0 0 2px #38bdf8, inset 0 0 22px rgba(56,189,248,0.25); } 50% { box-shadow: inset 0 0 0 3px #7dd3fc, inset 0 0 34px rgba(56,189,248,0.55); } }
        .kt-bar { animation: ktBar 0.72s ease-in-out infinite; transform-origin: bottom; }
        .kt-listen-ring { animation: ktRing 1.5s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .kt-bar, .kt-listen-ring { animation: none; }
        }
      `}</style>
    </div>
  );
}
