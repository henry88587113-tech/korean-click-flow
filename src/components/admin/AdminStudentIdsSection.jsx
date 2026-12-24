import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import {
  adminIssueCard,
  adminLoadStudentIdOverview,
  adminRestoreCard,
  adminRevokeCard,
} from "@/lib/studentIdService";
import { ID_CONDITIONS, analyzeEligibility, kstDateLabel } from "@/lib/studentIdCard";
import { EXAM_PASS_SCORE } from "@/lib/levelExam";
import { CERT_CONDITIONS, analyzeCertificateEligibility } from "@/lib/certificate2027";
import {
  adminIssueCertificate2027,
  adminListCertificates2027,
  adminRestoreCertificate2027,
  adminRevokeCertificate2027,
} from "@/lib/certificate2027Service";
import {
  adminLoadApprovalDocs,
  adminLoadRecruitApplicationsAll,
  adminSetApproval2027,
  adminSetCertException,
} from "@/lib/approval2027Service";
import { resolveApproval } from "@/lib/approval2027";

function fmtDate(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "—";
  try { return new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return "—"; }
}

/**
 * 🪪 2027 정식 승인 · 학생증 · 1년 수료증 관리 (관리자 · #/admin?section=student-ids)
 *   · 2027 정식 학생 승인 토글 (kcc_2027_approvals/{uid}) — 학생증·수료증은 승인 학생만 자동 발급
 *   · 학생증: 시험 60점+ + 최근 7일 코스 3일 → 자격 충족 시 자동 발급 · 수동 예외 발급 · 회수 · 복구
 *   · 1년 수료증: 12개월(D+365·관리자 예외) + 시험 60점+ + 성실 이행 70% → 자동 발급 · 예외 발급 · 회수 · 복구
 */
export default function AdminStudentIdsSection() {
  const { user } = useAuth();
  const [state, setState] = useState({
    loading: true, error: "", students: [], examResults: [], cards: [], users: {},
    approvals: {}, applications: {}, certs: [],
  });
  const [filter, setFilter] = useState("all"); // all | approved | eligible | issued | locked | revoked
  const [search, setSearch] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const [data, approvalDocs, apps, certs] = await Promise.all([
        adminLoadStudentIdOverview(),
        adminLoadApprovalDocs(),
        adminLoadRecruitApplicationsAll(),
        adminListCertificates2027(),
      ]);
      const approvals = {};
      (approvalDocs || []).forEach((a) => { if (a && a.uid) approvals[a.uid] = a; });
      const applications = {};
      (apps || []).forEach((a) => {
        const uid = String(a.owner_user_id || "");
        if (!uid) return;
        const prev = applications[uid];
        // 반려가 아닌 최신 지원서 우선
        const newer = !prev || String(a.created_date || "").localeCompare(String(prev.created_date || "")) > 0;
        if (!prev || newer || (prev.status === "rejected" && a.status !== "rejected")) applications[uid] = a;
      });
      setState({ loading: false, error: "", ...data, approvals, applications, certs: certs || [] });
    } catch (e) {
      setState((prev) => ({ ...prev, loading: false, error: "학생증 현황을 불러오지 못했습니다." }));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    const nowMs = Date.now();
    const progressByUid = {};
    (state.students || []).forEach((s) => { progressByUid[s.uid] = s; });
    const examsByUid = {};
    (state.examResults || []).forEach((r) => {
      const k = r.owner_user_id;
      if (!k) return;
      (examsByUid[k] = examsByUid[k] || []).push(r);
    });
    const cardsByUid = {};
    (state.cards || []).forEach((c) => {
      if (!c.owner_user_id) return;
      (cardsByUid[c.owner_user_id] = cardsByUid[c.owner_user_id] || []).push(c);
    });
    const certsByUid = {};
    (state.certs || []).forEach((c) => {
      if (!c.owner_user_id) return;
      (certsByUid[c.owner_user_id] = certsByUid[c.owner_user_id] || []).push(c);
    });
    const uids = [...new Set([
      ...Object.keys(progressByUid), ...Object.keys(examsByUid), ...Object.keys(cardsByUid),
      ...Object.keys(state.approvals || {}), ...Object.keys(state.applications || {}), ...Object.keys(certsByUid),
    ])];
    const out = uids.map((uid) => {
      const p = progressByUid[uid] || null;
      const u = state.users?.[uid] || {};
      const app = state.applications?.[uid] || null;
      const name = (p && p.name) || u.name || (app && app.name) || `학생 ${uid.slice(0, 6)}`;
      const email = (p && p.email) || u.email || (app && app.email) || "";
      const examResults = examsByUid[uid] || [];
      const log = { entries: (p && p.log && p.log.entries) || [] };
      const resolved = resolveApproval({ approval: state.approvals?.[uid] || null, application: app });
      const schedule = p ? p.schedule : null;
      const eligibility = analyzeEligibility({ examResults, log, schedule, nowMs, approved: resolved.approved });
      const certEligibility = analyzeCertificateEligibility({
        approved: resolved.approved, examResults, log, schedule, nowMs, exception: resolved.cert_exception === true,
      });
      const cards = cardsByUid[uid] || [];
      const active = cards.find((c) => c.status === "active") || null;
      const revoked = cards.find((c) => c.status === "revoked") || null;
      const card = active || revoked;
      const status = active ? "issued" : revoked ? "revoked" : (resolved.approved && eligibility.eligible) ? "eligible" : "locked";
      const certs = certsByUid[uid] || [];
      const certActive = certs.find((c) => c.status === "active") || null;
      const certRevoked = certs.find((c) => c.status === "revoked") || null;
      const cert = certActive || certRevoked;
      return {
        uid, name, email, eligibility, card, status, schedule, examResults,
        resolved, approved: resolved.approved, app, certEligibility, cert,
        certStatus: certActive ? "issued" : certRevoked ? "revoked" : resolved.approved && certEligibility.eligible ? "eligible" : "locked",
      };
    });
    return out.sort((a, b) => {
      const order = { eligible: 0, revoked: 1, issued: 2, locked: 3 };
      const d = (order[a.status] ?? 9) - (order[b.status] ?? 9);
      if (d !== 0) return d;
      return String(a.name).localeCompare(String(b.name), "ko");
    });
  }, [state.students, state.examResults, state.cards, state.users, state.approvals, state.applications, state.certs]);

  const kpi = useMemo(() => ({
    total: rows.length,
    approved: rows.filter((r) => r.approved).length,
    eligible: rows.filter((r) => r.status === "eligible" || r.status === "issued").length,
    issued: rows.filter((r) => r.status === "issued").length,
    locked: rows.filter((r) => r.status === "locked").length,
    revoked: rows.filter((r) => r.status === "revoked").length,
    certs: rows.filter((r) => r.certStatus === "issued").length,
  }), [rows]);

  const visible = useMemo(() => {
    let list = rows;
    if (filter === "approved") list = list.filter((r) => r.approved);
    else if (filter !== "all") list = list.filter((r) => (filter === "eligible" ? (r.status === "eligible" || r.status === "issued") : r.status === filter));
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((r) => `${r.name} ${r.email} ${r.card?.card_no || ""} ${r.cert?.cert_no || ""}`.toLowerCase().includes(q));
    return list;
  }, [rows, filter, search]);

  const baseUrl = (() => { try { return `${window.location.origin}${window.location.pathname}`; } catch (e) { return ""; } })();

  const handleToggleApproval = async (row) => {
    if (busyKey) return;
    const next = !row.approved;
    if (!window.confirm(`${row.name} 학생을 2027 정식 학생으로 ${next ? "승인" : "승인 해제"}할까요?${next ? "\n승인하면 학생증·1년 수료증을 무료로 자동 발급받을 수 있어요." : "\n이미 발급된 학생증·수료증은 그대로 유지됩니다."}`)) return;
    setBusyKey(`approve-${row.uid}`);
    setNotice("");
    try {
      const res = await adminSetApproval2027(row.uid, next, {
        by: user?.email || "",
        classId: row.app?.class_id || "",
      });
      if (!res.ok) { setNotice(`승인 변경 실패: ${res.error}`); return; }
      setNotice(next ? `✅ ${row.name} 학생을 2027 정식 학생으로 승인했습니다.` : `↩️ ${row.name} 학생 승인을 해제했습니다.`);
      await load();
    } finally {
      setBusyKey("");
    }
  };

  const handleCertException = async (row) => {
    if (busyKey) return;
    const next = !(row.resolved && row.resolved.cert_exception);
    if (!window.confirm(`${row.name} 학생의 수료증 12개월(D+365) 조건을 ${next ? "관리자 예외로 승인" : "예외 해제"}할까요?`)) return;
    setBusyKey(`cexc-${row.uid}`);
    try {
      const res = await adminSetCertException(row.uid, next, { by: user?.email || "" });
      if (!res.ok) { setNotice(`예외 설정 실패: ${res.error}`); return; }
      setNotice(next ? "🎓 수료증 12개월 조건 예외 승인을 저장했습니다." : "수료증 예외를 해제했습니다.");
      await load();
    } finally { setBusyKey(""); }
  };

  const handleIssue = async (row) => {
    if (busyKey) return;
    const input = window.prompt(`[예외 수동 발급] ${row.name} 학생에게 학생증을 발급합니다.\n카드에 표시할 이름을 입력하세요.`, row.name || "");
    if (input == null) return;
    const holderName = input.trim();
    if (!holderName) return;
    setBusyKey(row.uid);
    setNotice("");
    try {
      const res = await adminIssueCard({
        uid: row.uid,
        holderName,
        score100: row.eligibility.exam.bestScore || 0,
        level: row.eligibility.level,
        examResults: row.examResults,
      });
      if (!res.ok) { setNotice(`발급 실패: ${res.error}`); return; }
      setNotice(`🪪 ${holderName} 학생 학생증을 수동 발급했습니다 (${res.card.card_no}).`);
      await load();
    } finally {
      setBusyKey("");
    }
  };

  const handleRevoke = async (row) => {
    if (busyKey || !row.card) return;
    const reason = window.prompt(`${row.name} 학생의 학생증(${row.card.card_no})을 회수합니다.\n사유를 입력하세요.`, "");
    if (reason == null) return;
    setBusyKey(row.uid);
    setNotice("");
    try {
      const res = await adminRevokeCard(row.card.card_no, { reason, by: user?.email || "" });
      if (!res.ok) { setNotice(`회수 실패: ${res.error}`); return; }
      setNotice(`⛔ ${row.card.card_no} 학생증을 회수했습니다.`);
      await load();
    } finally {
      setBusyKey("");
    }
  };

  const handleRestore = async (row) => {
    if (busyKey || !row.card) return;
    if (!window.confirm(`${row.card.card_no} 학생증을 다시 유효(활성)로 복구할까요?`)) return;
    setBusyKey(row.uid);
    setNotice("");
    try {
      const res = await adminRestoreCard(row.card.card_no);
      if (!res.ok) { setNotice(`복구 실패: ${res.error}`); return; }
      setNotice(`✅ ${row.card.card_no} 학생증을 복구했습니다.`);
      await load();
    } finally {
      setBusyKey("");
    }
  };

  const handleIssueCert = async (row) => {
    if (busyKey) return;
    const input = window.prompt(`[수료증 예외 발급] ${row.name} 학생에게 1년 수료증을 발급합니다.\n수료증에 표시할 이름을 입력하세요.`, row.name || "");
    if (input == null) return;
    const holderName = input.trim();
    if (!holderName) return;
    setBusyKey(`cert-${row.uid}`);
    setNotice("");
    try {
      const res = await adminIssueCertificate2027({
        uid: row.uid,
        holderName,
        score100: row.eligibility.exam.bestScore || 0,
        level: row.eligibility.level,
        exception: true,
      });
      if (!res.ok) { setNotice(`수료증 발급 실패: ${res.error}`); return; }
      setNotice(`🎓 ${holderName} 학생 1년 수료증을 예외 발급했습니다 (${res.cert.cert_no}).`);
      await load();
    } finally { setBusyKey(""); }
  };

  const handleRevokeCert = async (row) => {
    if (busyKey || !row.cert) return;
    const reason = window.prompt(`${row.name} 학생의 수료증(${row.cert.cert_no})을 회수합니다.\n사유를 입력하세요.`, "");
    if (reason == null) return;
    setBusyKey(`cert-${row.uid}`);
    try {
      const res = await adminRevokeCertificate2027(row.cert.cert_no, { reason, by: user?.email || "" });
      if (!res.ok) { setNotice(`수료증 회수 실패: ${res.error}`); return; }
      setNotice(`⛔ ${row.cert.cert_no} 수료증을 회수했습니다.`);
      await load();
    } finally { setBusyKey(""); }
  };

  const handleRestoreCert = async (row) => {
    if (busyKey || !row.cert) return;
    if (!window.confirm(`${row.cert.cert_no} 수료증을 다시 유효(활성)로 복구할까요?`)) return;
    setBusyKey(`cert-${row.uid}`);
    try {
      const res = await adminRestoreCertificate2027(row.cert.cert_no);
      if (!res.ok) { setNotice(`수료증 복구 실패: ${res.error}`); return; }
      setNotice(`✅ ${row.cert.cert_no} 수료증을 복구했습니다.`);
      await load();
    } finally { setBusyKey(""); }
  };

  const STATUS_BADGE = {
    issued: { label: "🪪 발급됨", cls: "bg-emerald-100 text-emerald-700" },
    eligible: { label: "✅ 자격 충족 (자동 발급 대상)", cls: "bg-indigo-100 text-indigo-700" },
    locked: { label: "🔒 미달 (잠김)", cls: "bg-amber-100 text-amber-800" },
    revoked: { label: "⛔ 회수됨", cls: "bg-rose-100 text-rose-700" },
  };
  const CERT_BADGE = {
    issued: { label: "🎓 발급됨", cls: "bg-indigo-100 text-indigo-700" },
    eligible: { label: "✅ 자동 발급 대상", cls: "bg-emerald-100 text-emerald-700" },
    locked: { label: "🔒 미달", cls: "bg-slate-100 text-slate-500" },
    revoked: { label: "⛔ 회수됨", cls: "bg-rose-100 text-rose-700" },
  };

  return (
    <div data-testid="admin-student-ids" data-loaded={state.loading ? "0" : "1"} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h3 className="text-base font-bold text-slate-800">🪪 2027 정식 승인 · 학생증 · 1년 수료증</h3>
          <p className="mt-0.5 break-keep text-xs text-slate-500">
            <b>2027 정식 승인 학생만</b> 학생증(시험 {EXAM_PASS_SCORE}점+ · 최근 {ID_CONDITIONS.recentWindowDays}일 코스 {ID_CONDITIONS.recentCoursesRequired}일)과
            1년 수료증(12개월 D+365 · 시험 {CERT_CONDITIONS.passScore}점+ · 성실 이행 {CERT_CONDITIONS.attendanceRatePct}%)을 무료 자동 발급받습니다.
            여기서 승인 지정·예외 발급·회수·복구를 합니다.
          </p>
        </div>
        <button type="button" data-testid="admin-ids-refresh" onClick={load} disabled={state.loading} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">🔄 새로고침</button>
      </div>

      {notice ? <p data-testid="admin-ids-notice" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{notice}</p> : null}
      {state.error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{state.error}</p> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-6" data-testid="admin-ids-kpi">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] font-bold text-slate-500">전체 학생</p><p className="mt-1 text-2xl font-black text-slate-900">{kpi.total}</p></div>
        <div className="rounded-2xl border border-violet-200 bg-violet-50 p-3.5"><p className="text-[11px] font-bold text-violet-700">2027 정식 승인</p><p className="mt-1 text-2xl font-black text-violet-800" data-testid="kpi-approved">{kpi.approved}</p></div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-3.5"><p className="text-[11px] font-bold text-indigo-700">학생증 자격</p><p className="mt-1 text-2xl font-black text-indigo-800" data-testid="kpi-eligible">{kpi.eligible}</p></div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5"><p className="text-[11px] font-bold text-emerald-700">학생증 발급</p><p className="mt-1 text-2xl font-black text-emerald-800" data-testid="kpi-issued">{kpi.issued}</p></div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5"><p className="text-[11px] font-bold text-amber-700">학생증 미달</p><p className="mt-1 text-2xl font-black text-amber-800" data-testid="kpi-locked">{kpi.locked}</p></div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3.5"><p className="text-[11px] font-bold text-sky-700">수료증 발급</p><p className="mt-1 text-2xl font-black text-sky-800" data-testid="kpi-certs">{kpi.certs}</p></div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: "all", label: `전체 (${rows.length})` },
          { id: "approved", label: `🎓 2027 승인 (${kpi.approved})` },
          { id: "eligible", label: `✅ 학생증 자격·발급 (${kpi.eligible})` },
          { id: "issued", label: `🪪 발급됨 (${kpi.issued})` },
          { id: "locked", label: `🔒 미달 (${kpi.locked})` },
          { id: "revoked", label: `⛔ 회수 (${kpi.revoked})` },
        ].map((f) => (
          <button key={f.id} type="button" data-testid={`admin-ids-filter-${f.id}`} onClick={() => setFilter(f.id)} className={`rounded-full px-3 py-1.5 text-xs font-black transition ${filter === f.id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{f.label}</button>
        ))}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="이름/이메일/증번/수료증번호 검색" className="ml-auto h-9 w-56 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 outline-none focus:border-blue-400" />
      </div>

      {state.loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-500" data-testid="admin-ids-loading">학생증 현황을 불러오는 중…</div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-bold text-slate-400" data-testid="admin-ids-empty">해당하는 학생이 없습니다.</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1280px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-black text-slate-500">
              <tr>
                <th className="px-3 py-2.5">학생</th>
                <th className="px-3 py-2.5">2027 정식 승인</th>
                <th className="px-3 py-2.5">시험 최고 (조건 ①)</th>
                <th className="px-3 py-2.5">최근 7일 코스 완주 (조건 ②)</th>
                <th className="px-3 py-2.5">학생증</th>
                <th className="px-3 py-2.5">1년 수료증 (12개월·시험·성실)</th>
                <th className="px-3 py-2.5">처리</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const badge = STATUS_BADGE[r.status] || STATUS_BADGE.locked;
                const certBadge = CERT_BADGE[r.certStatus] || CERT_BADGE.locked;
                const exam = r.eligibility.exam;
                const study = r.eligibility.study;
                const cMonths = r.certEligibility.conditions.find((c) => c.id === "months");
                const cAtt = r.certEligibility.conditions.find((c) => c.id === "attendance");
                const isBusy = busyKey === r.uid || busyKey === `approve-${r.uid}` || busyKey === `cert-${r.uid}` || busyKey === `cexc-${r.uid}`;
                return (
                  <tr key={r.uid} data-testid={`admin-ids-row-${r.uid}`} data-status={r.status} data-approved={r.approved ? "1" : "0"} data-cert-status={r.certStatus} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-3">
                      <p className="font-black text-slate-800">{r.name}</p>
                      {r.email ? <p className="mt-0.5 text-[10.5px] text-slate-400">{r.email}</p> : null}
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {r.schedule ? (r.schedule.level === "intermediate" ? "🚀 중급" : "🌱 초급") : "스케줄 없음"}
                        {r.app?.app_code ? ` · ${r.app.app_code}` : ""}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <span data-testid={`admin-ids-approved-${r.uid}`} data-approved={r.approved ? "1" : "0"} className={`inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-black ${r.approved ? "bg-violet-100 text-violet-700" : "bg-slate-100 text-slate-500"}`}>
                        {r.approved ? (r.resolved.source === "admin" ? "🎓 정식 승인(관리자)" : "🎓 정식 승인(배정)") : "미승인"}
                      </span>
                      <div className="mt-1">
                        <button type="button" data-testid={`admin-ids-approve-${r.uid}`} onClick={() => handleToggleApproval(r)} disabled={isBusy} className={`rounded-lg border px-2 py-1 text-[11px] font-black disabled:opacity-40 ${r.approved ? "border-slate-300 bg-white text-slate-600 hover:bg-slate-50" : "border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100"}`}>
                          {r.approved ? "↩️ 승인 해제" : "🎓 2027 정식 승인"}
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      {exam.hasAttempt ? (
                        <>
                          <p className={`font-black ${exam.passed ? "text-emerald-700" : "text-slate-700"}`} data-testid={`admin-ids-exam-${r.uid}`}>{exam.bestScore}점 · {exam.bestGrade.id} {exam.bestGrade.label} {exam.passed ? "✓" : ""}</p>
                          <p className="mt-0.5 text-[10.5px] text-slate-400">응시 {exam.count}회 · 최근 {exam.latestScore}점</p>
                        </>
                      ) : (
                        <span className="text-slate-400" data-testid={`admin-ids-exam-${r.uid}`}>미응시</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <p className={`font-black ${study.recentCourses >= study.required ? "text-emerald-700" : "text-slate-700"}`} data-testid={`admin-ids-study-${r.uid}`}>{study.recentCourses} / {study.required}일</p>
                      <p className="mt-0.5 text-[10px] text-slate-400">{study.windowStart} ~ {study.windowEnd}</p>
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-black ${badge.cls}`} data-testid={`admin-ids-status-${r.uid}`}>{badge.label}</span>
                      {r.card?.manual ? <p className="mt-1 text-[10px] font-bold text-violet-500">수동 예외 발급</p> : r.card?.auto ? <p className="mt-1 text-[10px] font-bold text-slate-400">자동 발급</p> : null}
                      {r.card ? (
                        <>
                          <p className="mt-1 font-mono text-[11px] font-black text-slate-700" data-testid={`admin-ids-cardno-${r.uid}`}>{r.card.card_no}</p>
                          <p className="mt-0.5 text-[10.5px] text-slate-500">{r.card.holder_name} · {r.card.grade} {r.card.grade_label} · {fmtDate(r.card.issued_at)}</p>
                          <a href={`${baseUrl}#/verify/student-id/${r.card.card_no}`} target="_blank" rel="noreferrer" className="mt-0.5 inline-block text-[10px] font-black text-indigo-600 underline">검증 링크 ↗</a>
                          {r.card.status === "revoked" && r.card.revocation_reason ? <p className="mt-0.5 text-[10px] text-rose-500">사유: {r.card.revocation_reason}</p> : null}
                        </>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[10.5px] font-black ${certBadge.cls}`} data-testid={`admin-ids-cert-status-${r.uid}`}>{certBadge.label}</span>
                      <p className="mt-1 text-[10px] font-bold text-slate-500">
                        ① {cMonths?.exception ? "예외 승인 ✓" : `${cMonths?.current ?? 0}/365일`} · ② {exam.hasAttempt ? `${exam.bestScore}/60` : "미응시"} · ③ {cAtt?.hasSchedule ? `${cAtt.done}/${cAtt.expected} (${cAtt.ratePct}%)` : "스케줄 없음"}
                      </p>
                      {r.cert ? (
                        <>
                          <p className="mt-1 font-mono text-[11px] font-black text-indigo-700" data-testid={`admin-ids-cert-no-${r.uid}`}>{r.cert.cert_no}</p>
                          <p className="mt-0.5 text-[10.5px] text-slate-500">{r.cert.holder_name} · {r.cert.grade} {r.cert.grade_label} · {fmtDate(r.cert.issued_at)}</p>
                          <a href={`${baseUrl}#/verify/certificate/${r.cert.cert_no}`} target="_blank" rel="noreferrer" className="mt-0.5 inline-block text-[10px] font-black text-indigo-600 underline">수료증 검증 ↗</a>
                        </>
                      ) : null}
                    </td>
                    <td className="px-3 py-3">
                      {isBusy ? (
                        <span className="text-[11px] font-bold text-slate-400">처리 중…</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {r.status === "eligible" || r.status === "locked" ? (
                            <button type="button" data-testid={`admin-ids-issue-${r.uid}`} onClick={() => handleIssue(r)} className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-black text-emerald-700 hover:bg-emerald-100">🪪 학생증 수동 발급</button>
                          ) : null}
                          {r.status === "issued" ? (
                            <button type="button" data-testid={`admin-ids-revoke-${r.uid}`} onClick={() => handleRevoke(r)} className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-black text-rose-700 hover:bg-rose-100">⛔ 학생증 회수</button>
                          ) : null}
                          {r.status === "revoked" ? (
                            <button type="button" data-testid={`admin-ids-restore-${r.uid}`} onClick={() => handleRestore(r)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-black text-slate-700 hover:bg-slate-50">♻️ 학생증 복구</button>
                          ) : null}
                          {r.certStatus !== "issued" && r.certStatus !== "revoked" ? (
                            <button type="button" data-testid={`admin-ids-cert-exception-${r.uid}`} onClick={() => handleCertException(r)} className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-black text-amber-800 hover:bg-amber-100">
                              {r.resolved?.cert_exception ? "12개월 예외 해제" : "12개월 예외 승인"}
                            </button>
                          ) : null}
                          {r.certStatus !== "issued" && r.certStatus !== "revoked" ? (
                            <button type="button" data-testid={`admin-ids-cert-issue-${r.uid}`} onClick={() => handleIssueCert(r)} className="rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[11px] font-black text-indigo-700 hover:bg-indigo-100">🎓 수료증 예외 발급</button>
                          ) : null}
                          {r.certStatus === "issued" ? (
                            <button type="button" data-testid={`admin-ids-cert-revoke-${r.uid}`} onClick={() => handleRevokeCert(r)} className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-black text-rose-700 hover:bg-rose-100">⛔ 수료증 회수</button>
                          ) : null}
                          {r.certStatus === "revoked" ? (
                            <button type="button" data-testid={`admin-ids-cert-restore-${r.uid}`} onClick={() => handleRestoreCert(r)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-black text-slate-700 hover:bg-slate-50">♻️ 수료증 복구</button>
                          ) : null}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-[11px] font-bold text-slate-400">
        · 승인 저장: kcc_2027_approvals/{"{uid}"} (개인정보 없음) · 학생증: student_id_cards/KC-ID-2027-XXXX · 1년 수료증: kcc_2027_certificates/KC-CERT-2027-XXXX · 오늘 {kstDateLabel(new Date().toISOString())} 기준.
      </p>
    </div>
  );
}
