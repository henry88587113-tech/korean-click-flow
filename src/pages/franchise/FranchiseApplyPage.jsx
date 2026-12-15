import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Building2, CalendarDays, CheckCircle2, GraduationCap, Loader2,
  Send, Sparkles, Users, Wallet, Gamepad2, Bot,
} from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import { saveRow, uid, todayIso } from '@/lib/franchise/store';
import { OVERSEAS_REGIONS, REGIONS_KR } from '@/lib/franchise/constants';
import { Field, inputClass } from '@/components/franchise/ui';

/**
 * FranchiseApplyPage — 말문클릭 한국어 가맹점 신청 (#/franchise/apply, #/academy/apply)
 *
 * 접수하면 academy_applications 에 저장되고, 본사 대시보드 '가맹 신청'에 바로 나타난다.
 * (서버 쓰기가 막힌 환경에서는 이 브라우저에 저장되고 화면에 그 사실을 알린다)
 */

const BENEFITS = [
  {
    icon: Gamepad2,
    title: '게임으로 배우는 한국어 교재',
    desc: '타이핑·빈칸·문장 순서·받아쓰기 등 13종 게임을 수업과 숙제에 그대로 씁니다.',
  },
  {
    icon: Bot,
    title: 'AI 아바타 선생님 ‘민준’',
    desc: '학생이 원장님 없이도 한국어로 말하는 연습을 합니다. 발음·문장 교정까지.',
  },
  {
    icon: Wallet,
    title: '원장님 업무를 줄이는 대시보드',
    desc: '학생 명단·출석·숙제·성장 그래프·학부모 카톡 문구까지 한 화면에서.',
  },
];

const WHY_POINTS = [
  { icon: Users, title: '외국인 학생 관리', desc: '국적·급수·반별 명단과 출석을 한눈에' },
  { icon: CalendarDays, title: '숙제·미완료 알림', desc: '게임 숙제를 내고, 안 한 학생만 골라 안내' },
  { icon: Sparkles, title: '학습 효과 증명', desc: '주차별 점수 상승 그래프로 학부모 상담' },
  { icon: BadgeCheck, title: '본사 브랜드·교재 지원', desc: '말문클릭 교재·게임·AI를 그대로 사용' },
];

export default function FranchiseApplyPage() {
  const [form, setForm] = useState({
    academy_name: '',
    director_name: '',
    phone: '',
    email: '',
    scope: '국내',
    region: '',
    region_etc: '',
    student_count: '',
    target_start: todayIso(),
    has_korean_class: 'yes',
    message: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(null);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const regions = form.scope === '해외' ? OVERSEAS_REGIONS : REGIONS_KR;

  const validate = useMemo(
    () => () => {
      if (!form.academy_name.trim()) return '학원·센터 이름을 입력해 주세요.';
      if (!form.director_name.trim()) return '원장님 성함을 입력해 주세요.';
      if (!/^[\d+\-() ]{8,}$/.test(form.phone.trim())) return '연락처를 정확히 입력해 주세요.';
      if (!form.region) return '지역을 선택해 주세요.';
      return '';
    },
    [form]
  );

  const submit = async (e) => {
    e.preventDefault();
    const bad = validate();
    if (bad) {
      setError(bad);
      return;
    }
    setBusy(true);
    setError('');
    const regionLabel = form.region === '기타 해외' || form.region === '기타'
      ? `${form.region}${form.region_etc ? ` (${form.region_etc})` : ''}`
      : form.region;
    const row = {
      id: uid('app'),
      academy_name: form.academy_name.trim(),
      director_name: form.director_name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      region: regionLabel,
      scope: form.scope,
      student_count: Number(form.student_count) || 0,
      target_start: form.target_start,
      has_korean_class: form.has_korean_class,
      message: form.message.trim(),
      status: 'pending',
      code: '',
      source: 'franchise_apply_page',
      created_date: new Date().toISOString(),
    };
    try {
      const mode = await saveRow('applications', row);
      setSaved({ ...row, _savedMode: mode });
    } catch (err) {
      setError('접수 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <main>
        <section className="bg-gradient-to-b from-[#0e2a5c] to-[#0a1733] px-4 py-12 text-center md:py-16">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-[12px] font-semibold text-blue-200">
            <Building2 className="h-3.5 w-3.5" /> 말문클릭 한국어 가맹점 파트너 모집
          </span>
          <h1 className="mx-auto mt-4 max-w-3xl text-[26px] font-bold leading-snug text-white md:text-[34px]">
            외국인 학생을 가르치는 학원이라면,
            <br className="hidden sm:block" /> 말문클릭과 함께 한국어 수업을 완성하세요
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-[13.5px] leading-relaxed text-slate-300 md:text-[15px]">
            한국어 학원·다문화센터·글로벌 한국어 교습소를 위한 가맹 프로그램입니다.
            원장님은 학생 관리에만 집중하고, 교재·게임·AI·숙제·성장 리포트는 말문클릭이 맡습니다.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-[12.5px] text-slate-300">
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">🇰🇷 국내 다문화·어학원</span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">🌏 해외 K-어학원</span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">💻 온라인 한국어 교습소</span>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-10 md:py-14">
          <div className="grid gap-3 sm:grid-cols-3">
            {BENEFITS.map((b) => (
              <div key={b.title} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <b.icon className="h-5 w-5" />
                </span>
                <h3 className="mt-3 text-[14px] font-bold text-slate-800">{b.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">{b.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {WHY_POINTS.map((p) => (
              <div key={p.title} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-500 shadow-sm">
                  <p.icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[13px] font-bold text-slate-700">{p.title}</p>
                  <p className="text-[12px] text-slate-500">{p.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-slate-100 bg-slate-50 px-4 py-10 md:py-14">
          <div className="mx-auto max-w-2xl">
            {saved ? (
              <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <h2 className="mt-3 text-[20px] font-bold text-slate-900">가맹 신청이 접수되었습니다</h2>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
                  {saved.academy_name} · {saved.director_name} 원장님
                  <br />
                  본사에서 확인 후 2영업일 안에 연락드립니다.
                </p>
                <div className="mx-auto mt-4 max-w-xs rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-[12px] text-slate-600">
                  <p><span className="font-semibold text-slate-500">접수 번호</span> {saved.id}</p>
                  <p className="mt-0.5"><span className="font-semibold text-slate-500">도입 희망일</span> {saved.target_start || '-'}</p>
                  <p className="mt-0.5 text-[11.5px] text-slate-400">
                    {saved._savedMode === 'cloud'
                      ? '본사 대시보드에 실시간으로 표시됩니다.'
                      : '이 브라우저에 접수되었습니다. 본사 화면(같은 브라우저)에서 바로 확인할 수 있습니다.'}
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <Link to="/" className="rounded-xl border border-slate-200 px-4 py-2 text-[13px] font-semibold text-slate-600 hover:bg-slate-50">
                    홈으로
                  </Link>
                  <Link to="/academy" className="rounded-xl bg-blue-600 px-4 py-2 text-[13px] font-bold text-white hover:bg-blue-700">
                    가맹점 로그인
                  </Link>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-blue-600" />
                  <h2 className="text-[18px] font-bold text-slate-900">가맹점 신청서</h2>
                </div>
                <p className="mt-1 text-[12.5px] text-slate-500">
                  아래 내용만 알려 주시면 본사에서 조건을 정리해 연락드립니다. (5분이면 끝납니다)
                </p>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Field label="학원·센터 이름" required>
                    <input className={inputClass} value={form.academy_name} onChange={set('academy_name')} placeholder="예) 한빛 한국어학원" />
                  </Field>
                  <Field label="원장님 성함" required>
                    <input className={inputClass} value={form.director_name} onChange={set('director_name')} placeholder="예) 김민정" />
                  </Field>
                  <Field label="연락처" required hint="전화·카톡으로 연락드립니다">
                    <input className={inputClass} value={form.phone} onChange={set('phone')} placeholder="010-0000-0000" inputMode="tel" />
                  </Field>
                  <Field label="이메일">
                    <input className={inputClass} type="email" value={form.email} onChange={set('email')} placeholder="academy@example.com" />
                  </Field>
                  <Field label="지역" required>
                    <div className="flex gap-1.5">
                      <select
                        className={`${inputClass} w-24 shrink-0`}
                        value={form.scope}
                        onChange={(e) => setForm((f) => ({ ...f, scope: e.target.value, region: '' }))}
                        aria-label="국내·해외"
                      >
                        <option>국내</option>
                        <option>해외</option>
                      </select>
                      <select className={inputClass} value={form.region} onChange={set('region')}>
                        <option value="">선택</option>
                        {regions.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                  </Field>
                  <Field label="현재 학생 수">
                    <input className={inputClass} value={form.student_count} onChange={set('student_count')} inputMode="numeric" placeholder="예) 24" />
                  </Field>
                  {form.region.includes('기타') && (
                    <Field label="지역 상세">
                      <input className={inputClass} value={form.region_etc} onChange={set('region_etc')} placeholder="도시·국가" />
                    </Field>
                  )}
                  <Field label="도입 희망일">
                    <input className={inputClass} type="date" value={form.target_start} onChange={set('target_start')} />
                  </Field>
                  <Field label="현재 한국어 수업">
                    <select className={inputClass} value={form.has_korean_class} onChange={set('has_korean_class')}>
                      <option value="yes">하고 있어요</option>
                      <option value="planned">준비 중이에요</option>
                      <option value="no">아직 없어요</option>
                    </select>
                  </Field>
                  <div className="sm:col-span-2">
                    <Field label="하고 싶으신 말씀" hint="학생 구성, 운영 시간, 필요한 기능 등을 자유롭게 적어 주세요">
                      <textarea className={`${inputClass} min-h-[92px] resize-y`} value={form.message} onChange={set('message')} placeholder="예) 베트남·중국 결혼이주 여성 반 2개, 주 3회 저녁 수업. 숙제 관리와 학부모 상담 문구를 주로 쓰고 싶어요." />
                    </Field>
                  </div>
                </div>

                {error && <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[12.5px] font-semibold text-rose-600">{error}</p>}

                <button
                  type="submit"
                  disabled={busy}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14px] font-bold text-white transition hover:bg-blue-700 disabled:bg-slate-300"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  가맹 신청서 보내기
                </button>
                <p className="mt-2 text-center text-[11.5px] text-slate-400">
                  신청만으로 비용이 발생하지 않습니다. 조건은 본사와 상담 후 확정됩니다.
                </p>

                <div className="mt-4 flex items-center justify-center gap-3 border-t border-slate-100 pt-3 text-[12.5px]">
                  <Link to="/academy" className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline">
                    이미 가맹점이신가요? <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <span className="text-slate-200">|</span>
                  <Link to="/apply" className="text-slate-500 hover:text-blue-600">수업 상담 신청</Link>
                </div>
              </form>
            )}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
