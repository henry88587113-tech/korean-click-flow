import React, { useMemo, useState } from 'react';
import { Building2, ExternalLink, Loader2, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { CopyButton, EmptyState, Field, Modal, Pill, SectionCard, inputClass } from '@/components/franchise/ui';
import { ACADEMY_STATUS, DEFAULT_PLAN, academyLink, nextAcademyCode, REGIONS_KR, OVERSEAS_REGIONS } from '@/lib/franchise/constants';
import { formatKrw, saveRow, deleteRow, todayIso, uid } from '@/lib/franchise/store';
import { clearDemoData } from '@/lib/franchise/seed';
import { academyOf, attendanceOf, attendanceRate, currentMonth, expectedMonthly, invoicesOf, studentsOf } from '@/lib/franchise/stats';

/**
 * HqAcademies — 가맹점 목록·조건 수정·전용 링크
 */
export default function HqAcademies({ data, reload }) {
  const academies = data.academies || [];
  const students = data.students || [];
  const attendance = data.attendance || [];
  const invoices = data.invoices || [];
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const month = currentMonth();

  const rows = useMemo(
    () =>
      academies.map((a) => {
        const mine = studentsOf(students, a.code);
        const inv = invoicesOf(invoices, a.code).find((i) => i.month === month);
        return {
          academy: a,
          students: mine.length,
          attendance: attendanceRate(attendanceOf(attendance, a.code, mine.map((s) => s.id))),
          expected: inv ? Number(inv.total) || 0 : expectedMonthly(a, students),
          paid: inv ? inv.status === 'paid' : false,
        };
      }),
    [academies, students, attendance, invoices, month]
  );

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await saveRow('academies', {
        ...editing,
        plan: {
          franchise_fee: Number(editing.plan?.franchise_fee) || 0,
          monthly_fee: Number(editing.plan?.monthly_fee) || 0,
          royalty_per_student: Number(editing.plan?.royalty_per_student) || 0,
        },
      });
      setEditing(null);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const createAcademy = async () => {
    setBusy(true);
    setError('');
    const code = String(editing?.code || '').trim().toUpperCase();
    if (!/^KMC-\d{3,4}$/.test(code)) {
      setError('가맹점 코드를 KMC-001 형식으로 입력해 주세요.');
      setBusy(false);
      return;
    }
    if (academies.some((a) => a.code === code)) {
      setError('이미 사용 중인 코드입니다.');
      setBusy(false);
      return;
    }
    try {
      await saveRow('academies', {
        ...editing,
        code,
        id: uid('acad'),
        status: 'active',
        joined_at: todayIso(),
        plan: {
          franchise_fee: Number(editing.plan?.franchise_fee) || 0,
          monthly_fee: Number(editing.plan?.monthly_fee) || 0,
          royalty_per_student: Number(editing.plan?.royalty_per_student) || 0,
        },
      });
      setEditing(null);
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const openCreate = () => {
    setError('');
    setCreating(true);
    setEditing({
      id: '',
      code: nextAcademyCode(academies),
      name: '',
      director_name: '',
      phone: '',
      email: '',
      region: '서울',
      status: 'active',
      plan: { ...DEFAULT_PLAN },
      memo: '',
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-slate-500">
          가맹점 {academies.length}곳 · 재원생 {rows.reduce((s, r) => s + r.students, 0)}명
        </p>
        <div className="flex items-center gap-1.5">
          {academies.some((a) => a.demo) && (
            <button
              type="button"
              onClick={async () => {
                if (!window.confirm('이 브라우저에 들어 있는 샘플 가맹점·학생·숙제 자료를 지울까요?\n(실제로 만든 자료는 지우지 않습니다)')) return;
                clearDemoData();
                await reload();
              }}
              className="rounded-xl border border-slate-200 px-3 py-2 text-[12px] font-semibold text-slate-500 hover:border-rose-200 hover:text-rose-600"
            >
              샘플 자료 지우기
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> 가맹점 직접 등록
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <SectionCard>
          <EmptyState icon={Building2} title="등록된 가맹점이 없습니다" desc="가맹 신청을 승인하거나 직접 등록해 주세요." />
        </SectionCard>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map(({ academy: a, students: cnt, attendance: att, expected, paid }) => (
            <article key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-[15px] font-bold text-slate-900">{a.name}</h3>
                    {a.demo && <Pill tone="bg-slate-100 text-slate-500 border-slate-200">샘플</Pill>}
                  </div>
                  <p className="mt-0.5 text-[12px] text-slate-500">
                    <span className="font-mono font-semibold text-slate-600">{a.code}</span> · {a.region} · {a.director_name} 원장
                  </p>
                </div>
                <Pill tone={ACADEMY_STATUS[a.status]?.tone}>{ACADEMY_STATUS[a.status]?.label || a.status}</Pill>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-center">
                <div>
                  <p className="text-[10.5px] text-slate-400">재원생</p>
                  <p className="text-[14px] font-bold text-slate-800">{cnt}명</p>
                </div>
                <div>
                  <p className="text-[10.5px] text-slate-400">출석률</p>
                  <p className="text-[14px] font-bold text-slate-800">{att == null ? '-' : `${att}%`}</p>
                </div>
                <div>
                  <p className="text-[10.5px] text-slate-400">이번 달</p>
                  <p className={`text-[13px] font-bold ${paid ? 'text-emerald-600' : 'text-slate-800'}`}>{formatKrw(expected)}</p>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <CopyButton text={academyLink(a.code)} label="전용 링크 복사" />
                <a
                  href={`#/academy/join/${a.code}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 hover:border-blue-300 hover:text-blue-600"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> 화면 열기
                </a>
                <button
                  type="button"
                  onClick={() => { setCreating(false); setError(''); setEditing({ ...a, plan: { ...DEFAULT_PLAN, ...(a.plan || {}) } }); }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[12px] font-semibold text-slate-600 hover:border-blue-300 hover:text-blue-600"
                >
                  <Pencil className="h-3.5 w-3.5" /> 조건 수정
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={!!editing}
        title={creating ? '가맹점 직접 등록' : '가맹점 정보·조건 수정'}
        desc={creating ? '본사에서 직접 가맹점을 만들고 코드를 발급합니다.' : '가맹 조건을 바꾸면 다음 청구서부터 반영됩니다.'}
        onClose={() => setEditing(null)}
        width="max-w-xl"
        footer={
          <>
            {!creating && editing?.id && (
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm(`'${editing.name}' 가맹점을 삭제할까요?\n학생·출석·숙제 기록은 남습니다.`)) return;
                  if (!window.confirm('한 번 더 확인합니다. 정말 삭제할까요?')) return;
                  setBusy(true);
                  try {
                    await deleteRow('academies', editing.id);
                    setEditing(null);
                    await reload();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="mr-auto inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-2 text-[12px] font-semibold text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" /> 가맹점 삭제
              </button>
            )}
            <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:bg-slate-50">
              취소
            </button>
            <button
              type="button"
              onClick={creating ? createAcademy : saveEdit}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} {creating ? '등록' : '저장'}
            </button>
          </>
        }
      >
        {editing && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="가맹점 이름" required>
              <input className={inputClass} value={editing.name || ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <Field label="가맹점 코드" required>
              <input className={`${inputClass} font-mono`} value={editing.code || ''} onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })} />
            </Field>
            <Field label="원장님 성함">
              <input className={inputClass} value={editing.director_name || ''} onChange={(e) => setEditing({ ...editing, director_name: e.target.value })} />
            </Field>
            <Field label="연락처">
              <input className={inputClass} value={editing.phone || ''} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} />
            </Field>
            <Field label="지역">
              <select className={inputClass} value={editing.region || ''} onChange={(e) => setEditing({ ...editing, region: e.target.value })}>
                <option value="">선택</option>
                {[...REGIONS_KR, ...OVERSEAS_REGIONS].map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label="운영 상태">
              <select className={inputClass} value={editing.status || 'active'} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
                {Object.entries(ACADEMY_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Field>
            <div className="sm:col-span-2 grid grid-cols-3 gap-2">
              <Field label="가맹비(1회)">
                <input className={inputClass} inputMode="numeric" value={editing.plan?.franchise_fee ?? ''} onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, franchise_fee: e.target.value.replace(/\D/g, '') } })} />
              </Field>
              <Field label="월 관리비">
                <input className={inputClass} inputMode="numeric" value={editing.plan?.monthly_fee ?? ''} onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, monthly_fee: e.target.value.replace(/\D/g, '') } })} />
              </Field>
              <Field label="학생당 로열티">
                <input className={inputClass} inputMode="numeric" value={editing.plan?.royalty_per_student ?? ''} onChange={(e) => setEditing({ ...editing, plan: { ...editing.plan, royalty_per_student: e.target.value.replace(/\D/g, '') } })} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="메모">
                <textarea className={`${inputClass} min-h-[70px]`} value={editing.memo || ''} onChange={(e) => setEditing({ ...editing, memo: e.target.value })} />
              </Field>
            </div>
            {!creating && editing.plan && (
              <p className="sm:col-span-2 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
                재원생 {studentsOf(students, editing.code).length}명 기준 이번 달 예상 {formatKrw(expectedMonthly(editing, students))}
                {academyOf(academies, editing.code) ? '' : ' (새 가맹점)'}
              </p>
            )}
            {error && <p className="sm:col-span-2 text-[12.5px] font-semibold text-rose-600">{error}</p>}
            {creating && (
              <p className="sm:col-span-2 flex items-center gap-1 text-[11.5px] text-slate-400">
                <Users className="h-3.5 w-3.5" /> 등록 후 학생은 가맹점 화면에서 직접 추가합니다.
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
