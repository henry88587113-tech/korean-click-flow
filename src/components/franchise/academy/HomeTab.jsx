import React, { useMemo } from 'react';
import {
  ArrowRight, Bot, CalendarCheck, ClipboardList, Megaphone, MessageSquare, Pin, Receipt,
  TrendingUp, Users, Wallet,
} from 'lucide-react';
import { EmptyState, KpiCard, Pill, SectionCard, Time } from '@/components/franchise/ui';
import { formatKrw } from '@/lib/franchise/store';
import {
  attendanceOf, attendanceRate, currentMonth, homeworkOf, homeworkStatus, invoicesOf,
  studentsOf, weeklySeries,
} from '@/lib/franchise/stats';

const GOALS = [
  { tab: 'students', icon: Users, title: '외국인 학생 명단', desc: '국적·급수·반별로 정리', tone: 'bg-blue-50 text-blue-600' },
  { tab: 'attendance', icon: CalendarCheck, title: '출석 관리', desc: '오늘 출석을 3초에', tone: 'bg-emerald-50 text-emerald-600' },
  { tab: 'homework', icon: ClipboardList, title: '게임 숙제·미완료', desc: '안 한 학생만 골라 안내', tone: 'bg-amber-50 text-amber-600' },
  { tab: 'growth', icon: TrendingUp, title: '학습 성장 그래프', desc: '학부모 상담 자료', tone: 'bg-indigo-50 text-indigo-600' },
  { tab: 'consult', icon: MessageSquare, title: '카톡 상담 문구', desc: '복사해서 바로 전송', tone: 'bg-rose-50 text-rose-600' },
  { tab: 'ai', icon: Bot, title: 'AI 민준·방탈출', desc: '말하기 과제 배정', tone: 'bg-violet-50 text-violet-600' },
];

/**
 * HomeTab — 가맹점 첫 화면: 오늘 할 일과 5대 고충 바로가기
 */
export default function HomeTab({ academy, data, onGoTab }) {
  const students = studentsOf(data.students || [], academy.code);
  const attendance = data.attendance || [];
  const homework = homeworkOf(data.homework || [], academy.code);
  const results = data.homeworkResults || [];
  const invoices = invoicesOf(data.invoices || [], academy.code);
  const notices = data.notices || [];

  const attRate = attendanceRate(attendanceOf(attendance, academy.code, students.map((s) => s.id)));
  const hwStats = homework.map((h) => homeworkStatus(h, results, students));
  const hwAvg = hwStats.length ? Math.round(hwStats.reduce((s, x) => s + x.rate, 0) / hwStats.length) : null;
  const pendingStudents = hwStats.reduce((s, x) => s + x.pending.length, 0);
  const series = weeklySeries(data.learning || [], academy.code);
  const thisWeek = series[series.length - 1];

  const month = currentMonth();
  const invoice = invoices.find((i) => i.month === month);

  const sortedNotices = useMemo(
    () =>
      notices.slice().sort((a, b) => {
        if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
        return String(b.created_date || '').localeCompare(String(a.created_date || ''));
      }),
    [notices]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="재원생" value={`${students.length}명`} hint={`${new Set(students.map((s) => s.class_name)).size}개 반`} icon={Users} tone="blue" onClick={() => onGoTab('students')} />
        <KpiCard label="전체 출석률" value={attRate == null ? '-' : `${attRate}%`} hint="누적 기록 기준" icon={CalendarCheck} tone="emerald" onClick={() => onGoTab('attendance')} />
        <KpiCard label="숙제 완료율" value={hwAvg == null ? '-' : `${hwAvg}%`} hint={pendingStudents ? `미완료 ${pendingStudents}건` : '배정한 숙제 기준'} icon={ClipboardList} tone={hwAvg != null && hwAvg < 60 ? 'amber' : 'indigo'} onClick={() => onGoTab('homework')} />
        <KpiCard label="이번 주 평균" value={thisWeek ? `${thisWeek.avg}점` : '-'} hint={thisWeek ? `학습 ${thisWeek.minutes}분` : '아직 기록 없음'} icon={TrendingUp} tone="violet" onClick={() => onGoTab('growth')} />
      </div>

      <SectionCard
        title="본사 공지"
        desc="본사에서 보낸 안내입니다."
        right={<Pill tone="bg-slate-100 text-slate-500 border-slate-200">{sortedNotices.length}건</Pill>}
      >
        {sortedNotices.length === 0 ? (
          <EmptyState icon={Megaphone} title="본사 공지가 없습니다" />
        ) : (
          <ul className="space-y-1.5">
            {sortedNotices.slice(0, 3).map((n) => (
              <li key={n.id} className="rounded-xl border border-slate-200 px-3 py-2">
                <details>
                  <summary className="flex cursor-pointer list-none items-center gap-1.5">
                    {n.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-blue-500" />}
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-800">{n.title}</span>
                    <span className="shrink-0 text-[11px] text-slate-400"><Time iso={n.created_date} /></span>
                  </summary>
                  <p className="mt-1.5 whitespace-pre-line rounded-lg bg-slate-50 px-2.5 py-2 text-[12px] leading-relaxed text-slate-600">{n.body}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <div>
        <h2 className="mb-2 text-[14px] font-bold text-slate-800">원장님, 오늘 이것부터 하세요</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {GOALS.map((g) => (
            <button
              key={g.tab}
              type="button"
              onClick={() => onGoTab(g.tab)}
              className="group flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition hover:border-blue-300 hover:shadow"
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${g.tone}`}>
                <g.icon className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-slate-800">{g.title}</span>
                <span className="mt-0.5 block text-[11px] leading-tight text-slate-400">{g.desc}</span>
              </span>
              <ArrowRight className="ml-auto h-4 w-4 shrink-0 text-slate-200 transition group-hover:text-blue-500" />
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <SectionCard title="이번 달 정산" desc={`${Number(month.slice(5, 7))}월분`}>
          {invoice ? (
            <div className="space-y-2">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[11.5px] text-slate-400">청구 금액</p>
                  <p className="text-[22px] font-bold text-slate-900">{formatKrw(invoice.total)}</p>
                  <p className="text-[11px] text-slate-400">월 관리비 {formatKrw(invoice.base_fee)} + 로열티 {formatKrw(invoice.royalty)} ({invoice.students || 0}명)</p>
                </div>
                <Pill tone={invoice.status === 'paid' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'}>
                  {invoice.status === 'paid' ? '정산 완료' : '입금 전'}
                </Pill>
              </div>
              <p className="text-[11px] text-slate-400">납기 {invoice.due_date || '-'} · 세금계산서는 본사에서 발행합니다.</p>
            </div>
          ) : (
            <EmptyState icon={Receipt} title="이번 달 청구서가 없습니다" desc="본사에서 청구서를 만들면 여기에 표시됩니다." />
          )}
        </SectionCard>

        <SectionCard title="가맹점 정보" desc="본사에 등록된 내용">
          <dl className="space-y-1.5 text-[12.5px]">
            <div className="flex justify-between"><dt className="text-slate-400">가맹점 코드</dt><dd className="font-mono font-bold text-slate-700">{academy.code}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">원장님</dt><dd className="text-slate-700">{academy.director_name}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">지역</dt><dd className="text-slate-700">{academy.region}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">가맹일</dt><dd className="text-slate-700">{academy.joined_at || '-'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">월 관리비</dt><dd className="text-slate-700">{formatKrw(academy.plan?.monthly_fee)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-400">학생당 로열티</dt><dd className="text-slate-700">{formatKrw(academy.plan?.royalty_per_student)}</dd></div>
          </dl>
          <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-400">
            <Wallet className="h-3 w-3" /> 조건 변경은 본사에 문의해 주세요.
          </p>
        </SectionCard>
      </div>
    </div>
  );
}
