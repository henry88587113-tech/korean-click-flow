import React, { useMemo, useState } from 'react';
import { Check, Loader2, Plus, Receipt, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { EmptyState, KpiCard, Pill, SectionCard } from '@/components/franchise/ui';
import { formatKrw, saveRow, deleteRow, uid } from '@/lib/franchise/store';
import { currentMonth, studentsOf } from '@/lib/franchise/stats';

/**
 * HqBilling — 가맹비·로열티 정산
 *  · 이번 달 청구서를 일괄 생성(월 관리비 + 학생당 로열티 × 재원생)
 *  · 입금 확인 → '정산 완료'로 바꾸고, 잘못 눌렀으면 되돌릴 수 있다.
 */
export default function HqBilling({ data, reload }) {
  const academies = data.academies || [];
  const students = data.students || [];
  const invoices = data.invoices || [];
  const [busy, setBusy] = useState(false);
  const month = currentMonth();

  const months = useMemo(() => {
    const set = new Set(invoices.map((i) => i.month).filter(Boolean));
    set.add(month);
    return Array.from(set).sort((a, b) => (a < b ? 1 : -1)).slice(0, 6);
  }, [invoices, month]);

  const [selected, setSelected] = useState(month);
  const rows = invoices.filter((i) => i.month === selected);
  const total = rows.reduce((s, i) => s + (Number(i.total) || 0), 0);
  const paid = rows.filter((i) => i.status === 'paid').reduce((s, i) => s + (Number(i.total) || 0), 0);
  const unpaid = rows.filter((i) => i.status !== 'paid').reduce((s, i) => s + (Number(i.total) || 0), 0);

  const academyName = (code) => academies.find((a) => a.code === code)?.name || code;

  const missing = academies.filter(
    (a) => a.status === 'active' && !invoices.some((i) => i.academy_code === a.code && i.month === month)
  );

  const generate = async () => {
    setBusy(true);
    try {
      for (const a of missing) {
        const cnt = studentsOf(students, a.code).length;
        const royalty = (Number(a.plan?.royalty_per_student) || 0) * cnt;
        const base = Number(a.plan?.monthly_fee) || 0;
        await saveRow('invoices', {
          id: uid('inv'),
          academy_code: a.code,
          month,
          base_fee: base,
          royalty,
          students: cnt,
          total: base + royalty,
          status: 'unpaid',
          due_date: `${month}-25`,
          note: '본사 일괄 생성',
          created_date: new Date().toISOString(),
        }, { silent: true });
      }
      await reload();
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (inv) => {
    const next = inv.status === 'paid' ? 'unpaid' : 'paid';
    await saveRow('invoices', {
      ...inv,
      status: next,
      paid_at: next === 'paid' ? new Date().toISOString().slice(0, 10) : '',
    });
    await reload();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <KpiCard label={`${Number(selected.slice(5, 7))}월 청구 합계`} value={formatKrw(total)} hint={`${rows.length}건`} icon={Receipt} tone="slate" />
        <KpiCard label="정산 완료" value={formatKrw(paid)} hint={`${rows.filter((i) => i.status === 'paid').length}건`} icon={Check} tone="emerald" />
        <KpiCard label="미수" value={formatKrw(unpaid)} hint={unpaid ? '입금 확인 후 완료 처리' : '미수 없음'} icon={Wallet} tone={unpaid ? 'rose' : 'slate'} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1">
          {months.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setSelected(m)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold ${selected === m ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              {Number(m.slice(0, 4))}.{m.slice(5, 7)}
            </button>
          ))}
        </div>
        {selected === month && missing.length > 0 && (
          <button
            type="button"
            onClick={generate}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-[12.5px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            이번 달 청구서 {missing.length}건 생성
          </button>
        )}
      </div>

      <SectionCard bodyClassName="pt-0">
        {rows.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="이 달 청구서가 없습니다"
            desc={selected === month ? `가맹점 ${missing.length}곳의 청구서를 만들 수 있습니다.` : '해당 월에 발행된 청구서가 없습니다.'}
          />
        ) : (
          <div className="-mx-4 overflow-x-auto sm:-mx-5">
            <table className="w-full min-w-[680px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11.5px] text-slate-400">
                  <th className="px-4 py-2 font-semibold sm:px-5">가맹점</th>
                  <th className="px-2 py-2 text-right font-semibold">월 관리비</th>
                  <th className="px-2 py-2 text-right font-semibold">로열티(학생)</th>
                  <th className="px-2 py-2 text-right font-semibold">합계</th>
                  <th className="px-2 py-2 text-center font-semibold">상태</th>
                  <th className="px-4 py-2 text-right font-semibold sm:px-5">처리</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => (
                  <tr key={i.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-4 py-2.5 sm:px-5">
                      <p className="font-semibold text-slate-800">{academyName(i.academy_code)}</p>
                      <p className="text-[11px] text-slate-400">
                        <span className="font-mono">{i.academy_code}</span> · 납기 {i.due_date || '-'}
                        {i.paid_at ? ` · 입금 ${i.paid_at}` : ''}
                      </p>
                    </td>
                    <td className="px-2 py-2.5 text-right text-slate-600">{formatKrw(i.base_fee)}</td>
                    <td className="px-2 py-2.5 text-right text-slate-600">
                      {formatKrw(i.royalty)}
                      <span className="ml-1 text-[10.5px] text-slate-400">({i.students || 0}명)</span>
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold text-slate-800">{formatKrw(i.total)}</td>
                    <td className="px-2 py-2.5 text-center">
                      <Pill tone={i.status === 'paid' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'}>
                        {i.status === 'paid' ? '정산 완료' : '미수'}
                      </Pill>
                    </td>
                    <td className="px-4 py-2.5 text-right sm:px-5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => toggle(i)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11.5px] font-semibold ${
                            i.status === 'paid'
                              ? 'border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-600'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {i.status === 'paid' ? <RotateCcw className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                          {i.status === 'paid' ? '되돌리기' : '입금 확인'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`${academyName(i.academy_code)} ${i.month} 청구서를 삭제할까요?`)) return;
                            await deleteRow('invoices', i.id);
                            await reload();
                          }}
                          className="rounded-lg p-1 text-slate-300 hover:bg-rose-50 hover:text-rose-500"
                          aria-label="청구서 삭제"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 text-[12.5px] font-bold text-slate-800">
                  <td className="px-4 py-2.5 sm:px-5">합계</td>
                  <td className="px-2 py-2.5 text-right">{formatKrw(rows.reduce((s, i) => s + (Number(i.base_fee) || 0), 0))}</td>
                  <td className="px-2 py-2.5 text-right">{formatKrw(rows.reduce((s, i) => s + (Number(i.royalty) || 0), 0))}</td>
                  <td className="px-2 py-2.5 text-right">{formatKrw(total)}</td>
                  <td colSpan={2} className="px-4 py-2.5 text-right text-[11.5px] font-semibold text-slate-500 sm:px-5">
                    정산 {formatKrw(paid)} · 미수 {formatKrw(unpaid)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </SectionCard>

      <p className="rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] leading-relaxed text-slate-500">
        청구 금액은 가맹점마다 정한 ‘월 관리비 + 학생당 로열티 × 재원생 수’로 계산됩니다. 실제 결제·세금계산서 발행은 이 화면에서 일어나지 않습니다.
      </p>
    </div>
  );
}
