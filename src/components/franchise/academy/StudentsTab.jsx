import React, { useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { EmptyState, Field, Modal, Pill, SectionCard, inputClass } from '@/components/franchise/ui';
import { LEVELS, LEVEL_TONE } from '@/lib/franchise/constants';
import { COUNTRIES, flagOf } from '@/lib/franchise/countries';
import { saveRow, deleteRow, todayIso, uid } from '@/lib/franchise/store';
import { attendanceOf, attendanceRate, studentsOf } from '@/lib/franchise/stats';

const EMPTY = {
  name: '',
  country: '베트남',
  level: '초급',
  class_name: '',
  phone: '',
  joined_at: todayIso(),
  status: 'active',
  memo: '',
};

/**
 * StudentsTab — 가맹 학원 소속 외국인 학생 명단 (원장 고충 1)
 */
export default function StudentsTab({ academy, data, reload }) {
  const students = studentsOf(data.students || [], academy.code);
  const attendance = data.attendance || [];
  const [q, setQ] = useState('');
  const [level, setLevel] = useState('all');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const classes = useMemo(() => {
    const set = new Set([...(academy.classes || []), ...students.map((s) => s.class_name).filter(Boolean)]);
    return Array.from(set);
  }, [academy.classes, students]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return students.filter((s) => {
      if (level !== 'all' && s.level !== level) return false;
      if (!needle) return true;
      return [s.name, s.country, s.class_name, s.phone].some((v) => String(v || '').toLowerCase().includes(needle));
    });
  }, [students, q, level]);

  const openNew = () => {
    setError('');
    setEditing({ ...EMPTY, class_name: classes[0] || '' });
  };

  const save = async () => {
    if (!editing?.name?.trim()) {
      setError('학생 이름을 입력해 주세요.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const row = {
        ...editing,
        id: editing.id || uid('stu'),
        academy_code: academy.code,
        country_flag: flagOf(editing.country),
        name: editing.name.trim(),
      };
      await saveRow('students', row);
      setEditing(null);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const remove = async (s) => {
    if (!window.confirm(`${s.name} 학생을 명단에서 삭제할까요?\n(출석·숙제 기록은 남습니다)`)) return;
    await deleteRow('students', s.id);
    await reload();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
          <input
            className={`${inputClass} pl-9`}
            placeholder="이름 · 국적 · 반으로 찾기"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="flex gap-1">
          {['all', ...LEVELS].map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLevel(l)}
              className={`rounded-full border px-2.5 py-1.5 text-[12px] font-semibold ${
                level === l ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'
              }`}
            >
              {l === 'all' ? `전체 ${students.length}` : l}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" /> 학생 추가
        </button>
      </div>

      <SectionCard bodyClassName="pt-0">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={students.length ? '조건에 맞는 학생이 없습니다' : '아직 등록된 학생이 없습니다'}
            desc={students.length ? '검색어나 급수 필터를 바꿔 보세요.' : '‘학생 추가’로 명단을 만들면 출석·숙제·성장 관리가 바로 시작됩니다.'}
          />
        ) : (
          <div className="-mx-4 overflow-x-auto sm:-mx-5">
            <table className="w-full min-w-[720px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11.5px] text-slate-400">
                  <th className="px-4 py-2 font-semibold sm:px-5">학생</th>
                  <th className="px-2 py-2 font-semibold">급수</th>
                  <th className="px-2 py-2 font-semibold">반</th>
                  <th className="px-2 py-2 font-semibold">연락처</th>
                  <th className="px-2 py-2 text-right font-semibold">출석률</th>
                  <th className="px-2 py-2 font-semibold">등록일</th>
                  <th className="px-4 py-2 text-right font-semibold sm:px-5"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const rate = attendanceRate(attendanceOf(attendance, academy.code, [s.id]));
                  return (
                    <tr key={s.id} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 sm:px-5">
                        <div className="flex items-center gap-2">
                          <span className="text-lg leading-none">{s.country_flag || flagOf(s.country)}</span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-800">{s.name}</p>
                            <p className="text-[11px] text-slate-400">{s.country}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2.5"><Pill tone={LEVEL_TONE[s.level]}>{s.level}</Pill></td>
                      <td className="px-2 py-2.5 text-slate-600">{s.class_name || '-'}</td>
                      <td className="px-2 py-2.5 font-mono text-[11.5px] text-slate-500">{s.phone || '-'}</td>
                      <td className="px-2 py-2.5 text-right font-semibold text-slate-700">{rate == null ? '-' : `${rate}%`}</td>
                      <td className="px-2 py-2.5 text-slate-500">{s.joined_at || '-'}</td>
                      <td className="px-4 py-2.5 text-right sm:px-5">
                        <div className="flex justify-end gap-1">
                          <button type="button" onClick={() => { setError(''); setEditing({ ...s }); }} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-600" aria-label="수정">
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button type="button" onClick={() => remove(s)} className="rounded-lg p-1.5 text-slate-300 hover:bg-rose-50 hover:text-rose-500" aria-label="삭제">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal
        open={!!editing}
        title={editing?.id ? '학생 정보 수정' : '학생 추가'}
        desc="국적·급수·반을 적어 두면 출석과 숙제 관리가 자동으로 이어집니다."
        onClose={() => setEditing(null)}
        width="max-w-xl"
        footer={
          <>
            <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:bg-slate-50">
              취소
            </button>
            <button type="button" onClick={save} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} 저장
            </button>
          </>
        }
      >
        {editing && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="이름" required>
              <input className={inputClass} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="예) Nguyen Thi Lan" />
            </Field>
            <Field label="국적">
              <select className={inputClass} value={editing.country} onChange={(e) => setEditing({ ...editing, country: e.target.value })}>
                {COUNTRIES.map((c) => <option key={c.name} value={c.name}>{c.flag} {c.name}</option>)}
              </select>
            </Field>
            <Field label="급수">
              <select className={inputClass} value={editing.level} onChange={(e) => setEditing({ ...editing, level: e.target.value })}>
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
            <Field label="반" hint="예) 월수금 10:00">
              <input className={inputClass} value={editing.class_name} onChange={(e) => setEditing({ ...editing, class_name: e.target.value })} list="kmc-class-list" />
              <datalist id="kmc-class-list">
                {classes.map((c) => <option key={c} value={c} />)}
              </datalist>
            </Field>
            <Field label="연락처">
              <input className={inputClass} value={editing.phone} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} placeholder="010-0000-0000" />
            </Field>
            <Field label="등록일">
              <input className={inputClass} type="date" value={editing.joined_at || ''} onChange={(e) => setEditing({ ...editing, joined_at: e.target.value })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="메모" hint="학습 목표, 주의 사항 등">
                <textarea className={`${inputClass} min-h-[70px]`} value={editing.memo || ''} onChange={(e) => setEditing({ ...editing, memo: e.target.value })} />
              </Field>
            </div>
            {error && <p className="sm:col-span-2 text-[12.5px] font-semibold text-rose-600">{error}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
