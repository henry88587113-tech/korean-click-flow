import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot, Building2, CalendarCheck, ClipboardList, LayoutDashboard, LogOut, MessageSquare, TrendingUp, Users,
} from 'lucide-react';
import FranchiseHeader from '@/components/franchise/FranchiseHeader';
import { CopyButton, StorageNote, Pill } from '@/components/franchise/ui';
import { ACADEMY_STATUS, academyLink } from '@/lib/franchise/constants';
import { closeAcademySession, readAcademySession } from '@/lib/franchise/hqAuth';
import { useFranchiseData } from '@/lib/franchise/useFranchiseData';
import HomeTab from '@/components/franchise/academy/HomeTab';
import StudentsTab from '@/components/franchise/academy/StudentsTab';
import AttendanceTab from '@/components/franchise/academy/AttendanceTab';
import HomeworkTab from '@/components/franchise/academy/HomeworkTab';
import GrowthTab from '@/components/franchise/academy/GrowthTab';
import ConsultTab from '@/components/franchise/academy/ConsultTab';
import AiEscapeTab from '@/components/franchise/academy/AiEscapeTab';

/**
 * AcademyDashboardPage — 가맹점 원장님 대시보드 (#/academy/dashboard)
 * 코드 세션이 없으면 로그인 화면으로 보낸다.
 */
const TABS = [
  { id: 'home', label: '홈', icon: LayoutDashboard },
  { id: 'students', label: '학생', icon: Users },
  { id: 'attendance', label: '출석', icon: CalendarCheck },
  { id: 'homework', label: '숙제', icon: ClipboardList },
  { id: 'growth', label: '성장', icon: TrendingUp },
  { id: 'consult', label: '상담', icon: MessageSquare },
  { id: 'ai', label: 'AI·방탈출', icon: Bot },
];

export default function AcademyDashboardPage() {
  const navigate = useNavigate();
  const [code, setCode] = useState(readAcademySession());
  const [tab, setTab] = useState('home');
  const { data, loading, cloudOk, localCount, updatedAt, reload } = useFranchiseData();

  useEffect(() => {
    const current = readAcademySession();
    setCode(current);
    if (!current) navigate('/academy', { replace: true });
  }, [navigate]);

  const academy = useMemo(() => (data.academies || []).find((a) => a.code === code), [data.academies, code]);

  const leave = () => {
    closeAcademySession();
    navigate('/academy', { replace: true });
  };

  if (!code) return null;

  if (loading && !academy) {
    return (
      <div className="min-h-screen bg-slate-50">
        <FranchiseHeader badge="가맹점" />
        <div className="flex h-72 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-800" />
        </div>
      </div>
    );
  }

  if (!academy) {
    return (
      <div className="min-h-screen bg-slate-50">
        <FranchiseHeader badge="가맹점" />
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <Building2 className="mx-auto h-8 w-8 text-slate-300" />
          <h1 className="mt-3 text-[18px] font-bold text-slate-800">가맹점을 찾을 수 없습니다</h1>
          <p className="mt-1 text-[13px] text-slate-500">
            코드 <span className="font-mono font-semibold">{code}</span> 가 이 브라우저에서 확인되지 않습니다.
            <br />
            본사에서 승인된 코드인지 확인해 주세요.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <button type="button" onClick={leave} className="rounded-xl bg-blue-600 px-4 py-2 text-[13px] font-bold text-white hover:bg-blue-700">
              코드 다시 입력
            </button>
            <Link to="/franchise/apply" className="rounded-xl border border-slate-200 px-4 py-2 text-[13px] font-semibold text-slate-600 hover:bg-white">
              가맹 신청
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <FranchiseHeader
        badge="가맹점"
        right={
          <>
            <span className="hidden rounded-full border border-white/15 px-2.5 py-1 font-mono text-[11.5px] font-bold text-blue-100 sm:inline-flex">
              {academy.code}
            </span>
            <Link to="/hq" className="rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-slate-200 hover:bg-white/10">본사</Link>
            <button type="button" onClick={leave} className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-slate-200 hover:bg-white/10">
              <LogOut className="h-3.5 w-3.5" /> 나가기
            </button>
          </>
        }
      />

      <div className="mx-auto max-w-6xl px-4 py-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-bold text-slate-900">{academy.name}</h1>
              <Pill tone={ACADEMY_STATUS[academy.status]?.tone}>{ACADEMY_STATUS[academy.status]?.label || academy.status}</Pill>
              {academy.demo && <Pill tone="bg-slate-100 text-slate-500 border-slate-200">샘플</Pill>}
            </div>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              {academy.director_name} 원장 · {academy.region} · 가맹일 {academy.joined_at || '-'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-500">전용 링크</span>
              <CopyButton text={academyLink(academy.code)} label="복사" />
            </div>
            <StorageNote cloudOk={cloudOk} localCount={localCount} updatedAt={updatedAt} onReload={reload} loading={loading} />
          </div>
        </div>

        <div className="mt-4 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition ${
                  active ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                }`}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          {tab === 'home' && <HomeTab academy={academy} data={data} onGoTab={setTab} />}
          {tab === 'students' && <StudentsTab academy={academy} data={data} reload={reload} />}
          {tab === 'attendance' && <AttendanceTab academy={academy} data={data} reload={reload} />}
          {tab === 'homework' && <HomeworkTab academy={academy} data={data} reload={reload} />}
          {tab === 'growth' && <GrowthTab academy={academy} data={data} />}
          {tab === 'consult' && <ConsultTab academy={academy} data={data} reload={reload} />}
          {tab === 'ai' && <AiEscapeTab academy={academy} data={data} reload={reload} />}
        </div>
      </div>
    </div>
  );
}
