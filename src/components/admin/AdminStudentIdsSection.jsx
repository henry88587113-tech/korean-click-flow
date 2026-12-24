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

function fmtDate(iso) {
  const ms = Date.parse(iso || "");
  if (!Number.isFinite(ms)) return "—";
  try { return new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }); } catch (e) { return "—"; }
}

/**
 * 🪪 학생증 자동 발급 관리 (관리자 · #/admin?section=student-ids)
 *   · 대상자 명단: 시험 최고점(60점 이상) + 최근 7일 코스 완주 3일 → 자격 충족(자동 발급 대상) / 미달(잠금)
 *   · 수동 발급(예외 처리) · 회수 · 복구 · 검증 링크
 */
export default function AdminStudentIdsSection() {
  const { user } = useAuth();
  const [state, setState] = useState({ loading: true, error: "", students: [], examResults: [], cards: [], users: {} });
  const [filter, setFilter] = useState("all"); // all | eligible | issued | locked | revoked
  const [search, setSearch] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await adminLoadStudentIdOverview();
      setState({ loading: false, error: "", ...data });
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
    const uids = [...new Set([...Object.keys(progressByUid), ...Object.keys(examsByUid), ...Object.keys(cardsByUid)])];
    const out = uids.map((uid) => {
      const p = progressByUid[uid] || null;
      const u = state.users?.[uid] || {};
      const name = (p && p.name) || u.name || `학생 ${uid.slice(0, 6)}`;
      const email = (p && p.email) || u.email || "";
      const examResults = examsByUid[uid] || [];
      const log = { entries: (p && p.log && p.log.entries) || [] };
      const eligibility = analyzeEligibility({ examResults, log, schedule: p ? p.schedule : null, nowMs });
      const cards = cardsByUid[uid] || [];
      const active = cards.find((c) => c.status === "active") || null;
      const revoked = cards.find((c) => c.status === "revoked") || null;
      const card = active || revoked;
      const status = active ? "issued" : revoked ? "revoked" : eligibility.eligible ? "eligible" : "locked";
      return { uid, name, email, eligibility, card, status, schedule: p ? p.schedule : null, examResults };
    });
    return out.sort((a, b) => {
      const order = { eligible: 0, revoked: 1, issued: 2, locked: 3 };
      const d = (order[a.status] ?? 9) - (order[b.status] ?? 9);
      if (d !== 0) return d;
      return String(a.name).localeCompare(String(b.name), "ko");
    });
  }, [state.students, state.examResults, state.cards, state.users]);

  const kpi = useMemo(() => ({
    total: rows.length,
    eligible: rows.filter((r) => r.status === "eligible" || r.status === "issued").length,
    issued: rows.filter((r) => r.status === "issued").length,
    locked: rows.filter((r) => r.status === "locked").length,
    revoked: rows.filter((r) => r.status === "revoked").length,
  }), [rows]);

  const visible = useMemo(() => {
    let list = rows;
    if (filter !== "all") list = list.filter((r) => (filter === "eligible" ? (r.status === "eligible" || r.status === "issued") : r.status === filter));
    const q = search.trim().toLowerCase();
    if (q) list = list.filter((r) => `${r.name} ${r.email} ${r.card?.card_no || ""}`.toLowerCase().includes(q));
    return list;
  }, [rows, filter, search]);

  const baseUrl = (() => { try { return `${window.location.origin}${window.location.pathname}`; } catch (e) { return ""; } })();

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

  const STATUS_BADGE = {
    issued: { label: "🪪 발급됨", cls: "bg-emerald-100 text-emerald-700" },
    eligible: { label: "✅ 자격 충족 (자동 발급 대상)", cls: "bg-indigo-100 text-indigo-700" },
    locked: { label: "🔒 미달 (잠김)", cls: "bg-amber-100 text-amber-800" },
    revoked: { label: "⛔ 회수됨", cls: "bg-rose-100 text-rose-700" },
  };

  return (
    <div data-testid="admin-student-ids" data-loaded={state.loading ? "0" : "1"} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4">
        <div>
          <h3 className="text-base font-bold text-slate-800">🪪 학생증 자동 발급 대상자 명단</h3>
          <p className="mt-0.5 break-keep text-xs text-slate-500">
            조건 ① 레벨 종합 시험 <b>{EXAM_PASS_SCORE}점 이상</b> · 조건 ② 최근 {ID_CONDITIONS.recentWindowDays}일 동안 오늘의 15분 코스 완주 <b>{ID_CONDITIONS.recentCoursesRequired}일</b> → 둘 다 되면 학생 화면에서 자동 발급됩니다.
            여기서는 예외 수동 발급·회수·복구를 합니다.
          </p>
        </div>
        <button type="button" data-testid="admin-ids-refresh" onClick={load} disabled={state.loading} className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-50">🔄 새로고침</button>
      </div>

      {notice ? <p data-testid="admin-ids-notice" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-800">{notice}</p> : null}
      {state.error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">{state.error}</p> : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5" data-testid="admin-ids-kpi">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5"><p className="text-[11px] font-bold text-slate-500">전체 학생</p><p className="mt-1 text-2xl font-black text-slate-900">{kpi.total}</p></div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-3.5"><p className="text-[11px] font-bold text-indigo-700">자격 충족</p><p className="mt-1 text-2xl font-black text-indigo-800" data-testid="kpi-eligible">{kpi.eligible}</p></div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5"><p className="text-[11px] font-bold text-emerald-700">발급됨</p><p className="mt-1 text-2xl font-black text-emerald-800" data-testid="kpi-issued">{kpi.issued}</p></div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5"><p className="text-[11px] font-bold text-amber-700">미달(잠김)</p><p className="mt-1 text-2xl font-black text-amber-800" data-testid="kpi-locked">{kpi.locked}</p></div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5"><p className="text-[11px] font-bold text-rose-700">회수됨</p><p className="mt-1 text-2xl font-black text-rose-800" data-testid="kpi-revoked">{kpi.revoked}</p></div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: "all", label: `전체 (${rows.length})` },
          { id: "eligible", label: `✅ 자격·발급 (${kpi.eligible})` },
          { id: "issued", label: `🪪 발급됨 (${kpi.issued})` },
          { id: "locked", label: `🔒 미달 (${kpi.locked})` },
          { id: "revoked", label: `⛔ 회수 (${kpi.revoked})` },
        ].map((f) => (
          <button key={f.id} type="button" data-testid={`admin-ids-filter-${f.id}`} onClick={() => setFilter(f.id)} className={`rounded-full px-3 py-1.5 text-xs font-black transition ${filter === f.id ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"}`}>{f.label}</button>
        ))}
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="이름/이메일/증번 검색" className="ml-auto h-9 w-52 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 outline-none focus:border-blue-400" />
      </div>

      {state.loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-500" data-testid="admin-ids-loading">학생증 현황을 불러오는 중…</div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-bold text-slate-400" data-testid="admin-ids-empty">해당하는 학생이 없습니다.</div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[1050px] text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-black text-slate-500">
              <tr>
                <th className="px-3 py-2.5">학생</th>
                <th className="px-3 py-2.5">시험 최고 (조건 ①)</th>
                <th className="px-3 py-2.5">최근 7일 코스 완주 (조건 ②)</th>
                <th className="px-3 py-2.5">자격</th>
                <th className="px-3 py-2.5">학생증</th>
                <th className="px-3 py-2.5">발급일</th>
                <th className="px-3 py-2.5">처리</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const badge = STATUS_BADGE[r.status] || STATUS_BADGE.locked;
                const exam = r.eligibility.exam;
                const study = r.eligibility.study;
                return (
                  <tr key={r.uid} data-testid={`admin-ids-row-${r.uid}`} data-status={r.status} className="border-t border-slate-100 align-top">
                    <td className="px-3 py-3">
                      <p className="font-black text-slate-800">{r.name}</p>
                      {r.email ? <p className="mt-0.5 text-[10.5px] text-slate-400">{r.email}</p> : null}
                      <p className="mt-0.5 text-[10px] text-slate-400">{r.schedule ? (r.schedule.level === "intermediate" ? "🚀 중급" : "🌱 초급") : "스케줄 없음"}</p>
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
                    </td>
                    <td className="px-3 py-3">
                      {r.card ? (
                        <>
                          <p className="font-mono text-[11px] font-black text-slate-700" data-testid={`admin-ids-cardno-${r.uid}`}>{r.card.card_no}</p>
                          <p className="mt-0.5 text-[10.5px] text-slate-500">{r.card.holder_name} · {r.card.grade} {r.card.grade_label}</p>
                          <a href={`${baseUrl}#/verify/student-id/${r.card.card_no}`} target="_blank" rel="noreferrer" className="mt-0.5 inline-block text-[10px] font-black text-indigo-600 underline">검증 링크 ↗</a>
                          {r.card.status === "revoked" && r.card.revocation_reason ? <p className="mt-0.5 text-[10px] text-rose-500">사유: {r.card.revocation_reason}</p> : null}
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-slate-500">{r.card ? fmtDate(r.card.issued_at) : "—"}</td>
                    <td className="px-3 py-3">
                      {busyKey === r.uid ? (
                        <span className="text-[11px] font-bold text-slate-400">처리 중…</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {r.status === "eligible" || r.status === "locked" ? (
                            <button type="button" data-testid={`admin-ids-issue-${r.uid}`} onClick={() => handleIssue(r)} className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-black text-emerald-700 hover:bg-emerald-100">
                              🪪 수동 발급
                            </button>
                          ) : null}
                          {r.status === "issued" ? (
                            <button type="button" data-testid={`admin-ids-revoke-${r.uid}`} onClick={() => handleRevoke(r)} className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-[11px] font-black text-rose-700 hover:bg-rose-100">
                              ⛔ 회수
                            </button>
                          ) : null}
                          {r.status === "revoked" ? (
                            <button type="button" data-testid={`admin-ids-restore-${r.uid}`} onClick={() => handleRestore(r)} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-black text-slate-700 hover:bg-slate-50">
                              ♻️ 복구
                            </button>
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
        · 자동 발급은 학생이 #/my-student-id 를 열면 조건을 다시 확인해 1번만 발급합니다. 회수된 카드는 자동으로 다시 만들지 않습니다(관리자 복구/재발급만).
        · 저장 위치: student_id_cards/KC-ID-2027-XXXX · 발급일 {kstDateLabel(new Date().toISOString())} 기준.
      </p>
    </div>
  );
}
