import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, Building2, ClipboardCheck, Megaphone, Receipt, TrendingUp, Users, Wallet,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from 'recharts';
import { KpiCard, Pill, SectionCard, EmptyState, Time } from '@/components/franchise/ui';
import { ACADEMY_STATUS } from '@/lib/franchise/constants';
import { formatKrw } from '@/lib/franchise/store';
import {
  attendanceRate, attendanceOf, currentMonth, expectedMonthly, hqTotals,
  invoicesOf, monthlyRevenue, studentsOf,
} from '@/lib/franchise/stats';

function RevenueTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-700">{label} 정산</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ color: p.color }} className="mt-0.5">
          {p.name}: <b>{formatKrw(p.value)}</b>
        </p>
      ))}
    </div>
  );
}

export default function HqOverview({ data, onGoTab }) {
  const academies = data.academies || [];
  const students = data.students || [];
  const applications = data.applications || [];
  const invoices = data.invoices || [];
  const notices = data.notices || [];
  const attendance = data.attendance || [];

  const totals = hqTotals(academies, students, applications, invoices);
  const revenue = monthlyRevenue(invoices, 6);
  const pending = applications.filter((a) => a.status === 'pending').slice(0, 3);
  const month = currentMonth();

  const rows = academies.map((a) => {
    const mine = studentsOf(students, a.code);
    const monthlyInvoices = invoicesOf(invoices, a.code).filter((i) => i.month === month);
    const inv = monthlyInvoices[0];
    const attRows = attendanceOf(attendance, a.code, mine.map((s) => s.id));
    return {
      academy: a,
      students: mine.length,
      expected: inv ? Number(inv.total) || 0 : expectedMonthly(a, students),
      paid: inv ? inv.status === 'paid' : false,
      attendance: attendanceRate(attRows),
    };
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="운영 중 가맹점" value={`${totals.academies}곳`} hint={`전체 ${totals.allAcademies}곳`} icon={Building2} tone="blue" onClick={() => onGoTab('academies')} />
        <KpiCard label="가맹점 재원생" value={`${totals.students}명`} hint="외국인 한국어 학습자" icon={Users} tone="indigo" onClick={() => onGoTab('academies')} />
        <KpiCard label="승인 대기 신청" value={`${totals.pendingApplications}건`} hint={totals.pendingApplications ? '확인 후 승인해 주세요' : '새 신청이 없습니다'} icon={ClipboardCheck} tone={totals.pendingApplications ? 'amber' : 'slate'} onClick={() => onGoTab('applications')} />
        <KpiCard label={`${Number(month.slice(5, 7))}월 청구 예상`} value={formatKrw(totals.billed)} hint={totals.unpaid ? `미수 ${formatKrw(totals.unpaid)} · ${totals.unpaidCount}건` : '모두 정산됨'} icon={Wallet} tone={totals.unpaid ? 'rose' : 'emerald'} onClick={() => onGoTab('billing')} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <SectionCard
          className="lg:col-span-3"
          title="월별 가맹비·로열티"
          desc="정산 완료(초록)와 미수(분홍)를 함께 보여 줍니다."
          right={<Pill tone="bg-slate-100 text-slate-500 border-slate-200">최근 6개월</Pill>}
        >
          {revenue.length ? (
            <ResponsiveContainer width="100%" height={230}>
              <BarChart data={revenue} margin={{ top: 6, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 11.5, fill: '#64748b' }} tickLine={false} axisLine={{ stroke: '#e2e8f0' }} />
                <YAxis tick={{ fontSize: 10.5, fill: '#94a3b8' }} tickLine={false} axisLine={false} width={54} tickFormatter={(v) => (v >= 10000 ? `${Math.round(v / 10000)}만` : v)} />
                <Tooltip content={<RevenueTooltip />} cursor={{ fill: '#f1f5f9' }} />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                <Bar dataKey="paid" name="정산 완료" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} maxBarSize={40} />
                <Bar dataKey="unpaid" name="미수" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} maxBarSize={40} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState icon={Receipt} title="아직 정산 내역이 없습니다" desc="가맹점을 승인하면 이번 달 청구서가 자동으로 만들어집니다." />
          )}
        </SectionCard>

        <SectionCard
          className="lg:col-span-2"
          title="새 가맹 신청"
          desc="신청 즉시 이 목록에 나타납니다."
          right={
            <button type="button" onClick={() => onGoTab('applications')} className="inline-flex items-center gap-1 text-[12px] font-semibold text-blue-600 hover:underline">
              전체 보기 <ArrowRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {pending.length ? (
            <ul className="space-y-2">
              {pending.map((a) => (
                <li key={a.id} className="rounded-xl border border-amber-100 bg-amber-50/50 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[13.5px] font-bold text-slate-800">{a.academy_name}</p>
                    <Pill tone="bg-white text-amber-700 border-amber-200">대기</Pill>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-slate-500">
                    {a.director_name} · {a.region} · 학생 {a.student_count || 0}명
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    도입 희망 {a.target_start || '-'} · 접수 <Time iso={a.created_date} />
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={ClipboardCheck} title="새 신청이 없습니다" desc="가맹 신청 페이지로 들어온 신청이 여기에 바로 표시됩니다." />
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="가맹점 현황"
        desc="학생 수·출석률·이번 달 청구액을 한눈에 비교합니다."
        right={
          <button type="button" onClick={() => onGoTab('academies')} className="inline-flex items-center gap-1 text-[12px] font-semibold text-blue-600 hover:underline">
            관리 <ArrowRight className="h-3.5 w-3.5" />
          </button>
        }
        bodyClassName="pt-0"
      >
        <div className="-mx-4 overflow-x-auto sm:-mx-5">
          <table className="w-full min-w-[640px] text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-slate-100 text-[11.5px] text-slate-400">
                <th className="px-4 py-2 font-semibold sm:px-5">가맹점</th>
                <th className="px-2 py-2 font-semibold">코드</th>
                <th className="px-2 py-2 text-right font-semibold">재원생</th>
                <th className="px-2 py-2 text-right font-semibold">출석률</th>
                <th className="px-2 py-2 text-right font-semibold">이번 달</th>
                <th className="px-4 py-2 text-right font-semibold sm:px-5">상태</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.academy.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-4 py-2.5 sm:px-5">
                    <p className="font-semibold text-slate-800">{r.academy.name}</p>
                    <p className="text-[11px] text-slate-400">{r.academy.region} · {r.academy.director_name}</p>
                  </td>
                  <td className="px-2 py-2.5 font-mono text-[11.5px] text-slate-500">{r.academy.code}</td>
                  <td className="px-2 py-2.5 text-right font-semibold text-slate-700">{r.students}명</td>
                  <td className="px-2 py-2.5 text-right text-slate-600">{r.attendance == null ? '-' : `${r.attendance}%`}</td>
                  <td className="px-2 py-2.5 text-right">
                    <span className={r.paid ? 'text-emerald-600' : 'text-slate-700'}>{formatKrw(r.expected)}</span>
                    {!r.paid && <span className="ml-1 text-[10.5px] font-semibold text-rose-500">미수</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right sm:px-5">
                    <Pill tone={ACADEMY_STATUS[r.academy.status]?.tone}>{ACADEMY_STATUS[r.academy.status]?.label || r.academy.status}</Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="py-8 text-center text-sm text-slate-400">아직 가맹점이 없습니다.</p>}
        </div>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard
          title="최근 본사 공지"
          right={
            <button type="button" onClick={() => onGoTab('notices')} className="inline-flex items-center gap-1 text-[12px] font-semibold text-blue-600 hover:underline">
              공지 쓰기 <ArrowRight className="h-3.5 w-3.5" />
            </button>
          }
        >
          {notices.length ? (
            <ul className="divide-y divide-slate-100">
              {notices.slice(0, 3).map((n) => (
                <li key={n.id} className="flex items-start gap-2 py-2">
                  <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-slate-800">{n.title}</p>
                    <p className="text-[11.5px] text-slate-400"><Time iso={n.created_date} /></p>
                  </div>
                  {n.pinned && <Pill tone="bg-blue-50 text-blue-600 border-blue-200" className="ml-auto shrink-0">고정</Pill>}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={Megaphone} title="등록된 공지가 없습니다" />
          )}
        </SectionCard>

        <SectionCard title="가맹 문의 채널" desc="가맹점 원장님이 들어오는 길">
          <ul className="space-y-2 text-[12.5px]">
            <li className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
              <span className="text-slate-600">가맹 신청 페이지</span>
              <Link to="/franchise/apply" className="font-mono text-[11.5px] font-semibold text-blue-600 hover:underline">#/franchise/apply</Link>
            </li>
            <li className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
              <span className="text-slate-600">가맹점 로그인</span>
              <Link to="/academy" className="font-mono text-[11.5px] font-semibold text-blue-600 hover:underline">#/academy</Link>
            </li>
            <li className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
              <span className="text-slate-600">본사 대시보드</span>
              <span className="font-mono text-[11.5px] font-semibold text-slate-500">#/hq</span>
            </li>
          </ul>
          <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-blue-50/60 px-3 py-2 text-[11.5px] leading-relaxed text-blue-800">
            <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            승인하면 가맹점 코드(KMC-000)와 전용 링크가 발급되고, 원장님은 그 코드로 바로 로그인할 수 있습니다.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}

