import React from 'react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Area, AreaChart,
} from 'recharts';

/**
 * GrowthChart — 주차별 평균 점수(선) 또는 학습시간(영역) 그래프
 */
function ChartTooltip({ active, payload, label, unit }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-700">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="mt-0.5" style={{ color: p.color }}>
          {p.name}: <b>{p.value}{unit || ''}</b>
        </p>
      ))}
    </div>
  );
}

export default function GrowthChart({ series, dataKey = 'avg', name = '평균 점수', unit = '점', height = 220, area = false, color = '#2563eb' }) {
  if (!series || !series.length) {
    return (
      <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
        <p className="text-sm text-slate-400">아직 학습 기록이 없습니다.</p>
      </div>
    );
  }
  const common = (
    <>
      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
      <XAxis dataKey="label" tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
      <YAxis
        tick={{ fontSize: 11, fill: '#94a3b8' }}
        tickLine={false}
        axisLine={false}
        width={38}
        domain={dataKey === 'avg' || dataKey === 'score' ? [0, 100] : ['auto', 'auto']}
      />
      <Tooltip content={<ChartTooltip unit={unit} />} />
    </>
  );
  return (
    <ResponsiveContainer width="100%" height={height}>
      {area ? (
        <AreaChart data={series} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
          {common}
          <Area type="monotone" dataKey={dataKey} name={name} stroke={color} fill={color} fillOpacity={0.12} strokeWidth={2.5} />
        </AreaChart>
      ) : (
        <LineChart data={series} margin={{ top: 8, right: 10, left: -18, bottom: 0 }}>
          {common}
          <Line type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2.5} dot={{ r: 3, fill: color }} activeDot={{ r: 5 }} />
        </LineChart>
      )}
    </ResponsiveContainer>
  );
}
