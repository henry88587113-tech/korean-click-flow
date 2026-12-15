import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { syntheticLipSyncLevel } from '@/lib/lipSync';

/**
 * VoiceWaveBars — 실제 목소리 음량에 맞춰 출렁이는 작은 파형(4~5개 막대).
 *
 *  energyRef 는 lib/voiceTts.js 가 성우 음성의 AnalyserNode 파형으로 매 프레임 채워 주는 값(0~1)이다.
 *  그래서 막대는 CSS 로 똑같이 반복되는 애니메이션이 아니라, 지금 나오는 소리의 크기대로 움직인다.
 *  · 말할 때 실제 파형이 계속 0 이면(무음 장치·자동재생 잠금) 말소리 모양의 대체 파형으로 계속 움직인다.
 *  · 말하지 않을 때는 낮게 가라앉아 있어 자리만 지킨다.
 *
 *  비용 0원 — 브라우저 안에서만 계산한다.
 */
const WEIGHTS = [0.5, 0.82, 1, 0.82, 0.5];

export default function VoiceWaveBars({
  speaking = false,
  energyRef = null,
  bars = 5,
  height = 14,
  barWidth = 2.5,
  gap = 3,
  className,
  testId = 'voice-wave-bars',
}) {
  const barRefs = useRef([]);
  const speakingRef = useRef(speaking);
  const heightRef = useRef(height);

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);
  useEffect(() => {
    heightRef.current = height;
  }, [height]);

  useEffect(() => {
    let raf = 0;
    let current = 0;
    let last = performance.now();
    let quietMs = 0;

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const t = now / 1000;

      const raw = Math.min(1, Math.max(0, energyRef?.current || 0));
      if (raw > 0.05) quietMs = 0;
      else if (speakingRef.current) quietMs += dt * 1000;
      const useFallback = speakingRef.current && quietMs > 650;
      const target = speakingRef.current ? (useFallback ? syntheticLipSyncLevel(t) : raw) : 0;
      // 열 때 빠르게, 닫을 때 부드럽게 — 소리와 함께 숨 쉬는 느낌
      current += (target - current) * (target > current ? 0.5 : 0.22);

      const maxH = heightRef.current;
      barRefs.current.forEach((el, i) => {
        if (!el) return;
        const weight = WEIGHTS[i % WEIGHTS.length];
        const wobble = 0.62 + 0.38 * Math.sin(t * 8.6 + i * 1.9);
        el.style.height = `${(2 + current * weight * (maxH - 2) * (0.55 + 0.45 * wobble)).toFixed(2)}px`;
        el.style.opacity = String(current > 0.03 ? 0.6 + Math.min(0.4, current) : 0.35);
      });
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [energyRef]);

  return (
    <span
      className={cn('inline-flex shrink-0 items-end', className)}
      style={{ height, gap }}
      data-testid={testId}
      aria-hidden="true"
    >
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          ref={(el) => { barRefs.current[i] = el; }}
          style={{
            width: barWidth,
            height: 2 + (WEIGHTS[i % WEIGHTS.length] || 0.6) * (height - 4),
            borderRadius: 999,
            background: 'currentColor',
            opacity: 0.35,
            willChange: 'height, opacity',
          }}
        />
      ))}
    </span>
  );
}
