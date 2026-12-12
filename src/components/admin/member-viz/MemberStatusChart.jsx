import React from "react";
import { ratioPct } from "@/lib/memberVisualizationStats";

/**
 * 회원 구분 도넛 차트(유료·무료·만료) — 순수 SVG 구현.
 * - premium_status 값을 그대로 재사용. 새 회원 상태를 만들지 않는다.
 * - 회원 수 0인 항목도 범례에 표시되며 차트 오류가 발생하지 않는다(0인 호는 그려지지 않음).
 * - 전체 회원이 0명이면 빈 차트 대신 안내 문구를 표시.
 * - 외부 차트 라이브러리(ResizeObserver 등) 의존 없이 모바일에서 안정 동작.
 */
const RADIUS = 70;
const STROKE = 22;
const SIZE = (RADIUS + STROKE) * 2;
const CIRC = 2 * Math.PI * RADIUS;

export default function MemberStatusChart({ breakdown = [], total = 0 }) {
  if (!total || total === 0) {
    return (
      <div className="flex h-[220px] items-center justify-center rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-400">
        표시할 회원 데이터가 없습니다.
      </div>
    );
  }

  let cumulative = 0;
  const segments = breakdown.map((b) => {
    const fraction = total > 0 ? b.count / total : 0;
    const dash = fraction * CIRC;
    const seg = {
      key: b.key,
      color: b.color,
      dash,
      offset: -cumulative * CIRC,
    };
    cumulative += fraction;
    return seg;
  });

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="mb-3 text-sm font-semibold text-slate-700">회원 구분 분포</p>
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
        <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
          <svg
            width={SIZE}
            height={SIZE}
            viewBox={`0 0 ${SIZE} ${SIZE}`}
            role="img"
            aria-label="회원 구분 도넛 차트"
          >
            <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
              <circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth={STROKE}
              />
              {segments.map((s) =>
                s.dash > 0 ? (
                  <circle
                    key={s.key}
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke={s.color}
                    strokeWidth={STROKE}
                    strokeDasharray={`${s.dash} ${CIRC - s.dash}`}
                    strokeDashoffset={s.offset}
                  />
                ) : null
              )}
            </g>
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-xl font-bold leading-none text-slate-800">{total}</span>
            <span className="mt-0.5 text-[10px] text-slate-400">명</span>
          </div>
        </div>
        <ul className="w-full flex-1 space-y-2">
          {breakdown.map((b) => (
            <li
              key={b.key}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className="flex items-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-sm"
                  style={{ background: b.color }}
                />
                <span className="text-slate-600">{b.label}</span>
              </span>
              <span className="text-slate-500">
                {b.count}명{" "}
                <span className="text-[11px] text-slate-400">({ratioPct(b.ratio)})</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}