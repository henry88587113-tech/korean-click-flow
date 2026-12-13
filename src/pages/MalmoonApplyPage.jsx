import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Clock, GraduationCap, Loader2, Send, Users } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { submitPlayonSalesLead } from "@/services/playonSalesLeadService";

/**
 * 말문클릭 한국어 수업·구독 상담 신청 페이지 (#/apply)
 * - 개인 / 기관(학원·회사·단체) 모두 받는다.
 * - ?ref=사원코드 를 90일간 기억해 두고, 통합 영업센터 sales_leads(type:'malmoonclick')로 보낸다.
 * - 영업센터에서 25% 정산 대상으로 집계된다.
 */

const REF_KEY = "malmoon_sales_ref_v1";
const REF_KEEP_MS = 90 * 24 * 60 * 60 * 1000;

function readRef() {
  const save = (code) => {
    try {
      localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }));
    } catch (e) { /* 저장 실패해도 진행 */ }
    return code;
  };
  try {
    const direct = new URLSearchParams(window.location.search).get("ref");
    if (direct) return save(direct);
    const hash = window.location.hash || "";
    const qi = hash.indexOf("?");
    if (qi >= 0) {
      const fromHash = new URLSearchParams(hash.slice(qi + 1)).get("ref");
      if (fromHash) return save(fromHash);
    }
    const saved = JSON.parse(localStorage.getItem(REF_KEY) || "null");
    if (saved && saved.code && Date.now() - Number(saved.at || 0) < REF_KEEP_MS) return saved.code;
  } catch (e) { /* 무시 */ }
  return "";
}

const APPLICANT_TYPES = [
  { id: "individual", label: "개인 학습자", en: "Individual", icon: Users },
  { id: "institution", label: "기관 · 학원 · 회사", en: "Institution", icon: GraduationCap },
];

const PROGRAMS = [
  "왕초보 · 한글 읽기",
  "초급 회화 · 생활 한국어",
  "중급 말하기 · 패턴 확장",
  "고급 토론 · 발표",
  "TOPIK 대비",
  "기관 단체 수업",
  "아직 모르겠어요",
];

const MODES = ["온라인 줌 수업", "대면 수업(경기도 고양)", "둘 다 / 미정"];

export default function MalmoonApplyPage() {
  const ref = useMemo(() => readRef(), []);
  const [form, setForm] = useState({
    name: "",
    contactType: "phone",
    contact: "",
    country: "",
    applicantType: "individual",
    program: PROGRAMS[0],
    classMode: MODES[0],
    preferredCallTime: "",
    memo: "",
    consent: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!form.name.trim()) return setError("이름을 입력해 주세요. (Name)");
    if (!form.contact.trim()) return setError("연락처(전화번호·이메일)를 입력해 주세요. (Contact)");
    if (form.contactType === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.contact.trim())) {
      return setError("이메일 형식을 확인해 주세요. (Check the email)");
    }
    if (form.contactType !== "email" && form.contact.replace(/[^0-9]/g, "").length < 6) {
      return setError("전화번호를 다시 확인해 주세요. (Check the phone number)");
    }
    if (!form.consent) return setError("개인정보 수집·이용에 동의해 주세요. (Consent required)");

    setBusy(true);
    const res = await submitPlayonSalesLead({
      name: form.name.trim(),
      phone: form.contact.trim(),
      contact: form.contact.trim(),
      contactType: form.contactType,
      country: form.country.trim(),
      applicantType: form.applicantType,
      program: form.program,
      classMode: form.classMode,
      preferredCallTime: form.preferredCallTime.trim(),
      memo: form.memo.trim(),
      refCode: ref,
      repName: "",
      lang: document.documentElement.lang || "ko",
      page: "malmoonclick_apply",
    });
    setBusy(false);
    if (res.ok) {
      setDone({ name: form.name.trim(), program: form.program });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setError(`신청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요. (${res.error || "error"})`);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <main>
        <section className="bg-gradient-to-br from-[#0b1d3f] via-[#122c4a] to-[#0a1b2e] text-white">
          <div className="mx-auto max-w-5xl px-4 py-12 md:py-16">
            <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-slate-300 hover:text-white">
              <ArrowLeft className="h-4 w-4" /> 말문클릭 홈으로
            </Link>
            <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-emerald-400/10 px-3 py-1.5 text-[11.5px] font-bold tracking-wide text-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              한국어 수업 · 구독 상담 신청 / Korean class consultation
            </span>
            <h1 className="mt-4 text-3xl font-black leading-tight tracking-tight md:text-4xl">
              개인도, 기관도 — 한국어 수업 상담을<br className="hidden md:block" /> 한 번에 신청하세요
            </h1>
            <p className="mt-3 max-w-2xl text-[14.5px] leading-relaxed text-slate-300">
              말문클릭은 교재로 배우고, 게임으로 반복하고, 줌 수업에서 직접 말하는 한국어 학습 플랫폼입니다.
              아래에 남겨 주시면 담당 선생님이 <b className="text-white">통화 가능한 시간</b>에 맞춰 연락드립니다.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {[
                ["01", "상담 신청", "이름·연락처·통화 가능 시간만 남기면 끝"],
                ["02", "수준·목표 확인", "무료 체험과 레벨 테스트로 시작점을 잡아요"],
                ["03", "수업 시작", "개인 1:1 또는 기관 단체 수업으로 진행"],
              ].map(([n, t, d]) => (
                <div key={n} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="text-[11px] font-black tracking-widest text-emerald-300">STEP {n}</div>
                  <div className="mt-1 text-sm font-bold">{t}</div>
                  <div className="mt-1 text-[12px] leading-relaxed text-slate-300">{d}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-3xl px-4 py-10 md:py-14">
          {done ? (
            <div className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="mt-4 text-2xl font-black text-slate-900">상담 신청이 접수되었습니다</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
                {done.name}님, <b>{done.program}</b> 과정으로 접수했어요.
                통화 가능한 시간에 맞춰 담당 선생님이 연락드립니다.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button asChild>
                  <Link to="/games">게임으로 먼저 체험하기</Link>
                </Button>
                <Button variant="outline" onClick={() => { setDone(null); setForm((p) => ({ ...p, memo: "", consent: false })); }}>
                  한 번 더 신청하기
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
              <h2 className="text-xl font-black tracking-tight text-slate-900">수업 상담 신청서</h2>
              <p className="mt-1 text-[12.5px] font-medium text-slate-500">
                * 표시는 꼭 필요한 항목입니다. 개인정보는 상담 목적으로만 사용합니다.
              </p>

              {error ? (
                <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-rose-700">
                  {error}
                </div>
              ) : null}

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">이름 *</span>
                  <Input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="홍길동 / Your name" maxLength={40} />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">국가 · 지역</span>
                  <Input value={form.country} onChange={(e) => set("country", e.target.value)} placeholder="대한민국 / Vietnam" maxLength={40} />
                </label>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">연락처 종류</span>
                  <select
                    value={form.contactType}
                    onChange={(e) => set("contactType", e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="phone">전화번호</option>
                    <option value="email">이메일</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">연락처 *</span>
                  <Input
                    value={form.contact}
                    onChange={(e) => set("contact", e.target.value)}
                    placeholder="010-0000-0000 / you@email.com"
                    maxLength={80}
                  />
                </label>
              </div>

              <div className="mt-4">
                <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">신청 유형 *</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {APPLICANT_TYPES.map((a) => {
                    const Icon = a.icon;
                    const on = form.applicantType === a.id;
                    return (
                      <button
                        type="button"
                        key={a.id}
                        onClick={() => set("applicantType", a.id)}
                        className={
                          "flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left transition " +
                          (on ? "border-emerald-400 bg-emerald-50 text-emerald-800 shadow-[0_0_0_3px_rgba(16,185,129,0.12)]" : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300")
                        }
                      >
                        <Icon className="h-4 w-4" />
                        <span className="text-[13px] font-bold">{a.label}</span>
                        <span className="ml-auto text-[10.5px] font-semibold text-slate-400">{a.en}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">관심 과정</span>
                  <select
                    value={form.program}
                    onChange={(e) => set("program", e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  >
                    {PROGRAMS.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">수업 방식</span>
                  <select
                    value={form.classMode}
                    onChange={(e) => set("classMode", e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
                  >
                    {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </label>
              </div>

              <label className="mt-4 block">
                <span className="mb-1.5 flex items-center gap-1.5 text-[12.5px] font-bold text-slate-600">
                  <Clock className="h-3.5 w-3.5" /> 통화 가능한 시간
                </span>
                <Input
                  value={form.preferredCallTime}
                  onChange={(e) => set("preferredCallTime", e.target.value)}
                  placeholder="예) 평일 저녁 7~9시, 주말 오전"
                  maxLength={60}
                />
                <span className="mt-1 block text-[11px] font-medium text-slate-400">담당 선생님이 이 시간에 맞춰 전화드립니다.</span>
              </label>

              <label className="mt-4 block">
                <span className="mb-1.5 block text-[12.5px] font-bold text-slate-600">문의 내용</span>
                <Textarea
                  value={form.memo}
                  onChange={(e) => set("memo", e.target.value)}
                  rows={3}
                  maxLength={400}
                  placeholder="예) 베트남에서 한국어를 배우고 있어요. TOPIK 3급이 목표입니다. / We need a class for 12 employees."
                />
              </label>

              <label className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                <input
                  type="checkbox"
                  checked={form.consent}
                  onChange={(e) => set("consent", e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-emerald-500"
                />
                <span className="text-[11.8px] leading-relaxed text-slate-600">
                  상담과 수업 안내를 위해 이름·연락처를 수집·이용하는 것에 동의합니다. (보관 1년, 말문클릭 본사만 열람)
                </span>
              </label>

              <Button type="submit" disabled={busy} className="mt-5 w-full bg-emerald-500 py-6 text-[15px] font-black text-white hover:bg-emerald-400">
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                {busy ? "보내는 중…" : "상담 신청 보내기"}
              </Button>
              {ref ? (
                <p className="mt-3 text-center text-[11px] font-semibold text-slate-400">
                  추천 코드 <span className="font-mono text-emerald-600">{ref}</span> 로 접수됩니다.
                </p>
              ) : null}
            </form>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
