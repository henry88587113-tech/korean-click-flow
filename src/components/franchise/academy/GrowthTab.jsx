import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Clock, TrendingUp, Users } from 'lucide-react';
import GrowthChart from '@/components/franchise/GrowthChart';
import { EmptyState, KpiCard, Pill, SectionCard } from '@/components/franchise/ui';
import { LEVEL_TONE } from '@/lib/franchise/constants';
import { attendanceOf, attendanceRate, levelAverages, studentSeries, studentsOf, topImprovers, weeklySeries } from '@/lib/franchise/stats';

/**
 * GrowthTab — 학습 효과 상승 그래프 (원장 고충 4)
 * 학부모 상담 때 그대로 보여 줄 수 있는 주차별 성장 자료.
 */
export default function GrowthTab({ academy, data }) {
  const students = studentsOf(data.students || [], academy.code);
  const learning = data.learning || [];
  const [metric, setMetric] = useState('avg');
  const [studentId, setStudentId] = useState('');

  const series = useMemo(() => weeklySeries(learning, academy.code), [learning, academy.code]);
  const levels = useMemo(() => levelAverages(learning, data.students || [], academy.code), [learning, data.students, academy.code]);
  const improvers = useMemo(() => topImprovers(learning, data.students || [], academy.code, 5), [learning, data.students, academy.code]);
  const attendance = attendanceRate(attendanceOf(data.attendance || [], academy.code, students.map((s) => s.id)));

  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  const delta = last && prev ? Math.round((last.avg - prev.avg) * 10) / 10 : null;
  const learners = new Set(learning.filter((r) => r.academy_code === academy.code && r.week === last?.week).map((r) => r.student_id)).size;

  const selected = students.find((s) => s.id === studentId);
  const selectedSeries = selected ? studentSeries(learning, selected.id) : [];
  const selectedDelta = selectedSeries.length >= 2
    ? selectedSeries[selectedSeries.length - 1].score - selectedSeries[0].score
    : null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="이번 주 평균 점수" value={last ? `${last.avg}점` : '-'} hint={delta == null ? '지난주 기록 없음' : `지난주 대비 ${delta > 0 ? '+' : ''}${delta}점`} icon={TrendingUp} tone="blue" />
        <KpiCard label="학습 참여 학생" value={`${learners}명`} hint={`전체 ${students.length}명`} icon={Users} tone="indigo" />
        <KpiCard label="주 평균 학습시간" value={last ? `${last.minutes}분` : '-'} hint={last ? `평균 ${last.plays}판` : ''} icon={Clock} tone="emerald" />
        <KpiCard label="출석률" value={attendance == null ? '-' : `${attendance}%`} hint="학습과 함께 보세요" tone="amber" />
      </div>

      <SectionCard
        title="주차별 학습 성장"
        desc="학부모 상담 자료로 그대로 보여 줄 수 있습니다."
        right={
          <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5">
            {[{ id: 'avg', label: '평균 점수' }, { id: 'minutes', label: '학습 시간' }].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`rounded-md px-2 py-1 text-[11.5px] font-semibold ${metric === m.id ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500'}`}
              >
                {m.label}
              </button>
            ))}
          </div>
        }
      >
        {series.length ? (
          <>
            <GrowthChart
              series={series}
              dataKey={metric}
              name={metric === 'avg' ? '평균 점수' : '학습 시간'}
              unit={metric === 'avg' ? '점' : '분'}
              area={metric === 'minutes'}
              color={metric === 'avg' ? '#2563eb' : '#10b981'}
            />
            <div className="mt-2 flex items-center justify-between text-[11.5px] text-slate-400">
              <span>{series[0].label} 시작</span>
              {delta != null && (
                <span className={`inline-flex items-center gap-0.5 font-semibold ${delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {delta >= 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
                  지난주 대비 {delta > 0 ? '+' : ''}{delta}점
                </span>
              )}
              <span>{last.label} 이번 주</span>
            </div>
          </>
        ) : (
          <EmptyState icon={TrendingUp} title="학습 기록이 아직 없습니다" desc="학생이 게임을 한 판 마치면 주차별 기록이 쌓입니다." />
        )}
      </SectionCard>

      <div className="grid gap-3 lg:grid-cols-2">
        <SectionCard title="급수별 평균" desc="이번 주 기준">
          {levels.length ? (
            <ul className="space-y-2">
              {levels.map((l) => (
                <li key={l.level} className="flex items-center gap-2">
                  <Pill tone={LEVEL_TONE[l.level]} className="w-14 justify-center">{l.level}</Pill>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${l.avg}%` }} />
                  </div>
                  <span className="w-14 text-right text-[12px] font-bold text-slate-700">{l.avg}점</span>
                  <span className="w-10 text-right text-[11px] text-slate-400">{l.students}명</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-[12.5px] text-slate-400">기록이 없습니다.</p>
          )}
        </SectionCard>

        <SectionCard title="성장폭 큰 학생" desc="첫 주 대비 이번 주">
          {improvers.length ? (
            <ul className="divide-y divide-slate-100">
              {improvers.map((r, i) => (
                <li key={r.student.id} className="flex items-center gap-2 py-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-500">{i + 1}</span>
                  <span>{r.student.country_flag}</span>
                  <button type="button" onClick={() => setStudentId(r.student.id)} className="min-w-0 flex-1 truncate text-left text-[12.5px] font-semibold text-slate-700 hover:text-blue-600">
                    {r.student.name}
                  </button>
                  <span className="text-[11px] text-slate-400">{r.first}→{r.last}</span>
                  <span className={`text-[12px] font-bold ${r.delta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {r.delta > 0 ? '+' : ''}{r.delta}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-center text-[12.5px] text-slate-400">2주 이상 기록이 쌓이면 표시됩니다.</p>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="학생 한 명 자세히"
        desc="그래프를 학부모께 보여 주며 이야기해 보세요."
        right={
          <select
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[12px] font-semibold text-slate-600"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            aria-label="학생 선택"
          >
            <option value="">학생 선택</option>
            {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        }
      >
        {selected ? (
          <div className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <GrowthChart series={selectedSeries.map((p) => ({ ...p, avg: p.score }))} dataKey="avg" name="점수" unit="점" height={190} />
            </div>
            <div className="space-y-2 rounded-xl bg-slate-50 p-3 text-[12px] text-slate-600">
              <p className="flex items-center gap-1.5 font-bold text-slate-800">{selected.country_flag} {selected.name}</p>
              <p>{selected.level} · {selected.class_name || '-'}</p>
              <p>첫 주 <b>{selectedSeries[0]?.score ?? '-'}</b>점 → 이번 주 <b>{selectedSeries[selectedSeries.length - 1]?.score ?? '-'}</b>점</p>
              {selectedDelta != null && (
                <p className={`font-bold ${selectedDelta >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {selectedDelta > 0 ? '+' : ''}{selectedDelta}점 성장
                </p>
              )}
              <p className="text-[11px] leading-relaxed text-slate-400">게임별 점수를 주 단위로 평균한 값입니다.</p>
            </div>
          </div>
        ) : (
          <p className="py-6 text-center text-[12.5px] text-slate-400">학생을 선택하면 주차별 점수가 나옵니다.</p>
        )}
      </SectionCard>
    </div>
  );
}
