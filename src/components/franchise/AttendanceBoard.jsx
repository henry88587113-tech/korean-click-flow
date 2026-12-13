import React from 'react';
import { Check, Clock, X } from 'lucide-react';
import { ATTENDANCE_STATUS } from '@/lib/franchise/constants';
import { statusOf, studentAttendanceRate } from '@/lib/franchise/stats';

const BTN = {
  present: { icon: Check, tone: 'bg-emerald-500 text-white border-emerald-500', idle: 'text-emerald-600 border-emerald-200 hover:bg-emerald-50' },
  late: { icon: Clock, tone: 'bg-amber-400 text-white border-amber-400', idle: 'text-amber-600 border-amber-200 hover:bg-amber-50' },
  absent: { icon: X, tone: 'bg-rose-500 text-white border-rose-500', idle: 'text-rose-500 border-rose-200 hover:bg-rose-50' },
};

/**
 * AttendanceBoard — 학생별 출석 체크 표
 */
export default function AttendanceBoard({ students, attendance, date, onMark, busyId }) {
  if (!students.length) {
    return <p className="py-8 text-center text-sm text-slate-400">등록된 학생이 없습니다.</p>;
  }
  return (
    <ul className="divide-y divide-slate-100">
      {students.map((s) => {
        const status = statusOf(attendance, s.id, date);
        const rate = studentAttendanceRate(attendance, s.id);
        return (
          <li key={s.id} className="flex items-center gap-2 py-2.5">
            <span className="text-lg leading-none">{s.country_flag || '🌍'}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-slate-800">{s.name}</p>
              <p className="truncate text-[11.5px] text-slate-400">
                {s.class_name} · {s.level}
                {rate != null && <> · 출석률 {rate}%</>}
              </p>
            </div>
            <div className="flex shrink-0 gap-1">
              {Object.keys(BTN).map((st) => {
                const B = BTN[st];
                const active = status === st;
                const Icon = B.icon;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={busyId === s.id}
                    onClick={() => onMark(s, st)}
                    aria-pressed={active}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11.5px] font-bold transition ${
                      active ? B.tone : `bg-white ${B.idle}`
                    } ${busyId === s.id ? 'opacity-50' : ''}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {ATTENDANCE_STATUS[st].label}
                  </button>
                );
              })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
