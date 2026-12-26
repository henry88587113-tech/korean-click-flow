import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Mic, RefreshCw, Search, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  filterKoenStudents,
  formatKoenDateTime,
  groupKoenStudents,
  koenLogDiffParts,
  koenModeLabel,
  koenOrgOptions,
  loadKoenSpeakAdminData,
} from "@/lib/koenSpeak";

/**
 * 🎙️ 한영 입트임 이력 (관리자 · #/admin?section=koen-speak)
 *
 * drive-tikitaka(한영 입트임 · KO·EN Speak)에서 구글 로그인 후 이름·소속을 넣고 말한 연습 기록을 본다.
 *   · 컬렉션: ko_en_speak_users / ko_en_speak_logs (korean-click-flow 프로젝트 · 텍스트만)
 *   · 읽기 전용 · 공개 읽기 규칙 · 새로고침 버튼을 누를 때만 2번 GET (실시간 구독 없음 → 무료 Spark 읽기 절약)
 *   · 학생별: 이름·소속·이메일·총 연습·최근 연습일·오답률 변화(이전 절반 vs 최근 절반) → 클릭하면 최근 교정 문장
 */

const COLLAPSED_LOGS = 20;

function trendStyle(dir) {
  if (dir === "better") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (dir === "worse") return "bg-rose-50 text-rose-700 border-rose-200";
  if (dir === "same") return "bg-slate-100 text-slate-600 border-slate-200";
  return "bg-slate-50 text-slate-500 border-slate-200";
}

function KoenLogCard({ log }) {
  const parts = koenLogDiffParts(log);
  const hasError = !!log.hasError;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-2.5" data-testid="koen-log-card">
      <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-slate-500">
        <span className="tabular-nums">{formatKoenDateTime(log.ts)}</span>
        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-600">{koenModeLabel(log.mode)}</span>
        {hasError ? (
          <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-rose-600">오답</span>
        ) : (
          <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-emerald-700">정확</span>
        )}
      </div>
      <div className="break-words text-[15px] font-bold leading-relaxed text-slate-800">
        {parts.map((p, idx) => (p.err ? (
          <span
            key={idx}
            className="rounded bg-rose-50 px-0.5 text-rose-600 underline decoration-rose-500 decoration-2 underline-offset-2"
          >
            {p.text}
          </span>
        ) : (
          <span key={idx}>{p.text}</span>
        )))}
      </div>
      {hasError ? (
        <div className="mt-0.5 break-words text-[15px] font-bold leading-relaxed text-emerald-600">
          → {log.corrected}
        </div>
      ) : null}
      {log.tip ? <div className="mt-1 text-xs font-medium leading-snug text-amber-700">💡 {log.tip}</div> : null}
    </div>
  );
}

function KoenStudentRow({ row, expanded, onToggle }) {
  const t = row.trend;
  const recentLogs = row.logs.slice(-COLLAPSED_LOGS).reverse();
  return (
    <div
      className={`overflow-hidden rounded-2xl border bg-white transition ${expanded ? "border-blue-300 shadow-sm" : "border-slate-200"}`}
      data-testid="koen-student-row"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded ? "true" : "false"}
        className="w-full px-3.5 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-[15px] font-extrabold text-slate-800">{row.name}</span>
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">
                {row.org}
              </span>
            </div>
            <div className="mt-0.5 truncate text-xs text-slate-500">{row.email || "이메일 없음"}</div>
          </div>
          <div className="shrink-0 text-right">
            <div className="text-sm font-extrabold text-slate-800">총 {row.total}회</div>
            <div className="text-[11px] font-medium text-slate-500">최근 {formatKoenDateTime(row.lastPracticeAt)}</div>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className={`rounded-full border px-2 py-0.5 text-xs font-extrabold ${trendStyle(t.dir)}`} data-testid="koen-trend-badge">
            {t.label}
          </span>
          {t.delta !== null ? (
            <span className="text-xs font-semibold text-slate-600">{t.detail}</span>
          ) : (
            <span className="text-xs text-slate-400">연습 4회부터 향상도 표시</span>
          )}
          <span className="ml-auto inline-flex items-center gap-0.5 text-xs font-bold text-blue-600">
            {expanded ? "접기" : "교정 문장 보기"}
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </span>
        </div>
      </button>
      {expanded ? (
        <div className="border-t border-slate-100 bg-slate-50 px-3 py-3">
          <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-slate-600">
            <span>총 연습 <b className="text-slate-800">{t.total}회</b></span>
            <span>오답 <b className="text-rose-600">{t.errors}개</b></span>
            <span>오답률 <b className="text-slate-800">{t.rate}%</b></span>
            {t.delta !== null ? <span>{t.detail}</span> : null}
          </div>
          {recentLogs.length ? (
            <div className="space-y-2">
              {recentLogs.map((log) => <KoenLogCard key={log._id || `${log.ts}-${log.lid}`} log={log} />)}
              {row.logs.length > recentLogs.length ? (
                <div className="pt-1 text-center text-xs text-slate-500">
                  최근 {recentLogs.length}건만 표시 (전체 {row.logs.length}건)
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-white p-4 text-center text-xs text-slate-500">
              아직 연습 기록이 없어요.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default function KoenSpeakSection() {
  const [state, setState] = useState({ loading: true, error: "", users: [], logs: [], loadedAt: 0 });
  const [org, setOrg] = useState("전체");
  const [query, setQuery] = useState("");
  const [expandedUid, setExpandedUid] = useState("");

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: "" }));
    try {
      const data = await loadKoenSpeakAdminData();
      setState({ loading: false, error: "", users: data.users, logs: data.logs, loadedAt: Date.now() });
    } catch (e) {
      setState((prev) => ({ ...prev, loading: false, error: String((e && e.message) || e || "load_failed") }));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await loadKoenSpeakAdminData();
        if (alive) setState({ loading: false, error: "", users: data.users, logs: data.logs, loadedAt: Date.now() });
      } catch (e) {
        if (alive) setState((prev) => ({ ...prev, loading: false, error: String((e && e.message) || e || "load_failed") }));
      }
    })();
    return () => { alive = false; };
  }, []);

  const rows = useMemo(() => groupKoenStudents(state.users, state.logs), [state.users, state.logs]);
  const orgs = useMemo(() => koenOrgOptions(rows), [rows]);
  const visible = useMemo(() => filterKoenStudents(rows, { org, q: query }), [rows, org, query]);
  const totalLogs = state.logs.length;

  return (
    <div className="space-y-4" data-testid="koen-speak-section">
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Mic className="h-5 w-5" />
          </span>
          <div className="min-w-0 text-sm leading-relaxed text-slate-600">
            <p className="font-bold text-slate-800">
              한영 입트임 · KO·EN Speak <span className="font-semibold text-slate-500">(drive-tikitaka)</span>
            </p>
            <p className="mt-0.5 text-[13px]">
              구글 로그인 후 <b>이름·소속</b>을 넣은 학생의 연습 기록(텍스트만)이 자동으로 모입니다.
              오답률이 <b className="text-emerald-600">내려가면 ↑ 향상</b>, <b className="text-rose-600">올라가면 ↓ 보완 필요</b>로 보여요.
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            aria-label="소속 필터"
            value={org}
            onChange={(e) => setOrg(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 sm:w-44"
          >
            {orgs.map((o) => <option key={o} value={o}>{o === "전체" ? "소속: 전체" : `소속: ${o}`}</option>)}
          </select>
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              aria-label="이름·이메일 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="이름 · 이메일 · 소속 검색"
              className="h-10 rounded-xl pl-9 text-sm"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={load}
            disabled={state.loading}
            className="h-10 shrink-0 rounded-xl border-slate-200 font-bold"
            data-testid="koen-refresh"
          >
            <RefreshCw className={`mr-1.5 h-4 w-4 ${state.loading ? "animate-spin" : ""}`} />
            새로고침
          </Button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500" data-testid="koen-summary">
          <span>학생 <b className="text-slate-700">{rows.length}명</b></span>
          <span>·</span>
          <span>기록 <b className="text-slate-700">{totalLogs}건</b></span>
          {state.loadedAt ? <span>· 마지막 불러오기 {formatKoenDateTime(state.loadedAt)} (무료 읽기 · 새로고침 시에만 조회)</span> : null}
        </div>
      </div>

      {state.loading && rows.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500">
          불러오는 중…
        </div>
      ) : null}

      {state.error ? (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>기록을 불러오지 못했어요 ({state.error}). 잠시 뒤 [새로고침]을 눌러 주세요.</span>
        </div>
      ) : null}

      {!state.loading && !state.error && rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-semibold leading-relaxed text-slate-500">
          아직 한영 입트임 기록이 없어요.
          <br />
          학생이 <b className="text-slate-700">한영 입트임</b>에서 <b className="text-slate-700">구글 로그인 → 이름·소속 저장</b> 후 말하면 여기에 자동으로 나타나요.
        </div>
      ) : null}

      {!state.loading && !state.error && rows.length > 0 && visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm font-semibold text-slate-500">
          조건에 맞는 학생이 없어요. 소속·검색어를 바꿔 보세요.
        </div>
      ) : null}

      <div className="space-y-2.5">
        {visible.map((row) => (
          <KoenStudentRow
            key={row.uid}
            row={row}
            expanded={expandedUid === row.uid}
            onToggle={() => setExpandedUid((prev) => (prev === row.uid ? "" : row.uid))}
          />
        ))}
      </div>
    </div>
  );
}
