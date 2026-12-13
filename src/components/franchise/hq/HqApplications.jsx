import React, { useMemo, useState } from 'react';
import {
  Building2, Check, ClipboardCheck, Copy, ExternalLink, Loader2, Phone, Send, Trash2, X,
} from 'lucide-react';
import { Field, Modal, Pill, SectionCard, EmptyState, Time, CopyButton, inputClass } from '@/components/franchise/ui';
import { APPLY_STATUS, DEFAULT_PLAN, academyLink, nextAcademyCode } from '@/lib/franchise/constants';
import { formatKrw, saveRow, deleteRow, todayIso, uid } from '@/lib/franchise/store';
import { currentMonth } from '@/lib/franchise/stats';

/**
 * HqApplications — 가맹 신청 접수·승인·반려
 * 승인하면 가맹점 코드(KMC-000)와 전용 링크가 발급되고 이번 달 청구서가 만들어진다.
 */
const FILTERS = [
  { id: 'all', label: '전체' },
  { id: 'pending', label: '승인 대기' },
  { id: 'approved', label: '승인 완료' },
  { id: 'rejected', label: '반려' },
];

export default function HqApplications({ data, reload }) {
  const applications = data.applications || [];
  const academies = data.academies || [];
  const [filter, setFilter] = useState('all');
  const [target, setTarget] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [error, setError] = useState('');

  const [form, setForm] = useState({ code: '', franchise_fee: DEFAULT_PLAN.franchise_fee, monthly_fee: DEFAULT_PLAN.monthly_fee, royalty: DEFAULT_PLAN.royalty_per_student });
  const [rejectReason, setRejectReason] = useState('');

  const list = useMemo(() => {
    const rows = filter === 'all' ? applications : applications.filter((a) => a.status === filter);
    const order = { pending: 0, approved: 1, rejected: 2 };
    return rows.slice().sort((a, b) => {
      const d = (order[a.status] ?? 9) - (order[b.status] ?? 9);
      if (d !== 0) return d;
      return String(b.created_date || '').localeCompare(String(a.created_date || ''));
    });
  }, [applications, filter]);

  const counts = useMemo(() => {
    const out = { all: applications.length, pending: 0, approved: 0, rejected: 0 };
    for (const a of applications) if (out[a.status] !== undefined) out[a.status] += 1;
    return out;
  }, [applications]);

  const openApprove = (app) => {
    setError('');
    setForm({
      code: nextAcademyCode(academies),
      franchise_fee: DEFAULT_PLAN.franchise_fee,
      monthly_fee: DEFAULT_PLAN.monthly_fee,
      royalty: DEFAULT_PLAN.royalty_per_student,
    });
    setTarget(app);
  };

  const approve = async () => {
    if (!target) return;
    setBusy(true);
    setError('');
    const code = form.code.trim().toUpperCase();
    if (!/^KMC-\d{3,4}$/.test(code)) {
      setError('가맹점 코드는 KMC-001 형식으로 입력해 주세요.');
      setBusy(false);
      return;
    }
    if (academies.some((a) => a.code === code)) {
      setError('이미 사용 중인 코드입니다. 다른 번호를 써 주세요.');
      setBusy(false);
      return;
    }
    const now = new Date().toISOString();
    const academy = {
      id: uid('acad'),
      code,
      name: target.academy_name,
      director_name: target.director_name,
      phone: target.phone,
      email: target.email,
      region: target.region,
      country: target.scope === '해외' ? target.region : '대한민국',
      status: 'active',
      joined_at: todayIso(),
      plan: {
        franchise_fee: Number(form.franchise_fee) || 0,
        monthly_fee: Number(form.monthly_fee) || 0,
        royalty_per_student: Number(form.royalty) || 0,
      },
      source_application_id: target.id,
      memo: target.message || '',
      created_date: now,
    };
    const month = currentMonth();
    const declared = Number(target.student_count) || 0;
    const royalty = academy.plan.royalty_per_student * declared;
    const invoice = {
      id: uid('inv'),
      academy_code: code,
      month,
      base_fee: academy.plan.monthly_fee,
      royalty,
      students: declared,
      total: academy.plan.monthly_fee + royalty,
      status: 'unpaid',
      due_date: `${month}-25`,
      note: '승인 시 자동 발행 (신청서 학생 수 기준)',
      created_date: now,
    };
    try {
      const m1 = await saveRow('academies', academy);
      const m2 = await saveRow('applications', {
        ...target,
        status: 'approved',
        code,
        academy_id: academy.id,
        plan: academy.plan,
        decided_at: now,
      });
      const m3 = await saveRow('invoices', invoice);
      const allCloud = m1 === 'cloud' && m2 === 'cloud' && m3 === 'cloud';
      setDone({ code, name: academy.name, platform: invoice.total, mode: allCloud ? 'cloud' : 'local' });
      setTarget(null);
      await reload();
    } catch (e) {
      setError('승인 처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (!rejecting) return;
    setBusy(true);
    try {
      await saveRow('applications', {
        ...rejecting,
        status: 'rejected',
        reject_reason: rejectReason.trim(),
        decided_at: new Date().toISOString(),
      });
      setRejecting(null);
      setRejectReason('');
      await reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {done && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white">
              <Check className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[14px] font-bold text-emerald-900">{done.name} 가맹 승인 완료</p>
              <p className="mt-0.5 text-[12.5px] text-emerald-800">
                가맹점 코드 <b className="font-mono">{done.code}</b> 발급 · 이번 달 청구서 {formatKrw(done.platform)} 생성
              </p>
              {done.mode === 'local' ? (
                <p className="mt-1 rounded-lg bg-white/70 px-2.5 py-1.5 text-[11.5px] leading-relaxed text-amber-700">
                  이 브라우저에만 저장되었습니다. 원장님이 다른 기기에서 코드로 들어오려면, 관리자 계정으로 로그인한 상태에서
                  승인해 주세요.
                </p>
              ) : (
                <p className="mt-1 text-[11.5px] text-emerald-700">서버에 저장되어 어느 기기에서나 코드로 들어올 수 있습니다.</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="rounded-lg border border-emerald-200 bg-white px-2 py-1 font-mono text-[11.5px] text-emerald-800">
                  {academyLink(done.code)}
                </code>
                <CopyButton text={academyLink(done.code)} label="링크 복사" />
                <a
                  href={`#/academy/join/${done.code}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                >
                  전용 링크 열기 <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
            <button type="button" onClick={() => setDone(null)} className="text-emerald-700 hover:text-emerald-900" aria-label="닫기">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition ${
              filter === f.id ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300 hover:text-blue-600'
            }`}
          >
            {f.label} <span className={filter === f.id ? 'text-blue-100' : 'text-slate-400'}>{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <SectionCard>
          <EmptyState
            icon={ClipboardCheck}
            title={filter === 'pending' ? '승인 대기 중인 신청이 없습니다' : '신청 내역이 없습니다'}
            desc="가맹 신청 페이지(#/franchise/apply)에서 접수하면 이곳에 바로 표시됩니다."
          />
        </SectionCard>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {list.map((a) => {
            const st = APPLY_STATUS[a.status] || APPLY_STATUS.pending;
            return (
              <article key={a.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-bold text-slate-900">{a.academy_name}</h3>
                    <p className="mt-0.5 text-[12px] text-slate-500">
                      {a.director_name} 원장 · {a.region} · 학생 {a.student_count || 0}명
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Pill tone={st.tone}>{st.label}</Pill>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`'${a.academy_name}' 신청을 삭제할까요?\n삭제하면 목록에서 사라집니다.`)) return;
                        await deleteRow('applications', a.id);
                        await reload();
                      }}
                      className="rounded-lg p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                      aria-label="신청 삭제"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
                  <div className="flex items-center gap-1.5 text-slate-600">
                    <Phone className="h-3.5 w-3.5 text-slate-300" />
                    <a href={`tel:${String(a.phone || '').replace(/\s/g, '')}`} className="hover:text-blue-600">{a.phone}</a>
                  </div>
                  <div className="truncate text-slate-600">{a.email || '이메일 없음'}</div>
                  <div className="text-slate-500">도입 희망 {a.target_start || '-'}</div>
                  <div className="text-slate-500">접수 <Time iso={a.created_date} /></div>
                  <div className="text-slate-500">현재 수업 {a.has_korean_class === 'yes' ? '운영 중' : a.has_korean_class === 'planned' ? '준비 중' : '없음'}</div>
                  <div className="text-slate-500">{a.scope || '국내'}</div>
                </dl>

                {a.message && (
                  <p className="mt-2 max-h-24 overflow-y-auto whitespace-pre-line rounded-xl bg-slate-50 px-2.5 py-2 text-[12px] leading-relaxed text-slate-600">
                    {a.message}
                  </p>
                )}

                {a.status === 'approved' && a.code && (
                  <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3 py-2">
                    <p className="text-[11.5px] font-semibold text-emerald-800">가맹점 코드 <span className="font-mono">{a.code}</span></p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <code className="max-w-full truncate rounded bg-white px-1.5 py-0.5 font-mono text-[10.5px] text-emerald-700">{academyLink(a.code)}</code>
                      <CopyButton text={academyLink(a.code)} label="복사" />
                    </div>
                  </div>
                )}

                {a.status === 'rejected' && a.reject_reason && (
                  <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[12px] text-slate-500">반려 사유: {a.reject_reason}</p>
                )}

                {a.status === 'pending' && (
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => openApprove(a)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700"
                    >
                      <Check className="h-4 w-4" /> 가맹 승인
                    </button>
                    <button
                      type="button"
                      onClick={() => { setRejecting(a); setRejectReason(''); }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-[12.5px] font-semibold text-slate-500 hover:border-rose-200 hover:text-rose-600"
                    >
                      <X className="h-4 w-4" /> 반려
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={!!target}
        title={target ? `${target.academy_name} 가맹 승인` : ''}
        desc="코드·가맹 조건을 확인하고 승인하면 전용 링크가 바로 발급됩니다."
        onClose={() => setTarget(null)}
        footer={
          <>
            <button type="button" onClick={() => setTarget(null)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:bg-slate-50">
              취소
            </button>
            <button
              type="button"
              onClick={approve}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} 승인하고 코드 발급
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="가맹점 코드" required hint="원장님이 이 코드로 로그인합니다.">
            <div className="flex gap-1.5">
              <input className={`${inputClass} font-mono`} value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} />
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, code: nextAcademyCode(academies) }))}
                className="shrink-0 rounded-xl border border-slate-200 px-2.5 text-[12px] font-semibold text-slate-500 hover:border-blue-300 hover:text-blue-600"
              >
                자동
              </button>
            </div>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="가맹비(1회)">
              <input className={inputClass} inputMode="numeric" value={form.franchise_fee} onChange={(e) => setForm((f) => ({ ...f, franchise_fee: e.target.value.replace(/\D/g, '') }))} />
            </Field>
            <Field label="월 관리비">
              <input className={inputClass} inputMode="numeric" value={form.monthly_fee} onChange={(e) => setForm((f) => ({ ...f, monthly_fee: e.target.value.replace(/\D/g, '') }))} />
            </Field>
            <Field label="학생당 로열티">
              <input className={inputClass} inputMode="numeric" value={form.royalty} onChange={(e) => setForm((f) => ({ ...f, royalty: e.target.value.replace(/\D/g, '') }))} />
            </Field>
          </div>
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-500">
            금액은 예시 기본값입니다. 실제 계약 조건에 맞게 고쳐 주세요. (지금은 저장만 되고 결제는 일어나지 않습니다)
          </p>
          {target && (
            <div className="rounded-xl border border-slate-200 px-3 py-2 text-[12px] text-slate-600">
              <p className="flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-slate-400" /> {target.academy_name} · {target.region}</p>
              <p className="mt-0.5 text-slate-500">신청 학생 수 {target.student_count || 0}명 기준 이번 달 청구 예상</p>
              <p className="mt-1 text-[13px] font-bold text-slate-800">
                {formatKrw((Number(form.monthly_fee) || 0) + (Number(form.royalty) || 0) * (Number(target.student_count) || 0))}
              </p>
            </div>
          )}
          {error && <p className="text-[12.5px] font-semibold text-rose-600">{error}</p>}
        </div>
      </Modal>

      <Modal
        open={!!rejecting}
        title="가맹 신청 반려"
        desc="사유를 남기면 본사 기록에 함께 보관됩니다."
        onClose={() => setRejecting(null)}
        footer={
          <>
            <button type="button" onClick={() => setRejecting(null)} className="rounded-xl border border-slate-200 px-3.5 py-2 text-[12.5px] font-semibold text-slate-500 hover:bg-slate-50">
              취소
            </button>
            <button
              type="button"
              onClick={reject}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-[12.5px] font-bold text-white hover:bg-rose-700 disabled:bg-slate-300"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} 반려 처리
            </button>
          </>
        }
      >
        <Field label="반려 사유">
          <textarea className={`${inputClass} min-h-[90px]`} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="예) 현재 해당 지역 담당 운영이 어려워 다음 분기에 다시 안내드렸습니다." />
        </Field>
        <p className="mt-2 flex items-center gap-1 text-[11.5px] text-slate-400">
          <Copy className="h-3 w-3" /> 반려해도 신청 기록은 지워지지 않습니다.
        </p>
      </Modal>
    </div>
  );
}
