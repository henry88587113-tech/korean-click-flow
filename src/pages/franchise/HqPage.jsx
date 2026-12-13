import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ClipboardCheck, LayoutDashboard, LogOut, Megaphone, Receipt, ShieldCheck } from 'lucide-react';
import FranchiseHeader from '@/components/franchise/FranchiseHeader';
import HqPinGate from '@/components/franchise/HqPinGate';
import { useAuth } from '@/lib/AuthContext';
import { isAdminEmail } from '@/lib/firebase';
import { closeHqSession, openHqSession, readHqSession } from '@/lib/franchise/hqAuth';
import { useFranchiseData } from '@/lib/franchise/useFranchiseData';
import { ensureSeedOnce } from '@/lib/franchise/ensureSeed';
import { StorageNote } from '@/components/franchise/ui';
import HqOverview from '@/components/franchise/hq/HqOverview';
import HqApplications from '@/components/franchise/hq/HqApplications';
import HqAcademies from '@/components/franchise/hq/HqAcademies';
import HqNotices from '@/components/franchise/hq/HqNotices';
import HqBilling from '@/components/franchise/hq/HqBilling';

/**
 * HqPage — 말문클릭 본사(HQ) 대시보드  (#/hq, #/admin/hq)
 *
 * 들어가는 길 2가지
 *  1) 본사 접속 번호 88587113 (해시 비교, PIN 화면)
 *  2) 관리자 계정 로그인 (henry88587113@gmail.com 등) → PIN 없이 바로
 */
const TABS = [
  { id: 'overview', label: '본사 현황', icon: LayoutDashboard },
  { id: 'applications', label: '가맹 신청', icon: ClipboardCheck },
  { id: 'academies', label: '가맹점 관리', icon: Building2 },
  { id: 'billing', label: '가맹비·로열티', icon: Receipt },
  { id: 'notices', label: '본사 공지', icon: Megaphone },
];

export default function HqPage() {
  const { user } = useAuth();
  const admin = isAdminEmail(user?.email) || user?.role === 'admin';
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (admin) {
      openHqSession('admin');
      setEntered(true);
      return;
    }
    setEntered(!!readHqSession());
  }, [admin]);

  if (!entered) {
    return (
      <div className="min-h-screen bg-slate-50">
        <FranchiseHeader badge="본사(HQ)" right={<Link to="/" className="text-[12px] font-semibold text-slate-300 hover:text-white">홈으로</Link>} />
        <HqPinGate onSuccess={() => setEntered(true)} />
      </div>
    );
  }

  return <HqWorkspace admin={admin} onLeave={() => { closeHqSession(); setEntered(false); }} />;
}

function HqWorkspace({ admin, onLeave }) {
  const [tab, setTab] = useState('overview');
  const { data, loading, cloudOk, localCount, updatedAt, reload } = useFranchiseData([
    'applications', 'academies', 'students', 'attendance', 'invoices', 'notices', 'learning',
  ]);

  // 본사 화면을 처음 열 때만 샘플 가맹점을 이 브라우저에 넣는다.
  // (가맹 신청·가맹점 로그인 화면에는 샘플을 만들지 않는다 → 실제 원장님 화면을 지키기 위해)
  useEffect(() => {
    if (ensureSeedOnce()) reload({ quiet: true });
  }, [reload]);

  const pendingCount = (data.applications || []).filter((a) => a.status === 'pending').length;

  return (
    <div className="min-h-screen bg-slate-50">
      <FranchiseHeader
        badge="본사(HQ)"
        right={
          <>
            <span className="hidden items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-blue-100 sm:inline-flex">
              <ShieldCheck className="h-3.5 w-3.5" /> {admin ? '관리자 로그인' : 'PIN 접속'}
            </span>
            <Link to="/academy" className="rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-slate-200 hover:bg-white/10">
              가맹점 화면
            </Link>
            <button
              type="button"
              onClick={onLeave}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-slate-200 hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" /> 나가기
            </button>
          </>
        }
      />

      <div className="mx-auto max-w-6xl px-4 py-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-[22px] font-bold text-slate-900">말문클릭 본사</h1>
            <p className="mt-0.5 text-[12.5px] text-slate-500">
              가맹점 승인·관리, 가맹비·로열티 정산, 본사 공지까지 한 화면에서 처리합니다.
            </p>
          </div>
          <StorageNote cloudOk={cloudOk} localCount={localCount} updatedAt={updatedAt} onReload={reload} loading={loading} />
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
                {t.id === 'applications' && pendingCount > 0 && (
                  <span className={`ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${active ? 'bg-white text-blue-600' : 'bg-rose-500 text-white'}`}>
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-4">
          {loading && !(data.applications || []).length ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-800" />
            </div>
          ) : (
            <>
              {tab === 'overview' && <HqOverview data={data} onGoTab={setTab} />}
              {tab === 'applications' && <HqApplications data={data} reload={reload} />}
              {tab === 'academies' && <HqAcademies data={data} reload={reload} />}
              {tab === 'billing' && <HqBilling data={data} reload={reload} />}
              {tab === 'notices' && <HqNotices data={data} reload={reload} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
