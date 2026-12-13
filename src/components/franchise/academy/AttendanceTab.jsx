import React, { useMemo, useState } from 'react';
import { CalendarCheck, CheckCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import AttendanceBoard from '@/components/franchise/AttendanceBoard';
import { KpiCard, SectionCard, Pill } from '@/components/franchise/ui';
import { saveRow, saveRows, todayIso, uid } from '@/lib/franchise/store';
import { attendanceOf, attendanceRate, attendanceSummary, studentsOf } from '@/lib/franchise/stats';

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

function shiftDate(iso, delta) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function labelOf(iso) {
  const d = new Date(`${iso}T12:00:00`);
  return `${d.getMonth() + 1}/${d.getDate()}(${WEEKDAY[d.getDay()]})`;
}

/**
 * AttendanceTab — 출석 관리 (원장 고충 2)
 * 날짜를 고르고 학생별 출석/지각/결석을 누르면 즉시 저장된다.
 */
export default function AttendanceTab({ academy, data, reload }) {
  const students = studentsOf(data.students || [], academy.code);
  const attendance = data.attendance || [];
  const [date, setDate] = useState(todayIso());
  const [busyId, setBusyId] = useState('');
  const [bulk, setBulk] = useState(false);

  const rows = useMemo(() => attendanceOf(attendance, academy.code, students.map((s) => s.id)), [attendance, academy.code, students]);
  const dayRows = useMemo(() => rows.filter((r) => r.date === date), [rows, date]);
  const summary = attendanceSummary(dayRows);
  const rate = attendanceRate(dayRows);
  const overall = attendanceRate(rows);

  const quickDates = useMemo(() => {
    const today = todayIso();
    const list = [];
    for (let i = 0; i < 7; i += 1) list.push(shiftDate(today, -i));
    return list;
  }, []);

  const mark = async (student, status) => {
    const existing = dayRows.find((r) => r.student_id === student.id);
    setBusyId(student.id);
    try {
      await saveRow('attendance', {
        id: existing?.id || uid('att'),
        academy_code: academy.code,
        student_id: student.id,
        student_name: student.name,
        date,
        status,
        checked_at: new Date().toISOString(),
        created_date: existing?.created_date || new Date().toISOString(),
      });
      await reload();
    } finally {
      setBusyId('');
    }
  };

  const markAll = async () => {
    const pending = students.filter((s) => !dayRows.some((r) => r.student_id === s.id && r.status && r.status !== 'none'));
    if (!pending.length) return;
    setBulk(true);
    try {
      await saveRows(
        'attendance',
        pending.map((s) => ({
          id: uid('att'),
          academy_code: academy.code,
          student_id: s.id,
          student_name: s.name,
          date,
          status: 'present',
          checked_at: new Date().toISOString(),
          created_date: new Date().toISOString(),
        }))
      );
      await reload();
    } finally {
      setBulk(false);
    }
  };

  const hasClassToday = dayRows.some((r) => r.status && r.status !== 'none');

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="선택한 날 출석률" value={rate == null ? '-' : `${rate}%`} hint={`${labelOf(date)} 기준`} icon={CalendarCheck} tone="emerald" />
        <KpiCard label="출석" value={`${summary.present}명`} hint={`지각 ${summary.late}명`} tone="blue" />
        <KpiCard label="결석" value={`${summary.absent}명`} hint={summary.absent ? '보강 안내를 보내 보세요' : '결석 없음'} tone={summary.absent ? 'rose' : 'slate'} />
        <KpiCard label="전체 출석률" value={overall == null ? '-' : `${overall}%`} hint="최근 기록 전체" tone="indigo" />
      </div>

      <SectionCard
        title="출석 체크"
        desc="버튼을 누르면 바로 저장됩니다. 지난 날짜도 고칠 수 있어요."
        right={
          <button
            type="button"
            onClick={markAll}
            disabled={bulk || students.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 px-2.5 py-1.5 text-[12px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
          >
            <CheckCheck className="h-3.5 w-3.5" /> {bulk ? '저장 중…' : '미체크 전원 출석'}
          </button>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
            <button type="button" onClick={() => setDate(shiftDate(date, -1))} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="이전 날">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value || todayIso())}
              className="rounded-lg border-0 bg-transparent px-1 text-[12.5px] font-semibold text-slate-700 outline-none"
              aria-label="출석 날짜"
            />
            <button type="button" onClick={() => setDate(shiftDate(date, 1))} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="다음 날">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            {quickDates.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDate(d)}
                className={`rounded-full border px-2 py-1 text-[11.5px] font-semibold ${
                  date === d ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'
                }`}
              >
                {labelOf(d)}
              </button>
            ))}
          </div>
          {!hasClassToday && (
            <Pill tone="bg-amber-50 text-amber-700 border-amber-200">아직 체크 전</Pill>
          )}
        </div>

        <AttendanceBoard students={students} attendance={rows} date={date} onMark={mark} busyId={busyId} />
      </SectionCard>
    </div>
  );
}
