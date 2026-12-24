import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CAREER_CATEGORIES, INQUIRY_STATUSES } from "@/lib/careerCenter";
import {
  adminDeleteCareerInquiry,
  adminDeleteJob,
  adminLoadCareerInquiries,
  adminLoadCareerProfiles,
  adminSaveJob,
  adminUpdateCareerInquiry,
  loadJobs,
} from "@/lib/careerCenterService";

function fmtDate(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "—";
  try { return new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return "—"; }
}

const EMPTY_JOB = { title: "", company: "", country: "", category: "other", region: "", description: "", apply_url: "", deadline: "", source: "", active: true, manualClosed: false };

/**
 * 💼 말문클릭 취업센터 관리 (관리자 · #/admin?section=career)
 *   ① 기업 면접 문의 — career_inquiries 확인·상태 변경·삭제 (연결은 관리자가 직접)
 *   ② 인재 풀 — 공개 동의한 학생 카드·검증 상태 확인
 *   ③ 구인구직 공고 — 직접 등록/수정/삭제 (외부 자동 크롤링 금지)
 */
export default function AdminCareerSection() {
  const [tab, setTab] = useState("inquiries");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [inquiries, setInquiries] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [jobForm, setJobForm] = useState(EMPTY_JOB);
  const [editingJobId, setEditingJobId] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [inq, prof, jobList] = await Promise.all([
        adminLoadCareerInquiries(),
        adminLoadCareerProfiles(),
        loadJobs(),
      ]);
      setInquiries(inq || []);
      setProfiles(prof || []);
      setJobs(jobList || []);
    } catch (e) {
      setError("취업센터 데이터를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const kpi = useMemo(() => ({
    inquiries: inquiries.length,
    newInquiries: inquiries.filter((i) => i.status === "new").length,
    publicTalent: profiles.filter((p) => p.public_consent).length,
    verifiedTalent: profiles.filter((p) => p.public_consent && p.verified).length,
    jobs: jobs.filter((j) => j.active).length,
  }), [inquiries, profiles, jobs]);

  const flash = (text) => {
    setNotice(text);
    setTimeout(() => setNotice(""), 2600);
  };

  const changeInquiryStatus = async (inq, status) => {
    if (busy) return;
    setBusy(inq.id);
    try {
      const res = await adminUpdateCareerInquiry(inq.id, { status });
      if (!res.ok) { setError(`상태 변경 실패: ${res.error}`); return; }
      setInquiries((prev) => prev.map((x) => (x.id === inq.id ? { ...x, status } : x)));
      flash("✓ 문의 상태를 변경했습니다.");
    } finally { setBusy(""); }
  };

  const removeInquiry = async (inq) => {
    if (busy) return;
    if (!window.confirm(`${inq.company_name} 문의를 삭제할까요?`)) return;
    setBusy(inq.id);
    try {
      const res = await adminDeleteCareerInquiry(inq.id);
      if (!res.ok) { setError(`삭제 실패: ${res.error}`); return; }
      setInquiries((prev) => prev.filter((x) => x.id !== inq.id));
      flash("🧹 문의를 삭제했습니다.");
    } finally { setBusy(""); }
  };

  const setJobField = (k, v) => setJobForm((f) => ({ ...f, [k]: v }));
  const resetJobForm = () => { setJobForm(EMPTY_JOB); setEditingJobId(""); };

  const editJob = (job) => {
    setEditingJobId(job.id);
    setJobForm({
      title: job.title || "", company: job.company || "", country: job.country || "", category: job.category || "other",
      region: job.region || "", description: job.description || "", apply_url: job.apply_url || "",
      deadline: job.deadline || "", source: job.source || "", active: job.active !== false,
      manualClosed: job.manualClosed === true,
    });
    setTab("jobs");
  };

  const saveJob = async () => {
    if (busy) return;
    if (!String(jobForm.title || "").trim()) { setError("공고 제목을 입력해 주세요."); return; }
    setBusy("job");
    setError("");
    try {
      const res = await adminSaveJob(jobForm, editingJobId);
      if (!res.ok) { setError(`공고 저장 실패: ${res.error}`); return; }
      resetJobForm();
      const list = await loadJobs();
      setJobs(list || []);
      flash(editingJobId ? "✓ 공고를 수정했습니다." : "✓ 공고를 등록했습니다.");
    } finally { setBusy(""); }
  };

  const removeJob = async (job) => {
    if (busy) return;
    if (!window.confirm(`"${job.title}" 공고를 삭제할까요?`)) return;
    setBusy(job.id);
    try {
      const res = await adminDeleteJob(job.id);
      if (!res.ok) { setError(`삭제 실패: ${res.error}`); return; }
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      if (editingJobId === job.id) resetJobForm();
      flash("🧹 공고를 삭제했습니다.");
    } finally { setBusy(""); }
  };

  const STATUS_CLS = {
    new: "bg-rose-100 text-rose-700",
    contacted: "bg-emerald-100 text-emerald-700",
    closed: "bg-slate-100 text-slate-500",
  };

  return (
    <div data-testid="admin-career" data-loaded={loading ? "0" : "1"} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h3 className="text-base font-bold text-slate-800">💼 말문클릭 취업센터 관리</h3>
          <p className="mt-0.5 break-keep text-xs text-slate-500">
            기업 면접 문의 확인·연결 · 검증된 인재 풀(본인 공개 동의 ON + 시험 60점+ + 성실 학습) · 구인구직 공고 직접 등록(외부 자동 크롤링 금지).
            학생 연락처(전화번호·이메일·주소)는 저장·공개되지 않습니다.
          </p>
        </div>
        <button type="button" data-testid="admin-career-refresh" onClick={load} disabled={loading} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">🔄 새로고침</button>
      </div>

      {notice ? <p data-testid="admin-career-notice" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{notice}</p> : null}
      {error ? <p data-testid="admin-career-error" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{error}</p> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" data-testid="admin-career-kpi">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] font-bold text-slate-500">전체 문의</p><p className="mt-1 text-2xl font-black text-slate-900" data-testid="career-kpi-inquiries">{kpi.inquiries}</p></div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5"><p className="text-[11px] font-bold text-rose-700">새 문의</p><p className="mt-1 text-2xl font-black text-rose-800" data-testid="career-kpi-new">{kpi.newInquiries}</p></div>
        <div className="rounded-2xl border border-violet-200 bg-violet-50 p-3.5"><p className="text-[11px] font-bold text-violet-700">공개 동의</p><p className="mt-1 text-2xl font-black text-violet-800">{kpi.publicTalent}</p></div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5"><p className="text-[11px] font-bold text-emerald-700">검증 인재</p><p className="mt-1 text-2xl font-black text-emerald-800" data-testid="career-kpi-verified">{kpi.verifiedTalent}</p></div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5"><p className="text-[11px] font-bold text-sky-700">진행 공고</p><p className="mt-1 text-2xl font-black text-sky-800">{kpi.jobs}</p></div>
      </div>

      <div className="flex flex-wrap gap-1.5" data-testid="admin-career-tabs">
        {[
          { id: "inquiries", label: `📨 기업 면접 문의 (${inquiries.length})` },
          { id: "talents", label: `🏅 인재 풀 (${profiles.length})` },
          { id: "jobs", label: `📢 구인구직 공고 (${jobs.length})` },
        ].map((x) => (
          <button key={x.id} type="button" data-testid={`admin-career-tab-${x.id}`} onClick={() => setTab(x.id)} className={`rounded-full px-3 py-1.5 text-xs font-black transition ${tab === x.id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{x.label}</button>
        ))}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-500">불러오는 중…</div>
      ) : null}

      {!loading && tab === "inquiries" ? (
        inquiries.length === 0 ? (
          <div data-testid="admin-career-inquiries-empty" className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-bold text-slate-400">아직 기업 면접 문의가 없습니다.</div>
        ) : (
          <div className="space-y-2">
            {inquiries.map((inq) => (
              <div key={inq.id} data-testid="admin-career-inquiry-row" data-id={inq.id} data-status={inq.status} className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-900">🏢 {inq.company_name}</p>
                    <p className="mt-0.5 text-xs font-bold text-slate-500">
                      담당: {inq.contact_name}
                      {inq.contact_email ? <> · ✉️ <a className="font-black text-indigo-600 underline" href={`mailto:${inq.contact_email}`}>{inq.contact_email}</a></> : null}
                      {inq.contact_phone ? <> · 📞 {inq.contact_phone}</> : null}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-1 text-[10.5px] font-black ${STATUS_CLS[inq.status] || STATUS_CLS.new}`}>
                    {INQUIRY_STATUSES.find((s) => s.id === inq.status)?.label || inq.status}
                  </span>
                </div>
                <p className="mt-2 text-xs font-black text-violet-700">🪪 문의 대상: {inq.talent_name || "—"} <span className="font-mono text-[10px] font-bold text-slate-400">{inq.talent_uid}</span></p>
                {inq.message ? <p className="mt-2 break-keep rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">{inq.message}</p> : null}
                <p className="mt-2 text-[10.5px] font-bold text-slate-400">{fmtDate(inq.created_at)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {INQUIRY_STATUSES.map((s) => (
                    <button key={s.id} type="button" data-testid={`admin-career-inquiry-status-${s.id}`} onClick={() => changeInquiryStatus(inq, s.id)} disabled={busy === inq.id || inq.status === s.id} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-black text-slate-700 hover:bg-slate-50 disabled:opacity-40">{s.label}</button>
                  ))}
                  <a href={`mailto:${inq.contact_email}`} className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-black text-indigo-700 hover:bg-indigo-100">✉️ 메일 초안</a>
                  <button type="button" data-testid="admin-career-inquiry-delete" onClick={() => removeInquiry(inq)} disabled={busy === inq.id} className="ml-auto rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-black text-rose-700 hover:bg-rose-100 disabled:opacity-40">🗑️ 삭제</button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {!loading && tab === "talents" ? (
        profiles.length === 0 ? (
          <div data-testid="admin-career-talents-empty" className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-bold text-slate-400">아직 인재 카드 설정을 저장한 학생이 없습니다.</div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-black text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">학생(공개 이름)</th>
                  <th className="px-3 py-2.5">국적 · 분야</th>
                  <th className="px-3 py-2.5">K등급 · TOPIK</th>
                  <th className="px-3 py-2.5">학습 배지</th>
                  <th className="px-3 py-2.5">공개 동의</th>
                  <th className="px-3 py-2.5">검증</th>
                  <th className="px-3 py-2.5">영상</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((p) => (
                  <tr key={p.uid} data-testid="admin-career-talent-row" data-uid={p.uid} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-3">
                      <p className="font-black text-slate-800">{p.display_name || "—"}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-slate-400">{p.uid}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-bold text-slate-700">{p.nationality || "—"}</p>
                      <p className="mt-0.5 text-[10.5px] text-slate-500">{(p.fields || []).map((f) => CAREER_CATEGORIES.find((c) => c.id === f)?.id || f).join(", ") || "—"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-black text-slate-800">{p.k_grade || "—"} {p.grade_label}</p>
                      <p className="mt-0.5 text-[10.5px] text-slate-500">TOPIK {p.topik_estimate?.grade ?? "—"}{p.topik_estimate?.estimated ? " (예상)" : ""}</p>
                    </td>
                    <td className="px-3 py-3 text-[11px] font-bold text-slate-600">
                      학습 {p.study_days}일 · 완주 {p.completed_courses}회 · 이행 {p.attendance_rate_pct}% · 시험 {p.exam_score}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-black ${p.public_consent ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{p.public_consent ? "ON" : "OFF"}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-black ${p.verified ? "bg-violet-100 text-violet-700" : "bg-amber-100 text-amber-800"}`}>{p.verified ? "✓ 검증" : "미달"}</span>
                    </td>
                    <td className="px-3 py-3">{p.intro_video_url ? <a href={p.intro_video_url} target="_blank" rel="noreferrer" className="text-[11px] font-black text-indigo-600 underline">영상 ↗</a> : <span className="text-slate-400">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}

      {!loading && tab === "jobs" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h4 className="text-sm font-black text-slate-800">{editingJobId ? "✏️ 공고 수정" : "➕ 공고 직접 등록"}</h4>
            <p className="mt-0.5 text-[11px] font-bold text-slate-400">외부 자동 크롤링 없이 관리자가 직접 입력합니다. 원본 지원 링크(http/https)를 넣어 주세요.</p>
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              <input data-testid="admin-career-job-title" value={jobForm.title} onChange={(e) => setJobField("title", e.target.value)} placeholder="공고 제목 *" className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-blue-400" />
              <input data-testid="admin-career-job-company" value={jobForm.company} onChange={(e) => setJobField("company", e.target.value)} placeholder="회사명" className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-blue-400" />
              <input data-testid="admin-career-job-country" value={jobForm.country} onChange={(e) => setJobField("country", e.target.value)} placeholder="나라 (예: Korea, Vietnam)" className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-blue-400" />
              <select data-testid="admin-career-job-category" value={jobForm.category} onChange={(e) => setJobField("category", e.target.value)} className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold">
                {CAREER_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.id}</option>)}
              </select>
              <input data-testid="admin-career-job-region" value={jobForm.region} onChange={(e) => setJobField("region", e.target.value)} placeholder="지역 (예: Seoul)" className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-blue-400" />
              <label className="block">
                <span className="text-[11px] font-black text-slate-500">마감일 (YYYY-MM-DD, 선택)</span>
                <input data-testid="admin-career-job-deadline" value={jobForm.deadline} onChange={(e) => setJobField("deadline", e.target.value)} placeholder="예: 2027-01-31" className="mt-1 min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-blue-400" />
              </label>
              <input data-testid="admin-career-job-apply-url" value={jobForm.apply_url} onChange={(e) => setJobField("apply_url", e.target.value)} placeholder="원본 지원 링크 https://..." className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold outline-none focus:border-blue-400 md:col-span-2" />
              <textarea data-testid="admin-career-job-description" value={jobForm.description} onChange={(e) => setJobField("description", e.target.value)} placeholder="공고 설명" rows={2} className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-blue-400 md:col-span-2" />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs font-black text-slate-600"><input type="checkbox" checked={jobForm.active !== false} onChange={(e) => setJobField("active", e.target.checked)} /> 공개</label>
              <button
                type="button"
                data-testid="admin-career-job-manual-closed"
                data-on={jobForm.manualClosed ? "1" : "0"}
                onClick={() => setJobField("manualClosed", !jobForm.manualClosed)}
                className={`min-h-[44px] rounded-xl border-2 px-3 text-xs font-black transition ${jobForm.manualClosed ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "border-slate-300 bg-white text-slate-600 hover:border-rose-300 hover:text-rose-700"}`}
              >
                {jobForm.manualClosed ? "🔓 다시 열기" : "⛔ 조기 마감(모집 완료)"}
              </button>
              {jobForm.manualClosed ? <span className="text-[11px] font-black text-slate-500">지금 상태: 조기 마감(학생 화면에 모집 완료로 표시)</span> : null}
              <button type="button" data-testid="admin-career-job-save" onClick={saveJob} disabled={busy === "job"} className="min-h-[44px] rounded-xl bg-blue-600 px-4 text-sm font-black text-white hover:bg-blue-700 disabled:opacity-50">{editingJobId ? "수정 저장" : "공고 등록"}</button>
              {editingJobId ? <button type="button" onClick={resetJobForm} className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-black text-slate-600">취소</button> : null}
            </div>
          </div>

          {jobs.length === 0 ? (
            <div data-testid="admin-career-jobs-empty" className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-bold text-slate-400">등록된 공고가 없습니다.</div>
          ) : (
            <div className="space-y-2">
              {jobs.map((job) => (
                <div key={job.id} data-testid="admin-career-job-row" data-id={job.id} data-manual-closed={job.manualClosed ? "1" : "0"} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900">{job.title} <span className="text-[10px] font-bold text-slate-400">· {job.category} · {job.country || "—"} · {job.active ? "공개" : "숨김"} · {job.manualClosed ? "조기 마감" : (job.deadline ? `마감일 ${job.deadline}` : "마감일 없음")}</span></p>
                    <p className="mt-0.5 truncate text-[11px] font-bold text-slate-500">{job.company}{job.region ? ` · ${job.region}` : ""} · {job.apply_url ? "링크 있음" : "링크 없음"}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" onClick={() => editJob(job)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-black text-slate-700 hover:bg-slate-50">✏️ 수정</button>
                    <button type="button" data-testid="admin-career-job-delete" onClick={() => removeJob(job)} className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-black text-rose-700 hover:bg-rose-100">🗑️ 삭제</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
