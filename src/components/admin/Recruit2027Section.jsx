import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  RECRUIT_2027_DEADLINE_DATE,
  RECRUIT_CLASS_FILTERS,
  RECRUIT_CLASS_OPTIONS,
  RECRUIT_REJECT_REASONS,
  RECRUIT_STATUS_REJECTED,
  RECRUIT_STATUSES,
  buildRecruitGuideText,
  buildRecruitRejectNotice,
  classLabel,
  computeRecruitCountdown,
  describeVideoLink,
  filterRecruitApplications,
  isMyanmarApplication,
  normalizeGrowth,
  participationLabel,
  rejectReasonLabel,
  statusLabel,
  summarizeGlobalApplications,
  summarizeMyanmarApplications,
  summarizeRecruitApplications,
} from "@/lib/recruit2027";
import {
  adminDeleteRecruitApplication,
  adminLoadRecruitApplications,
  adminUpdateRecruitApplication,
} from "@/lib/recruit2027Service";
import { buildAdminPlacementPatch } from "@/lib/kc2027ResearchService";

const KC2027_LT_STAGES = ["pre", "mid4", "mid8", "post12"];
const KC2027_LT_LABELS = { pre: "Pre", mid4: "Mid4", mid8: "Mid8", post12: "Post12" };

function fmtDate(iso) {
  const ms = Date.parse(iso || "");
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleString("ko-KR", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    return String(iso).slice(0, 16);
  }
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (e) {
    /* fallback */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (e) {
    return false;
  }
}

/** 국기 이모지만 전용 컬러 글꼴(.kcf-flag)로 — 일부 기기에서 국기가 글자로 보이는 것을 막는다 */
function KcfFlag({ children }) {
  return (
    <span className="kcf-flag" aria-hidden="true">
      {children}
    </span>
  );
}

const emptyGrowthForm = () => ({
  m3: { video_url: "", note: "" },
  m6: { video_url: "", note: "" },
  m12: { video_url: "", note: "" },
});

function growthToForm(growth) {
  const g = normalizeGrowth(growth);
  return {
    m3: { video_url: g.m3.video_url || "", note: g.m3.note || "" },
    m6: { video_url: g.m6.video_url || "", note: g.m6.note || "" },
    m12: { video_url: g.m12.video_url || "", note: g.m12.note || "" },
  };
}

/**
 * 📋 2027 모집현황 — #/admin?section=recruit2027
 *  · 마감 KPI 스트립 · 상태/반 필터 · 지원자 카드(영상·점수·반·상태·문구 복사·3·6·12개월 기록·QA 삭제)
 */
export default function Recruit2027Section() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  /** 🌍 글로벌 팀 / 🇲🇲 미얀마 팀 분리 보기 — "all" | "global" | "myanmar" (카드 1탭 토글 · 필터 버튼 3개) */
  const [trackFilter, setTrackFilter] = useState("all");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState({ id: "", text: "" });
  const [scores, setScores] = useState({});
  const [growthForms, setGrowthForms] = useState({});
  const [rejectCustom, setRejectCustom] = useState({});
  const [previewId, setPreviewId] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await adminLoadRecruitApplications();
      setRows(list);
      const sc = {};
      const gf = {};
      const rc = {};
      list.forEach((r) => {
        sc[r.id] = r.level_test_score != null && r.level_test_score !== "" ? String(r.level_test_score) : "";
        gf[r.id] = growthToForm(r.growth);
        rc[r.id] = String(r.reject_reason_text || "");
      });
      setScores(sc);
      setGrowthForms(gf);
      setRejectCustom(rc);
    } catch (e) {
      setError("지원서를 불러오지 못했습니다. 관리자 권한·네트워크를 확인해 주세요.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const cd = useMemo(() => computeRecruitCountdown(now), [now]);
  const kpi = useMemo(() => summarizeRecruitApplications(rows), [rows]);
  const globalTeam = useMemo(() => summarizeGlobalApplications(rows), [rows]);
  const myanmar = useMemo(() => summarizeMyanmarApplications(rows), [rows]);
  const filtered = useMemo(
    () => filterRecruitApplications(rows, { status: statusFilter, classFilter, trackFilter }),
    [rows, statusFilter, classFilter, trackFilter]
  );

  const flash = (id, text) => {
    setNotice({ id, text });
    setTimeout(() => {
      setNotice((prev) => (prev.id === id && prev.text === text ? { id: "", text: "" } : prev));
    }, 2200);
  };

  const patchRow = async (id, patch) => {
    setBusyId(id);
    try {
      await adminUpdateRecruitApplication(id, patch);
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch, updated_at: new Date().toISOString() } : r)));
      return true;
    } catch (e) {
      setError("저장에 실패했습니다. 잠시 후 다시 시도해 주세요.");
      return false;
    } finally {
      setBusyId("");
    }
  };

  const saveScore = async (row) => {
    const raw = String(scores[row.id] ?? "").trim();
    let value = raw === "" ? null : Number(raw);
    if (value != null && !Number.isFinite(value)) value = null;
    if (value != null) value = Math.max(0, Math.min(100, Math.round(value)));
    if ((row.level_test_score ?? null) === value) return;
    const ok = await patchRow(row.id, { level_test_score: value });
    if (ok) flash(row.id, "✓ 점수 저장됨");
  };

  /** 반 배정 변경 — 최종 반배정은 관리자 변경 가능 → placement 도 함께 기록(assigned_by: admin · basis: admin_manual) */
  const changeClass = async (row, value) => {
    const ok = await patchRow(row.id, buildAdminPlacementPatch(value, "admin"));
    if (ok) flash(row.id, "✓ 반 배정 저장됨");
  };

  const setGrowthField = (id, m, field, value) => {
    setGrowthForms((prev) => ({
      ...prev,
      [id]: { ...(prev[id] || emptyGrowthForm()), [m]: { ...((prev[id] || emptyGrowthForm())[m] || {}), [field]: value } },
    }));
  };

  const saveGrowth = async (row, m) => {
    const form = (growthForms[row.id] || growthToForm(row.growth))[m] || { video_url: "", note: "" };
    const cur = normalizeGrowth(row.growth);
    const next = {
      ...cur,
      [m]: { video_url: String(form.video_url || "").trim(), note: String(form.note || "").trim(), updated_at: new Date().toISOString() },
    };
    const ok = await patchRow(row.id, { growth: next });
    if (ok) flash(row.id, `✓ ${m.toUpperCase()} 기록 저장됨`);
  };

  const copyGuide = async (row) => {
    const ok = await copyText(buildRecruitGuideText(row));
    flash(row.id, ok ? "✓ 안내 문구 복사됨!" : "⚠️ 복사 실패 — 다시 눌러 주세요");
  };

  const changeStatus = async (row, nextStatus) => {
    const patch = { status: nextStatus };
    if (nextStatus === RECRUIT_STATUS_REJECTED && !row.reject_reason) {
      patch.reject_reason = "";
    }
    const ok = await patchRow(row.id, patch);
    if (ok && nextStatus === RECRUIT_STATUS_REJECTED) flash(row.id, "반려 사유를 선택해 주세요");
  };

  const changeRejectReason = async (row, code) => {
    const patch = { reject_reason: code };
    if (code !== "custom") patch.reject_reason_text = "";
    const ok = await patchRow(row.id, patch);
    if (ok && code !== "custom") flash(row.id, "✓ 반려 사유 저장됨");
  };

  const saveRejectCustom = async (row) => {
    const text = String(rejectCustom[row.id] ?? row.reject_reason_text ?? "").trim();
    const ok = await patchRow(row.id, { reject_reason: "custom", reject_reason_text: text });
    if (ok) flash(row.id, "✓ 반려 사유 저장됨");
  };

  const copyRejectNotice = async (row) => {
    const ok = await copyText(buildRecruitRejectNotice(row, row.reject_reason || "", rejectCustom[row.id] ?? row.reject_reason_text ?? ""));
    flash(row.id, ok ? "✓ 반려 안내 문구 복사됨!" : "⚠️ 복사 실패 — 다시 눌러 주세요");
  };

  const deleteQa = async (row) => {
    setBusyId(row.id);
    try {
      await adminDeleteRecruitApplication(row.id);
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      flash("", "🧹 삭제 완료");
    } catch (e) {
      setError("삭제에 실패했습니다. 관리자 권한을 확인해 주세요.");
    } finally {
      setBusyId("");
    }
  };

  const kpiCard = (testId, label, value, tone) => (
    <div data-testid={testId} className={`rounded-2xl border-2 bg-white px-4 py-3 shadow-sm ${tone || "border-slate-200"}`}>
      <p className="text-[11px] font-black text-slate-500">{label}</p>
      <p className="mt-0.5 text-2xl font-black text-slate-900">{value}</p>
    </div>
  );

  return (
    <div data-testid="recruit2027-admin" className="space-y-5">
      {/* 마감 KPI 스트립 — 전체 지원자 · 🌍 글로벌 팀 · 🇲🇲 미얀마 팀 나란히 (카드 1탭 = 해당 팀만 보기, 다시 누르면 전체) */}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-4">
        <div data-testid="recruit-kpi-total" className="rounded-2xl border-2 border-amber-300 bg-white px-4 py-3 shadow-sm">
          <p className="text-[11px] font-black text-slate-500">전체 지원자</p>
          <p className="mt-0.5 text-2xl font-black text-slate-900">
            <span data-testid="recruit-kpi-total-count">{kpi.total}</span>
            <span className="ml-0.5 text-sm font-black text-slate-400">명</span>
          </p>
          <p className="text-[10.5px] font-bold text-slate-500">
            <KcfFlag>🌍</KcfFlag> 글로벌 <b data-testid="recruit-kpi-total-global" className="text-sky-700">{globalTeam.total}</b> +{" "}
            <KcfFlag>🇲🇲</KcfFlag> 미얀마{" "}
            <b data-testid="recruit-kpi-total-myanmar" className="text-amber-700">{myanmar.total}</b>
          </p>
        </div>
        <button
          type="button"
          data-testid="recruit-kpi-global"
          data-active={trackFilter === "global" ? "1" : "0"}
          aria-pressed={trackFilter === "global"}
          onClick={() => setTrackFilter((prev) => (prev === "global" ? "all" : "global"))}
          title="누르면 글로벌 팀(미얀마 제외)만 보기 (다시 누르면 전체)"
          className={`rounded-2xl border-2 bg-white px-4 py-3 text-left shadow-sm transition ${
            trackFilter === "global" ? "border-sky-500 ring-2 ring-sky-200" : "border-sky-200 hover:border-sky-400"
          }`}
        >
          <p className="text-[11px] font-black text-sky-700">
            <KcfFlag>🌍</KcfFlag> 글로벌 팀
          </p>
          <p className="mt-0.5 text-2xl font-black text-slate-900">
            <span data-testid="recruit-kpi-global-total">{globalTeam.total}</span>
            <span className="ml-0.5 text-sm font-black text-slate-400">명</span>
          </p>
          <p className="text-[10.5px] font-bold text-slate-500">
            접수 <b data-testid="recruit-kpi-global-received" className="text-emerald-700">{globalTeam.received}</b> · 전체{" "}
            <b data-testid="recruit-kpi-global-all" className="text-slate-800">{globalTeam.total}</b> · 반려{" "}
            <b data-testid="recruit-kpi-global-rejected" className="text-rose-700">{globalTeam.rejected}</b>
            {globalTeam.inProgress > 0 ? ` · 진행 ${globalTeam.inProgress}` : ""}
          </p>
        </button>
        <button
          type="button"
          data-testid="recruit-kpi-myanmar"
          data-active={trackFilter === "myanmar" ? "1" : "0"}
          aria-pressed={trackFilter === "myanmar"}
          onClick={() => setTrackFilter((prev) => (prev === "myanmar" ? "all" : "myanmar"))}
          title="누르면 미얀마 팀만 보기 (다시 누르면 전체)"
          className={`rounded-2xl border-2 bg-white px-4 py-3 text-left shadow-sm transition ${
            trackFilter === "myanmar" ? "border-amber-500 ring-2 ring-amber-200" : "border-amber-200 hover:border-amber-400"
          }`}
        >
          <p className="text-[11px] font-black text-amber-700">
            <KcfFlag>🇲🇲</KcfFlag> 미얀마 팀
          </p>
          <p className="mt-0.5 text-2xl font-black text-slate-900">
            <span data-testid="recruit-kpi-myanmar-total">{myanmar.total}</span>
            <span className="ml-0.5 text-sm font-black text-slate-400">명</span>
          </p>
          <p className="text-[10.5px] font-bold text-slate-500">
            접수 <b data-testid="recruit-kpi-myanmar-received" className="text-emerald-700">{myanmar.received}</b> · 전체{" "}
            <b data-testid="recruit-kpi-myanmar-all" className="text-slate-800">{myanmar.total}</b> · 반려{" "}
            <b data-testid="recruit-kpi-myanmar-rejected" className="text-rose-700">{myanmar.rejected}</b>
            {myanmar.inProgress > 0 ? ` · 진행 ${myanmar.inProgress}` : ""}
          </p>
        </button>
        {kpiCard("recruit-kpi-videos", "영상 제출", kpi.videos, "border-emerald-200")}
        {kpiCard("recruit-kpi-leveltested", "레벨테스트 완료", kpi.levelTested, "border-sky-200")}
        {kpiCard("recruit-kpi-assigned", "반 배정 완료", kpi.assigned, "border-indigo-200")}
        <div
          data-testid="recruit-kpi-deadline"
          data-closed={cd.closed ? "1" : "0"}
          className="rounded-2xl border-2 border-rose-300 bg-gradient-to-br from-rose-50 to-amber-50 px-4 py-3 shadow-sm"
        >
          <p className="text-[11px] font-black text-rose-700">마감 {RECRUIT_2027_DEADLINE_DATE}</p>
          <p className="mt-0.5 text-2xl font-black text-rose-700">
            {cd.closed ? "마감" : cd.dLabel === "D-DAY" ? "D-DAY" : cd.dLabel}
          </p>
          <p className="text-[10.5px] font-bold text-slate-500">
            {cd.closed ? "모집 기간이 끝났어요" : `${cd.days}일 ${cd.hours}시간 남음`}
          </p>
        </div>
      </div>

      {/* 필터 */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
        <span className="text-[11px] font-black text-slate-500">상태</span>
        {[{ id: "all", label: "전체" }, ...RECRUIT_STATUSES].map((s) => (
          <button
            key={s.id}
            type="button"
            data-testid={`recruit-filter-status-${s.id}`}
            onClick={() => setStatusFilter(s.id)}
            className={`rounded-full px-3 py-1.5 text-[11.5px] font-black transition ${
              statusFilter === s.id ? "bg-blue-600 text-white shadow" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {s.label}
          </button>
        ))}
        <span className="ml-2 text-[11px] font-black text-slate-500">반</span>
        {RECRUIT_CLASS_FILTERS.map((c) => (
          <button
            key={c.id}
            type="button"
            data-testid={`recruit-filter-class-${c.id}`}
            onClick={() => setClassFilter(c.id)}
            className={`rounded-full px-3 py-1.5 text-[11.5px] font-black transition ${
              classFilter === c.id ? "bg-amber-500 text-white shadow" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {c.label}
          </button>
        ))}
        <span className="ml-2 text-[11px] font-black text-slate-500">트랙</span>
        {[
          { id: "all", label: `전체 (${kpi.total})`, testid: "recruit-filter-track-all", active: "bg-slate-800 text-white shadow" },
          { id: "global", flag: "🌍", label: `글로벌 팀 (${globalTeam.total})`, testid: "recruit-filter-track-global", active: "bg-sky-600 text-white shadow" },
          { id: "myanmar", flag: "🇲🇲", label: `미얀마 팀 (${myanmar.total})`, testid: "recruit-filter-track-myanmar", active: "bg-amber-600 text-white shadow" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            data-testid={t.testid}
            data-active={trackFilter === t.id ? "1" : "0"}
            aria-pressed={trackFilter === t.id}
            onClick={() => setTrackFilter(t.id)}
            className={`rounded-full px-3 py-1.5 text-[11.5px] font-black transition ${
              trackFilter === t.id ? t.active : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {t.flag ? (
              <>
                <KcfFlag>{t.flag}</KcfFlag>{" "}
              </>
            ) : null}
            {t.label}
          </button>
        ))}
        <button
          type="button"
          data-testid="recruit-refresh"
          onClick={load}
          className="ml-auto rounded-xl border border-slate-200 px-3 py-1.5 text-[11.5px] font-black text-slate-600 hover:bg-slate-50"
        >
          🔄 새로고침
        </button>
      </div>

      {error ? (
        <p data-testid="recruit-admin-error" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 ring-1 ring-rose-200">
          ⚠️ {error}
        </p>
      ) : null}
      {notice.id === "" && notice.text ? (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-700 ring-1 ring-emerald-200" data-testid="recruit-admin-notice">
          {notice.text}
        </p>
      ) : null}

      {loading ? (
        <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm font-bold text-slate-400">지원서를 불러오는 중…</p>
      ) : filtered.length === 0 ? (
        <p data-testid="recruit-admin-empty" className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-bold text-slate-500">
          {rows.length === 0
            ? "아직 접수된 지원서가 없어요."
            : trackFilter === "myanmar" && myanmar.total === 0
              ? "🇲🇲 미얀마 팀 신청은 아직 없어요."
              : trackFilter === "global" && globalTeam.total === 0
                ? "🌍 글로벌 팀 신청은 아직 없어요."
                : "이 필터에 맞는 지원서가 없어요."}
        </p>
      ) : (
        <div className="space-y-3">
          {filtered.map((row) => {
            const vinfo = describeVideoLink(row.intro_video_url);
            const gf = growthForms[row.id] || growthToForm(row.growth);
            const scoreVal = scores[row.id] != null ? scores[row.id] : "";
            const isPreview = previewId === row.id;
            return (
              <article
                key={row.id}
                data-testid={`recruit-row-${row.id}`}
                className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black text-slate-900">{row.name || "(이름 없음)"}</h3>
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-black text-amber-800">{row.app_code || row.id}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-black text-slate-600">{classLabel(row.class_id)}</span>
                      {isMyanmarApplication(row) ? (
                        <span
                          data-testid={`recruit-myanmar-badge-${row.id}`}
                          data-track={row.track || ""}
                          className="rounded-full bg-amber-500 px-2 py-0.5 text-[10.5px] font-black text-white ring-1 ring-amber-300"
                        >
                          🇲🇲 미얀마{row.track ? ` · ${row.track}` : ""}
                        </span>
                      ) : null}
                      <span
                        data-testid={`recruit-status-badge-${row.id}`}
                        data-status={row.status || "received"}
                        className={
                          (row.status || "received") === RECRUIT_STATUS_REJECTED
                            ? "rounded-full bg-rose-100 px-2 py-0.5 text-[10.5px] font-black text-rose-700 ring-1 ring-rose-300"
                            : "rounded-full bg-blue-50 px-2 py-0.5 text-[10.5px] font-black text-blue-700"
                        }
                      >
                        {statusLabel(row.status || "received")}
                      </span>
                      <span
                        data-testid={`recruit-participation-badge-${row.id}`}
                        data-participation={row.participation_2026 || ""}
                        className={
                          row.participation_2026 === "active"
                            ? "rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-black text-emerald-800 ring-1 ring-emerald-200"
                            : row.participation_2026 === "inactive"
                              ? "rounded-full bg-orange-100 px-2 py-0.5 text-[10.5px] font-black text-orange-800 ring-1 ring-orange-300"
                              : row.participation_2026 === "new_student"
                                ? "rounded-full bg-sky-100 px-2 py-0.5 text-[10.5px] font-black text-sky-800 ring-1 ring-sky-200"
                                : "rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-black text-slate-400"
                        }
                      >
                        🗓️ 2026 참여: {participationLabel(row.participation_2026)}
                      </span>
                      <span
                        data-testid={`recruit-consent-badge-${row.id}`}
                        data-consent={row.research_consent === true ? "1" : "0"}
                        className={
                          row.research_consent === true
                            ? "rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-black text-emerald-800 ring-1 ring-emerald-200"
                            : "rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-black text-slate-400"
                        }
                      >
                        🔬 연구 {row.research_consent === true ? "동의" : "미동의"}
                      </span>
                    </div>
                    <p className="mt-1 break-keep text-xs font-semibold text-slate-500">
                      🌍 {row.country || "—"}{row.timezone ? ` (${row.timezone})` : ""} · ✉️ {row.email || "—"}{row.contact ? ` · 💬 ${row.contact}` : ""} · 🕒 {fmtDate(row.created_date)}
                      {row.track || row.src || row.lang
                        ? ` · 🇲🇲 track:${row.track || "—"}${row.src ? ` · src:${row.src}` : ""}${row.lang ? ` · lang:${row.lang}` : ""}`
                        : ""}
                    </p>
                    {row.korean_level || row.goal ? (
                      <p className="mt-0.5 break-keep text-xs font-semibold text-slate-500">
                        🗣️ {row.korean_level || "—"}{row.goal ? ` · 🎯 ${row.goal}` : ""}
                      </p>
                    ) : null}
                    <p className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] font-black" data-testid={`recruit-leveltests-${row.id}`}>
                      <span className="text-slate-500">📝 레벨테스트</span>
                      {KC2027_LT_STAGES.map((st) => {
                        const rec = row.level_tests && row.level_tests[st];
                        const hasRec = rec && (rec.total != null || rec.accuracy != null);
                        const acc = hasRec ? Math.round(Number(rec.accuracy != null ? rec.accuracy : (Number(rec.total) ? (Number(rec.score) / Number(rec.total)) * 100 : 0)) || 0) : 0;
                        return (
                          <span
                            key={st}
                            data-testid={`recruit-lt-${st}-${row.id}`}
                            className={hasRec ? "rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-800 ring-1 ring-indigo-200" : "rounded-full bg-slate-100 px-2 py-0.5 text-slate-400"}
                          >
                            {KC2027_LT_LABELS[st]}: {hasRec ? `${Math.round(Number(rec.score) || 0)}/${Math.round(Number(rec.total) || 0)} (${acc}%)` : "—"}
                          </span>
                        );
                      })}
                    </p>
                    {row.placement && row.placement.class_id ? (
                      <p className="mt-1 break-keep text-[10.5px] font-bold text-slate-400" data-testid={`recruit-placement-${row.id}`}>
                        🎯 배정: {classLabel(String(row.placement.class_id || "").toLowerCase())} · {row.placement.basis || "—"} · {row.placement.assigned_by || "—"}{row.placement.assigned_at ? ` · ${fmtDate(row.placement.assigned_at)}` : ""}
                      </p>
                    ) : null}
                    <p className="mt-1 break-keep text-[11px] font-bold text-slate-400">
                      {row.start_confirm ? "✅ 시작 확인" : "⬜ 시작 미확인"} · {row.push_ack ? "🔔 푸시 허용 동의" : "🔕 푸시 미동의"} · {row.owner_user_id ? "👤 로그인 제출" : "👥 비로그인 제출"}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {vinfo.watchUrl ? (
                      <>
                        <a
                          href={vinfo.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`recruit-video-${row.id}`}
                          className="rounded-xl bg-amber-500 px-3 py-2 text-xs font-black text-white shadow hover:bg-amber-600"
                        >
                          🎬 자기소개 영상 보기
                        </a>
                        {vinfo.kind === "youtube" || vinfo.kind === "gdrive" ? (
                          <button
                            type="button"
                            data-testid={`recruit-video-preview-toggle-${row.id}`}
                            onClick={() => setPreviewId(isPreview ? "" : row.id)}
                            className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-black text-amber-700 hover:bg-amber-50"
                          >
                            {isPreview ? "▲ 미리보기 닫기" : "▼ 미리보기"}
                          </button>
                        ) : null}
                      </>
                    ) : (
                      <span className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-black text-rose-600 ring-1 ring-rose-200" data-testid={`recruit-video-missing-${row.id}`}>
                        ⚠️ 영상 링크 없음
                      </span>
                    )}
                    <button
                      type="button"
                      data-testid={`recruit-copy-${row.id}`}
                      onClick={() => copyGuide(row)}
                      className="rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-800 hover:bg-emerald-100"
                    >
                      📋 안내/앱설치 푸시 문구 복사
                    </button>
                    <button
                      type="button"
                      data-testid={`recruit-delete-${row.id}`}
                      onClick={() => deleteQa(row)}
                      disabled={busyId === row.id}
                      className="rounded-xl border-2 border-rose-200 bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      🧹 QA 삭제
                    </button>
                  </div>
                </div>

                {isPreview && vinfo.embedUrl ? (
                  <div className="mt-3 aspect-video w-full overflow-hidden rounded-xl bg-black">
                    <iframe
                      data-testid="recruit-video-preview-frame"
                      src={vinfo.embedUrl}
                      title={`${row.name || "applicant"} intro video`}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : null}

                {vinfo.watchUrl ? (
                  <p className="mt-2 break-all text-[10.5px] font-semibold text-slate-400">🔗 {vinfo.watchUrl}</p>
                ) : null}

                {/* 점수·반·상태 */}
                <div className="mt-3 grid gap-2 rounded-2xl bg-slate-50 p-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-black text-slate-500">레벨테스트 점수 (0~100)</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      inputMode="numeric"
                      data-testid={`recruit-score-${row.id}`}
                      value={scoreVal}
                      onChange={(e) => setScores((prev) => ({ ...prev, [row.id]: e.target.value }))}
                      onBlur={() => saveScore(row)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      placeholder="예) 72"
                      className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-black outline-none focus:border-blue-400"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-black text-slate-500">반 배정</span>
                    <select
                      data-testid={`recruit-class-${row.id}`}
                      value={row.class_id || ""}
                      onChange={(e) => changeClass(row, e.target.value)}
                      disabled={busyId === row.id}
                      className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-black outline-none focus:border-blue-400"
                    >
                      {RECRUIT_CLASS_OPTIONS.map((c) => (
                        <option key={c.id || "none"} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-black text-slate-500">진행 상태</span>
                    <select
                      data-testid={`recruit-status-${row.id}`}
                      value={row.status || "received"}
                      onChange={(e) => changeStatus(row, e.target.value)}
                      disabled={busyId === row.id}
                      className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2 text-sm font-black outline-none focus:border-blue-400"
                    >
                      {RECRUIT_STATUSES.map((s) => (
                        <option key={s.id} value={s.id}>{s.label}</option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* 반려 사유 선택 · 한·영 반려 안내 문구 복사 */}
                {(row.status || "received") === RECRUIT_STATUS_REJECTED ? (
                  <div
                    data-testid={`recruit-reject-panel-${row.id}`}
                    className="mt-3 rounded-2xl border-2 border-rose-200 bg-rose-50 p-3"
                  >
                    <p className="text-xs font-black text-rose-800">⚠️ 반려 사유</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <select
                        data-testid={`recruit-reject-reason-${row.id}`}
                        value={row.reject_reason || ""}
                        onChange={(e) => changeRejectReason(row, e.target.value)}
                        disabled={busyId === row.id}
                        className="w-full rounded-xl border-2 border-rose-200 bg-white px-3 py-2 text-sm font-black outline-none focus:border-rose-400"
                      >
                        <option value="">반려 사유 선택</option>
                        {RECRUIT_REJECT_REASONS.map((r) => (
                          <option key={r.id} value={r.id}>{r.label}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        data-testid={`recruit-reject-copy-${row.id}`}
                        onClick={() => copyRejectNotice(row)}
                        className="rounded-xl border-2 border-rose-300 bg-white px-3 py-2 text-xs font-black text-rose-800 hover:bg-rose-100"
                      >
                        📋 반려 안내 문구 복사
                      </button>
                    </div>
                    {row.reject_reason === "custom" ? (
                      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          dir="auto"
                          data-testid={`recruit-reject-custom-${row.id}`}
                          value={rejectCustom[row.id] ?? row.reject_reason_text ?? ""}
                          onChange={(e) => setRejectCustom((prev) => ({ ...prev, [row.id]: e.target.value }))}
                          placeholder="직접 입력할 반려 사유"
                          className="w-full flex-1 rounded-xl border-2 border-rose-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-rose-400"
                        />
                        <button
                          type="button"
                          data-testid={`recruit-reject-custom-save-${row.id}`}
                          onClick={() => saveRejectCustom(row)}
                          disabled={busyId === row.id}
                          className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-50"
                        >
                          💾 사유 저장
                        </button>
                      </div>
                    ) : null}
                    {row.reject_reason && row.reject_reason !== "custom" ? (
                      <p data-testid={`recruit-reject-reason-label-${row.id}`} className="mt-1.5 text-[11.5px] font-black text-rose-700">
                        반려 사유: {rejectReasonLabel(row.reject_reason, row.reject_reason_text)}
                      </p>
                    ) : null}
                    {row.reject_reason === "custom" && String(row.reject_reason_text || "").trim() ? (
                      <p data-testid={`recruit-reject-reason-label-${row.id}`} className="mt-1.5 text-[11.5px] font-black text-rose-700">
                        반려 사유: {row.reject_reason_text}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {/* 3·6·12개월 성장 기록 관리 */}
                <details className="mt-3 rounded-2xl border border-slate-200 bg-white p-3" data-testid={`recruit-growth-${row.id}`}>
                  <summary className="cursor-pointer text-xs font-black text-slate-700">
                    🌱 3·6·12개월 성장 기록 관리 (영상 링크·메모)
                  </summary>
                  <div className="mt-2 grid gap-2 md:grid-cols-3">
                    {["m3", "m6", "m12"].map((m) => (
                      <div key={m} className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-[11px] font-black text-slate-600">
                          {m === "m3" ? "3개월 변화" : m === "m6" ? "6개월 변화" : "12개월 변화"}
                        </p>
                        <input
                          type="url"
                          dir="auto"
                          data-testid={`recruit-growth-${row.id}-${m}-url`}
                          value={(gf[m] && gf[m].video_url) || ""}
                          onChange={(e) => setGrowthField(row.id, m, "video_url", e.target.value)}
                          placeholder="영상 링크 https://..."
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold outline-none focus:border-blue-400"
                        />
                        <input
                          type="text"
                          dir="auto"
                          data-testid={`recruit-growth-${row.id}-${m}-note`}
                          value={(gf[m] && gf[m].note) || ""}
                          onChange={(e) => setGrowthField(row.id, m, "note", e.target.value)}
                          placeholder="메모 (예: 점수 60→85, 말하기 자연스러워짐)"
                          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold outline-none focus:border-blue-400"
                        />
                        <button
                          type="button"
                          data-testid={`recruit-growth-${row.id}-${m}-save`}
                          onClick={() => saveGrowth(row, m)}
                          disabled={busyId === row.id}
                          className="mt-1 rounded-lg bg-slate-700 px-2.5 py-1.5 text-[11px] font-black text-white hover:bg-slate-800 disabled:opacity-50"
                        >
                          💾 저장
                        </button>
                      </div>
                    ))}
                  </div>
                </details>

                {notice.id === row.id && notice.text ? (
                  <p data-testid={`recruit-row-notice-${row.id}`} className="mt-2 text-[11.5px] font-black text-emerald-700">
                    {notice.text}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
