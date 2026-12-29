import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  ChevronDown,
  Download,
  FlaskConical,
  Gamepad2,
  ListChecks,
  RefreshCw,
  Search,
  Target,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadAdminUnifiedHistory } from "@/lib/adminUnifiedHistoryService";
import {
  APP_TILE_META,
  APP_TILE_SHORT,
  FILTER_DEFS,
  SORT_DEFS,
  TRAFFIC_DEFS,
  buildCsv,
  buildStudentRows,
  filterRows,
  filterRowsByTraffic,
  formatKstDateTime,
  formatTestDate,
  kstDayOf,
  sortRows,
  summarizeCohort,
} from "@/lib/adminUnifiedHistory";
import {
  Class60ReviewFeed,
  CohortTrajectoryChart,
  SkillActivityBars,
  StudentClass60Block,
} from "@/components/admin/Class60AdminPanels";

/**
 * 📊 전체 학생 통합 이력 (5대 앱 합산) — 관리자 · #/admin?section=unified-history
 *
 *  · 5대 앱(말문클릭 · 말문 3D · 배틀링고 · 읽기클릭 · 한영 입트임)이 함께 쓰는
 *    playon-academy Firestore `student_history` 를 학생별 한 줄로 합산한다.
 *  · 읽기 전용(GET 만) · ₩0 · [새로고침] 을 누를 때만 조회한다(실시간 구독 없음).
 *  · 상단 요약 5칸 · 필터/정렬/검색 · 학생 클릭 → 최근 20세션·한글 도장 N/140·Pre/Mid/Post 상세.
 *  · [📥 엑셀 CSV 저장] — UTF-8 BOM 포함 · 현재 필터 결과 전체.
 *  · 관리자 전용 화면(AdminRoute 가 admin 계정만 통과시킨다).
 */

const STAGES = ["pre", "mid4", "mid8", "post12"];
const STAGE_LABEL = { pre: "Pre", mid4: "Mid4", mid8: "Mid8", post12: "Post12" };

function formatMD(day) {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(day || ""));
  return m ? `${m[1]}/${m[2]}` : "";
}

function fmtAcc(v) {
  if (v == null || !Number.isFinite(Number(v))) return "–";
  return String(Math.round(Number(v) * 10) / 10);
}

function cls(...parts) {
  return parts.filter(Boolean).join(" ");
}

const CLASS_BADGE = {
  BEGINNER: "border-amber-200 bg-amber-50 text-amber-700",
  INTERMEDIATE: "border-blue-200 bg-blue-50 text-blue-700",
  none: "border-slate-200 bg-slate-50 text-slate-500",
};

function RowBadges({ row }) {
  const penaltyShow = row.penalty && (row.penalty.warnings > 0 || row.penalty.permanent);
  const penaltyTone = row.penalty && row.penalty.stageKey === "EXPELLED"
    ? "border-slate-800 bg-slate-800 text-white"
    : row.penalty && row.penalty.stageKey === "WARN1"
      ? "border-amber-200 bg-amber-50 text-amber-700"
      : row.penalty && row.penalty.stageKey === "WARN2"
        ? "border-orange-200 bg-orange-50 text-orange-700"
        : "border-rose-200 bg-rose-50 text-rose-700";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={cls("rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold", CLASS_BADGE[row.classId] || CLASS_BADGE.none)}>
        {row.classLabel}
      </span>
      {row.roleLabel ? (
        <span className={cls(
          "rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold",
          row.approved ? "border-violet-200 bg-violet-50 text-violet-700" : row.roleLabel === "지원자" ? "border-sky-200 bg-sky-50 text-sky-700" : "border-slate-200 bg-slate-50 text-slate-500"
        )}>
          {row.roleLabel}
        </span>
      ) : null}
      <span className={cls(
        "rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold",
        row.consent && row.consent.on ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-50 text-slate-500"
      )}>
        {row.consent && row.consent.on ? "연구 동의" : "미동의"}
      </span>
      {penaltyShow ? (
        <span className={cls("rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold", penaltyTone)}>
          ⚠ {row.penalty.label}
        </span>
      ) : null}
      {row.traffic ? (
        <span
          data-testid="uh-traffic-badge"
          data-traffic={row.traffic.id}
          title={`신호등 — ${row.traffic.label}`}
          className={cls(
            "rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold",
            row.traffic.id === "green"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : row.traffic.id === "yellow"
                ? "border-amber-200 bg-amber-50 text-amber-700"
                : "border-rose-200 bg-rose-50 text-rose-700"
          )}
        >
          {row.traffic.emoji} {row.traffic.label}
        </span>
      ) : null}
    </span>
  );
}

/** 교실 60분 수업 핵심 지표 한 줄 — 60분 세션 수 · Pre→최신 Δ · 마지막 활동 */
function Class60Line({ row }) {
  const c60 = row.class60 || { sessions: 0 };
  const gain = row.gain ? `${row.gain.gainPp > 0 ? "+" : ""}${row.gain.gainPp}%p` : "—";
  const days = row.daysSinceLast == null ? "기록 없음" : row.daysSinceLast === 0 ? "오늘" : `${row.daysSinceLast}일 전`;
  return (
    <div data-testid="uh-class60-line" data-sessions={c60.sessions || 0} className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-slate-500">
      <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-extrabold text-emerald-700" title="주 3회×60분 수업 후기 저장 수">
        🎓 60분 {c60.sessions || 0}회
      </span>
      <span title="Pre 대비 최신 레벨테스트 향상폭">Pre→최신 Δ {gain}</span>
      <span title="마지막 활동일">🕒 {days}</span>
      {c60.videoLinks ? (
        <span className="inline-flex flex-wrap items-center gap-1" title="제출한 실제 게임 영상 숙제 — SNS 동의/비공개">
          <span className="text-sky-700">🎬 {c60.videoLinks}</span>
          <span data-testid="uh-class60-sns-badge" data-sns="1" className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">📢 SNS 동의 {c60.snsConsent || 0}</span>
          <span data-testid="uh-class60-private-badge" data-sns="0" className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-600">🔒 비공개 {c60.videoPrivate || 0}</span>
        </span>
      ) : null}
    </div>
  );
}

function AppChips({ row }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {(row.tiles || []).map((t) => {
        const meta = APP_TILE_META[t.id] || {};
        const on = t.count > 0;
        return (
          <span
            key={t.id}
            data-testid={`uh-app-${t.id}`}
            title={`${t.ko} · ${t.count}판 · ${t.items}문항 · ${t.minutes}분${t.accuracy != null ? ` · 정확도 ${t.accuracy}%` : ""}`}
            className={cls(
              "inline-flex items-center gap-0.5 rounded-lg border px-1.5 py-0.5 text-[11px] font-extrabold",
              on ? "" : "border-slate-200 bg-slate-50 text-slate-400"
            )}
            style={on ? { borderColor: `${meta.color}55`, backgroundColor: `${meta.color}14`, color: meta.color } : undefined}
          >
            <span aria-hidden="true">{meta.emoji}</span>
            <span>{APP_TILE_SHORT[t.id]}</span>
            <span className="tabular-nums">{t.count}</span>
          </span>
        );
      })}
      {row.other && row.other.count > 0 ? (
        <span
          title={`5대 앱 밖 기록(영고 등) · ${row.other.count}판 · ${row.other.items}문항`}
          className="rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-extrabold text-slate-500"
        >
          기타 <span className="tabular-nums">{row.other.count}</span>
        </span>
      ) : null}
      {row.hangulStamps > 0 ? (
        <span
          title="한글 소리 룰렛 140칸 마스터 도장"
          className={cls(
            "inline-flex items-center gap-0.5 rounded-lg border px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums",
            row.hangulStamps >= 140 ? "border-amber-300 bg-amber-50 text-amber-700" : "border-slate-200 bg-white text-slate-600"
          )}
        >
          🎡 {row.hangulStamps}/140
        </span>
      ) : null}
    </div>
  );
}

function GainBadge({ gain }) {
  const v = gain.gainPp;
  const tone = v > 0
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : v < 0
      ? "border-rose-200 bg-rose-50 text-rose-700"
      : "border-slate-200 bg-slate-50 text-slate-600";
  return (
    <span
      data-testid="uh-gain"
      title={`${STAGE_LABEL[gain.stage]} 대비 Pre ${fmtAcc(gain.preAccuracy)}% → ${fmtAcc(gain.toAccuracy)}%`}
      className={cls("inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums", tone)}
    >
      {v > 0 ? "+" : ""}{v}%p
    </span>
  );
}

function ExamStrip({ row }) {
  if (!row.hasTests) {
    return <span className="text-[11px] font-semibold text-slate-400">레벨테스트 기록 없음</span>;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] font-bold tabular-nums" data-testid="uh-exam-strip">
      {STAGES.map((st, i) => {
        const t = row.levelTests[st];
        const acc = t ? t.accuracy : null;
        return (
          <React.Fragment key={st}>
            {i > 0 ? <span className="text-slate-300">→</span> : null}
            <span
              className={acc == null ? "text-slate-400" : "text-slate-700"}
              title={t ? `${STAGE_LABEL[st]} ${t.score}/${t.total} · ${formatTestDate(t.taken_at)}` : "미응시"}
            >
              <span className="text-slate-400">{STAGE_LABEL[st]} </span>
              {fmtAcc(acc)}{acc != null ? "%" : ""}
            </span>
          </React.Fragment>
        );
      })}
      {row.gain ? <GainBadge gain={row.gain} /> : null}
    </div>
  );
}

function StatBox({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 px-1.5 py-1 text-center">
      <div className="text-[10px] font-bold text-slate-500">{label}</div>
      <div className="text-sm font-extrabold tabular-nums text-slate-800">{value}</div>
    </div>
  );
}

function StudentDetail({ row }) {
  const recent = row.sessions.slice(0, 20);
  const pct = Math.round((row.hangulStamps / 140) * 100);
  return (
    <div data-testid="uh-detail" className="border-t border-slate-100 bg-slate-50 px-3 py-3">
      <div className="grid gap-3 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-3">
          <h4 className="text-xs font-extrabold text-slate-700">🎡 한글 소리 룰렛 도장</h4>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-sm font-extrabold tabular-nums text-slate-800" data-testid="uh-stamps">
              {row.hangulStamps}/140
            </span>
          </div>
          <p className="mt-1 text-[11px] font-semibold text-slate-500">
            {row.hangulStamps >= 140 ? "140칸 모두 완료! 🎉" : row.hangulStamps > 0 ? `${140 - row.hangulStamps}칸 남음` : "아직 도장 기록이 없어요."}
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-3">
          <h4 className="text-xs font-extrabold text-slate-700">🎓 레벨테스트 (Pre → Mid4 → Mid8 → Post12)</h4>
          <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {STAGES.map((st) => {
              const t = row.levelTests[st];
              return (
                <div
                  key={st}
                  className={cls(
                    "rounded-lg border p-1.5",
                    t ? "border-blue-200 bg-blue-50" : "border-dashed border-slate-200 bg-slate-50"
                  )}
                >
                  <div className="text-[10px] font-extrabold text-slate-500">{STAGE_LABEL[st]}</div>
                  <div className="text-sm font-extrabold tabular-nums text-slate-800">{t ? `${fmtAcc(t.accuracy)}%` : "—"}</div>
                  <div className="text-[10px] font-semibold tabular-nums text-slate-500">{t ? `${t.score}/${t.total}점` : "미응시"}</div>
                  <div className="text-[10px] font-semibold tabular-nums text-slate-400">{t ? formatTestDate(t.taken_at) : ""}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] font-semibold text-slate-500">
            {row.gain
              ? `향상 ${fmtAcc(row.gain.preAccuracy)}% → ${fmtAcc(row.gain.toAccuracy)}% (${row.gain.gainPp > 0 ? "+" : ""}${row.gain.gainPp}%p · ${STAGE_LABEL[row.gain.stage]} 기준)`
              : row.hasTests
                ? "Pre 와 이후 단계가 모두 있고 같은 난이도(form_id)일 때 향상폭을 계산해요."
                : "아직 레벨테스트 기록이 없어요."}
          </p>
        </section>
      </div>

      <StudentClass60Block row={row} />

      <section className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
        <h4 className="text-xs font-extrabold text-slate-700">
          📅 최근 20세션
          {row.sessions.length > recent.length ? <span className="ml-1 font-semibold text-slate-400">(전체 {row.sessions.length}판)</span> : null}
        </h4>
        {recent.length ? (
          <div className="mt-2 space-y-1">
            {recent.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-600">
                <span className="w-[74px] shrink-0 tabular-nums text-slate-500">{formatKstDateTime(s.at)}</span>
                <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-extrabold text-slate-700">{s.appLabel}</span>
                <span className="font-bold text-slate-700">{s.gameLabel}</span>
                <span className="ml-auto tabular-nums"><b className="text-slate-800">{s.score}점</b> · {s.total}문항 · {s.acc}%</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs font-semibold text-slate-400">아직 학습 세션이 없어요.</p>
        )}
      </section>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500">
        <span>
          연구 동의: <b className={row.consent && row.consent.on ? "text-emerald-600" : "text-slate-600"}>{row.consent && row.consent.on ? "동의" : "미동의"}</b>
          {row.consent && row.consent.at ? ` (${formatTestDate(row.consent.at)})` : ""}
        </span>
        <span>
          경고: <b className="text-slate-700">{row.penalty ? `${row.penalty.label}${row.penalty.warnings ? ` (${row.penalty.warnings}회)` : ""}` : "기록 없음"}</b>
        </span>
        <span>통합 이력 키: <code className="rounded bg-slate-100 px-1 text-[10px]">{row.key}</code></span>
        {row.email ? <span className="break-all">{row.email}</span> : null}
      </div>
    </div>
  );
}

function StudentRow({ row, expanded, onToggle }) {
  const g = row.growth;
  const accText = g.count > 0 ? `${g.avgAccuracy}%` : "—";
  const recentText = row.lastDay
    ? `${formatMD(row.lastDay)}${row.daysSinceLast != null ? ` (${row.daysSinceLast}일 전)` : ""}`
    : "기록 없음";
  return (
    <div
      data-testid="uh-row"
      data-key={row.key}
      className={cls("overflow-hidden rounded-2xl border bg-white transition", expanded ? "border-blue-300 shadow-sm" : "border-slate-200")}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded ? "true" : "false"}
        className="w-full px-3.5 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {/* ── 모바일 카드 (lg 미만) ── */}
        <div className="lg:hidden">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="break-all text-[15px] font-extrabold text-slate-800">{row.name}</span>
                <RowBadges row={row} />
              </div>
              <div className="mt-0.5 truncate text-xs text-slate-500">{row.email || "이메일 없음"}</div>
            </div>
            <div className="shrink-0 text-right text-[11px] font-bold text-slate-500">최근 {recentText}</div>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            <StatBox label="판수" value={g.count} />
            <StatBox label="문항" value={g.items.toLocaleString("ko-KR")} />
            <StatBox label="정확도" value={accText} />
            <StatBox label="학습 분" value={g.minutes} />
          </div>
          <div className="mt-2"><AppChips row={row} /></div>
          <Class60Line row={row} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <ExamStrip row={row} />
            <span className="ml-auto inline-flex items-center gap-0.5 text-[11px] font-bold text-blue-600">
              자세히 보기
              <ChevronDown className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>

        {/* ── 데스크톱 표 한 줄 (lg 이상) ── */}
        <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1.05fr)_minmax(0,1.6fr)_minmax(0,1.2fr)] lg:items-center lg:gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-extrabold text-slate-800" title={row.name}>{row.name}</span>
              <RowBadges row={row} />
            </div>
            <div className="mt-0.5 truncate text-[11px] text-slate-500">{row.email || "이메일 없음"}</div>
          </div>
          <div className="text-xs">
            <div className="font-extrabold tabular-nums text-slate-800">{g.count}판 · {g.items.toLocaleString("ko-KR")}문항</div>
            <div className="text-[11px] font-semibold tabular-nums text-slate-500">정확도 {accText} · {g.minutes}분</div>
            <div className="text-[11px] font-semibold text-slate-400">최근 {recentText}</div>
          </div>
          <div className="min-w-0"><AppChips row={row} /><Class60Line row={row} /></div>
          <div>
            <ExamStrip row={row} />
            <div className="mt-1 flex w-fit items-center gap-0.5 text-[11px] font-bold text-blue-600">
              자세히 보기
              <ChevronDown className="h-3.5 w-3.5" />
            </div>
          </div>
        </div>
      </button>
    </div>
  );
}

export default function UnifiedHistorySection() {
  const [state, setState] = useState({ loading: true, error: "", data: null });
  const [sort, setSort] = useState("items");
  const [filter, setFilter] = useState("all");
  const [traffic, setTraffic] = useState("all");
  const [query, setQuery] = useState("");
  const [openKey, setOpenKey] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [csvSavedAt, setCsvSavedAt] = useState(0);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await loadAdminUnifiedHistory();
      setState({ loading: false, error: data.historyError || "", data });
      setNowMs(Date.now());
      setOpenKey("");
    } catch (e) {
      setState((prev) => ({ ...prev, loading: false, error: String((e && e.message) || e || "load_failed") }));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const built = useMemo(() => {
    if (!state.data) return { rows: [], meta: {} };
    return buildStudentRows({ ...state.data, nowMs });
  }, [state.data, nowMs]);

  const rows = built.rows;
  const meta = built.meta || {};
  const cohort = useMemo(() => summarizeCohort(rows, meta), [rows, meta]);
  const visible = useMemo(
    () => sortRows(filterRowsByTraffic(filterRows(rows, { filter, q: query }), traffic), sort),
    [rows, filter, query, traffic, sort]
  );
  const filterCounts = useMemo(() => {
    const out = {};
    for (const f of FILTER_DEFS) out[f.id] = filterRows(rows, { filter: f.id, q: query }).length;
    return out;
  }, [rows, query]);
  const trafficCounts = useMemo(() => {
    const base = filterRows(rows, { filter, q: query });
    const out = {};
    for (const d of TRAFFIC_DEFS) out[d.id] = filterRowsByTraffic(base, d.id).length;
    return out;
  }, [rows, filter, query]);
  const openRow = useMemo(() => rows.find((r) => r.key === openKey) || null, [rows, openKey]);

  useEffect(() => {
    if (!openKey) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setOpenKey(""); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openKey]);

  const handleCsv = () => {
    try {
      const csv = buildCsv(visible);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const stamp = kstDayOf(nowMs).replace(/-/g, "");
      a.href = url;
      a.download = `말문클릭_전체학생통합이력_${stamp}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      setCsvSavedAt(Date.now());
    } catch (e) {
      setState((prev) => ({ ...prev, error: String((e && e.message) || e || "csv_failed") }));
    }
  };

  const kpis = [
    { id: "students", label: "전체 학생 수", value: cohort.students.toLocaleString("ko-KR"), sub: `기록 있는 학생 ${cohort.activeStudents}명`, icon: Users, tone: "bg-blue-50 text-blue-600" },
    { id: "plays", label: "총 풀이 판수", value: cohort.plays.toLocaleString("ko-KR"), sub: "5대 앱 합산", icon: Gamepad2, tone: "bg-emerald-50 text-emerald-600" },
    { id: "items", label: "총 문항 수", value: cohort.items.toLocaleString("ko-KR"), sub: `총 학습 ${cohort.minutes.toLocaleString("ko-KR")}분`, icon: ListChecks, tone: "bg-amber-50 text-amber-600" },
    { id: "accuracy", label: "평균 정확도", value: cohort.avgAccuracy == null ? "—" : `${cohort.avgAccuracy}%`, sub: "문항 수 가중 평균", icon: Target, tone: "bg-violet-50 text-violet-600" },
    { id: "consent", label: "연구 동의 학생", value: cohort.consentStudents.toLocaleString("ko-KR"), sub: "Pre→Mid→Post 집계 대상", icon: FlaskConical, tone: "bg-rose-50 text-rose-600" },
  ];

  return (
    <div className="space-y-4" data-testid="unified-history-section">
      {/* 안내 + 도구 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div className="min-w-0 text-sm leading-relaxed text-slate-600">
            <p className="font-bold text-slate-800">전체 학생 통합 이력 · 5대 앱 합산 <span className="font-semibold text-slate-500">(playon-academy · student_history)</span></p>
            <p className="mt-0.5 text-[13px]">
              <b>말문클릭(한글 소리 룰렛 포함) · 말문 3D · 배틀링고 · 읽기클릭 · 한영 입트임</b> 기록이 한 문서에 모여 있어요.
              학생을 누르면 최근 20세션·한글 도장 <b>N/140</b>·<b>Pre→Mid4→Mid8→Post12</b> 상세가 열립니다.
              <span className="font-semibold text-slate-500"> 읽기 전용 · ₩0 · [새로고침] 을 누를 때만 조회합니다.</span>
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 lg:flex-row lg:items-center">
          <select
            aria-label="정렬"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            data-testid="uh-sort"
            className="h-10 w-full shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 lg:w-56"
          >
            {SORT_DEFS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="학생 이름·이메일 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-testid="uh-search"
              placeholder="이름 · 이메일 · 키 검색"
              className="h-10 rounded-xl pl-9 text-sm"
            />
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={load}
              disabled={state.loading}
              className="h-10 flex-1 rounded-xl border-slate-200 font-bold lg:flex-none"
              data-testid="uh-refresh"
            >
              <RefreshCw className={`mr-1.5 h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />
              새로고침
            </Button>
            <Button
              type="button"
              onClick={handleCsv}
              disabled={state.loading || rows.length === 0}
              className="h-10 flex-1 rounded-xl bg-emerald-600 font-bold hover:bg-emerald-700 lg:flex-none"
              data-testid="uh-csv"
            >
              <Download className="mr-1.5 h-4 w-4" />
              엑셀 CSV 저장
            </Button>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="필터">
          {FILTER_DEFS.map((f) => (
            <button
              key={f.id}
              type="button"
              data-testid={`uh-filter-${f.id}`}
              aria-pressed={filter === f.id ? "true" : "false"}
              onClick={() => setFilter(f.id)}
              className={cls(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-bold transition",
                filter === f.id ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              {f.label}
              <span className="tabular-nums opacity-70">{filterCounts[f.id] ?? 0}</span>
            </button>
          ))}
        </div>

        {/* 🚦 신호등 필터 — 한 번에 도움이 필요한 학생만 골라 보기 */}
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="신호등 필터" data-testid="uh-traffic-pills">
          {TRAFFIC_DEFS.map((d) => (
            <button
              key={d.id}
              type="button"
              data-testid={`uh-traffic-${d.id}`}
              aria-pressed={traffic === d.id ? "true" : "false"}
              onClick={() => setTraffic(d.id)}
              className={cls(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-extrabold transition",
                traffic === d.id
                  ? d.id === "green"
                    ? "border-emerald-600 bg-emerald-600 text-white"
                    : d.id === "yellow"
                      ? "border-amber-500 bg-amber-500 text-white"
                      : d.id === "red"
                        ? "border-rose-600 bg-rose-600 text-white"
                        : "border-slate-700 bg-slate-700 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              )}
            >
              <span aria-hidden="true">{d.emoji}</span>
              {d.label}
              <span className="tabular-nums opacity-70">{trafficCounts[d.id] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500" data-testid="uh-summary">
          <span>표시 <b className="text-slate-700">{visible.length}명</b> / 전체 <b className="text-slate-700">{rows.length}명</b></span>
          <span>·</span>
          <span>student_history <b className="text-slate-700">{meta.historyRawCount ?? 0}건</b> (테스트 키 {(meta.testKeyCount ?? 0)}건 제외)</span>
          <span>·</span>
          <span>접수판 <b className="text-slate-700">{meta.applicationCount ?? 0}건</b></span>
          <span>·</span>
          <span>경고 기록 {meta.penaltiesReadable ? <b className="text-slate-700">{meta.penaltyEvents ?? 0}건</b> : "불러오지 못해 생략"}</span>
          {state.data && state.data.fetchedAt ? <span>· 마지막 불러오기 {formatKstDateTime(new Date(state.data.fetchedAt).toISOString())}</span> : null}
        </div>
      </div>

      {/* 요약 카드 5칸 */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" data-testid="uh-kpis">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.id} data-testid={`uh-kpi-${k.id}`} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3">
              <div className="flex items-center gap-2">
                <span className={cls("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", k.tone)}>
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate text-[11px] font-bold text-slate-500">{k.label}</span>
              </div>
              <div className="mt-1.5 text-xl font-extrabold tabular-nums text-slate-800">{k.value}</div>
              <div className="mt-0.5 truncate text-[11px] font-semibold text-slate-400">{k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* 앱별 합계 한 줄 */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] font-bold text-slate-500" data-testid="uh-app-totals">
        <span className="text-slate-600">앱별 판수</span>
        {[
          ["malmun", "💬 말문클릭"],
          ["malmun3d", "🧊 말문 3D"],
          ["battlelingo", "⚔️ 배틀링고"],
          ["readclick", "📖 읽기클릭"],
          ["drive_tikitaka", "🎙️ 한영 입트임"],
        ].map(([id, label]) => (
          <span key={id} className="tabular-nums">{label} <b className="text-slate-800">{cohort.appTotals[id] || 0}</b></span>
        ))}
        {cohort.appTotals.other > 0 ? <span className="tabular-nums">기타(영고 등) <b className="text-slate-800">{cohort.appTotals.other}</b></span> : null}
      </div>

      {/* 📈 반 전체 성장 궤적 + 🎯 5가지 핵심 실력 활동 분포 (인라인 SVG · ₩0) */}
      <div className="grid gap-3 lg:grid-cols-2" data-testid="uh-analytics-charts">
        <CohortTrajectoryChart rows={rows} />
        <SkillActivityBars rows={rows} />
      </div>

      {/* ⭐ 60분 수업 후기 · 🎬 게임 영상 숙제 링크 피드 */}
      <Class60ReviewFeed reviews={state.data && Array.isArray(state.data.sessionReviews) ? state.data.sessionReviews : []} nowMs={nowMs} unavailable={!!state.data && state.data.sessionReviews === null} />

      {state.error ? (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800" data-testid="uh-error">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>통합 이력을 일부만 불러왔거나 실패했어요 ({state.error}). 잠시 뒤 [새로고침]을 눌러 주세요.</span>
        </div>
      ) : null}

      {state.loading && !state.data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500">
          전체 학생 통합 이력을 불러오는 중…
        </div>
      ) : null}

      {!state.loading && !state.error && rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-semibold leading-relaxed text-slate-500" data-testid="uh-empty">
          아직 student_history 기록이 없어요.
          <br />
          학생이 5대 앱 중 하나에서 게임을 한 판 끝내면 여기에 자동으로 나타나요.
        </div>
      ) : null}

      {rows.length > 0 && visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-semibold text-slate-500">
          조건에 맞는 학생이 없어요. 필터·검색어를 바꿔 보세요.
        </div>
      ) : null}

      {visible.length > 0 ? (
        <>
          <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1.05fr)_minmax(0,1.6fr)_minmax(0,1.2fr)] lg:gap-2 lg:px-3.5 lg:text-[11px] lg:font-bold lg:text-slate-400">
            <span>학생 · 반 · 연구동의</span>
            <span>학습량</span>
            <span>5대 앱 · 한글 도장</span>
            <span>Pre → Mid4 → Mid8 → Post12 · 향상</span>
          </div>
          <div className="space-y-2" data-testid="uh-list">
            {visible.map((row) => (
              <StudentRow
                key={row.key}
                row={row}
                expanded={openKey === row.key}
                onToggle={() => setOpenKey((prev) => (prev === row.key ? "" : row.key))}
              />
            ))}
          </div>
        </>
      ) : null}

      {/* 📋 학생 상세 Drawer (모바일 바텀시트 · 데스크톱 오른쪽 시트) */}
      {openRow ? (
        <div
          data-testid="uh-detail-overlay"
          className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/50 sm:items-stretch sm:justify-end"
          onClick={() => setOpenKey("")}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${openRow.name} 상세`}
            data-testid="uh-detail-modal"
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:h-full sm:max-h-none sm:w-[min(680px,94vw)] sm:rounded-none sm:rounded-l-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold text-slate-800">{openRow.name}</p>
                <p className="truncate text-[11px] text-slate-500">{openRow.email || openRow.key}</p>
              </div>
              <button
                type="button"
                data-testid="uh-detail-close"
                onClick={() => setOpenKey("")}
                className="min-h-[38px] shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
              >
                ✕ 닫기
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <StudentDetail row={openRow} />
            </div>
          </div>
        </div>
      ) : null}

      {csvSavedAt ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-700" data-testid="uh-csv-done">
          📥 엑셀 CSV 저장 완료 — 현재 필터 결과 {visible.length}명 · UTF-8 BOM 포함 (엑셀 한글 깨짐 방지)
        </div>
      ) : null}

      <p className="px-1 text-[11px] font-semibold leading-relaxed text-slate-400" data-testid="uh-footnote">
        · 말문 3D(말문 월드)는 말문클릭과 같은 앱 코드(site=&quot;malmun&quot;)로 기록되어 게임 이름(링고 매치·워드 레인)으로 구분합니다(연구 엔진과 같은 기준).
        · 영고 등 5대 앱 밖 기록은 &apos;기타&apos;로 셉니다. · 테스트 키(c_lingolive·c_qa 등)는 제외하고 건수만 표시합니다.
        · 읽기 전용 · 새로고침 시에만 조회(무료 Firestore).
      </p>
    </div>
  );
}
