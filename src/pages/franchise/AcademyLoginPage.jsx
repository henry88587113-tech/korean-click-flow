import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, ChevronDown, KeyRound, Loader2 } from 'lucide-react';
import FranchiseHeader from '@/components/franchise/FranchiseHeader';
import { useFranchiseData } from '@/lib/franchise/useFranchiseData';
import { normalizeCode, openAcademySession } from '@/lib/franchise/hqAuth';
import { ACADEMY_STATUS } from '@/lib/franchise/constants';
import { inputClass } from '@/components/franchise/ui';

/**
 * AcademyLoginPage — 가맹점 코드 로그인 (#/academy)
 * 전용 링크로 들어오면(#/academy/join/KMC-001) 코드가 미리 채워지고 학원 이름이 보인다.
 */
export default function AcademyLoginPage() {
  const { code: codeParam } = useParams();
  const navigate = useNavigate();
  const { data, loading } = useFranchiseData(['academies', 'students']);
  const academies = data.academies || [];
  const [code, setCode] = useState(codeParam ? normalizeCode(codeParam) : '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDemo, setShowDemo] = useState(false);

  const preset = useMemo(() => {
    if (!codeParam) return null;
    const c = normalizeCode(codeParam);
    return academies.find((a) => a.code === c) || null;
  }, [codeParam, academies]);

  useEffect(() => {
    if (codeParam) setCode(normalizeCode(codeParam));
  }, [codeParam]);

  const demoAcademies = academies.filter((a) => a.demo);

  const enter = (raw) => {
    const target = normalizeCode(raw);
    if (!target) {
      setError('가맹점 코드를 입력해 주세요.');
      return;
    }
    const found = academies.find((a) => a.code === target);
    if (!found) {
      setError('등록된 가맹점 코드가 아닙니다. 코드를 다시 확인해 주세요.');
      return;
    }
    if (found.status === 'closed') {
      setError('종료된 가맹점입니다. 본사에 문의해 주세요.');
      return;
    }
    setBusy(true);
    openAcademySession(found.code);
    navigate('/academy/dashboard', { replace: true });
  };

  const submit = (e) => {
    e.preventDefault();
    setError('');
    enter(code);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <FranchiseHeader
        badge="가맹점"
        right={
          <>
            <Link to="/hq" className="rounded-full border border-white/15 px-2.5 py-1 text-[11.5px] font-semibold text-slate-200 hover:bg-white/10">
              본사
            </Link>
            <Link to="/" className="text-[12px] font-semibold text-slate-300 hover:text-white">홈</Link>
          </>
        }
      />

      <div className="mx-auto flex max-w-md flex-col px-4 py-10">
        {preset ? (
          <div className="rounded-2xl border border-blue-200 bg-white p-6 text-center shadow-sm">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <Building2 className="h-6 w-6" />
            </span>
            <p className="mt-3 text-[12px] font-semibold text-blue-600">가맹점 전용 입구</p>
            <h1 className="mt-1 text-[20px] font-bold text-slate-900">{preset.name}</h1>
            <p className="mt-1 text-[12.5px] text-slate-500">
              {preset.director_name} 원장 · {preset.region}
            </p>
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 font-mono text-[12px] font-semibold text-slate-600">
              <KeyRound className="h-3.5 w-3.5" /> {preset.code}
            </p>
            <button
              type="button"
              onClick={() => enter(preset.code)}
              className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-3 text-[14px] font-bold text-white hover:bg-blue-700"
            >
              가맹점 대시보드 들어가기 <ArrowRight className="h-4 w-4" />
            </button>
            <p className="mt-2 text-[11.5px] text-slate-400">이 링크를 아는 사람은 누구나 들어올 수 있으니 원장님께만 공유해 주세요.</p>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <KeyRound className="h-6 w-6" />
            </span>
            <h1 className="mt-3 text-center text-[20px] font-bold text-slate-900">가맹점 로그인</h1>
            <p className="mt-1 text-center text-[12.5px] leading-relaxed text-slate-500">
              본사에서 발급받은 가맹점 코드를 입력해 주세요.
              <br />
              예) KMC-001
            </p>
            <input
              className={`${inputClass} mt-4 text-center font-mono text-[18px] font-bold tracking-widest`}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="KMC-000"
              autoFocus
              aria-label="가맹점 코드"
            />
            {error && <p className="mt-2 text-center text-[12.5px] font-semibold text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={busy || loading}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-3 text-[14px] font-bold text-white hover:bg-blue-700 disabled:bg-slate-300"
            >
              {busy || loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              들어가기
            </button>
            <p className="mt-3 text-center text-[12px] text-slate-500">
              아직 가맹점이 아니신가요?{' '}
              <Link to="/franchise/apply" className="font-semibold text-blue-600 hover:underline">가맹 신청</Link>
            </p>
          </form>
        )}

        {demoAcademies.length > 0 && (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white">
            <button
              type="button"
              onClick={() => setShowDemo((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-[12.5px] font-semibold text-slate-600"
            >
              체험용 샘플 가맹점 코드 보기
              <ChevronDown className={`h-4 w-4 transition-transform ${showDemo ? 'rotate-180' : ''}`} />
            </button>
            {showDemo && (
              <ul className="border-t border-slate-100 px-2 py-2">
                {demoAcademies.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => enter(a.code)}
                      className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left hover:bg-slate-50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[13px] font-semibold text-slate-700">{a.name}</span>
                        <span className="block text-[11px] text-slate-400">
                          {ACADEMY_STATUS[a.status]?.label || a.status}{a.demo ? ' · 샘플' : ''}
                          {a.region ? ` · ${a.region}` : ''}
                        </span>
                      </span>
                      <span className="ml-2 shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11.5px] font-bold text-slate-600">{a.code}</span>
                    </button>
                  </li>
                ))}
                <li className="px-2 pb-1 pt-1 text-[11px] leading-relaxed text-slate-400">
                  샘플 가맹점은 이 브라우저에만 들어 있습니다. 실제 가맹점을 만들려면 본사에서 승인해 주세요.
                </li>
              </ul>
            )}
          </div>
        )}

        <div className="mt-5 flex items-center justify-between text-[12px]">
          <Link to="/" className="inline-flex items-center gap-1 text-slate-500 hover:text-blue-600">
            <ArrowLeft className="h-3.5 w-3.5" /> 홈으로
          </Link>
          <Link to="/hq" className="font-semibold text-slate-500 hover:text-blue-600">본사 담당자이신가요?</Link>
        </div>
      </div>
    </div>
  );
}
