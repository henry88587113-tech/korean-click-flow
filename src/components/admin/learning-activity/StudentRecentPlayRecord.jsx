import React, { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Inbox } from "lucide-react";
import {
  formatDurationShort,
  sessionDateKey,
  getTodayKey,
  shiftDaysKey,
  DEFAULT_TIMEZONE,
} from "@/lib/learningActivityStats";
import {
  getGameTypeLabel,
  getDifficultyLabel,
  getSessionModeLabel,
  formatDateTime,
  formatNumberWithCommas,
  normalizeGameType,
  GAME_OVERVIEW_LABELS,
} from "@/lib/learningStatsUtils";
import { normalizeGameScore } from "@/lib/gameRulesConfig";

const PERIOD_OPTIONS = [
  { value: "all", label: "전체" },
  { value: 7, label: "최근 7일" },
  { value: 30, label: "최근 30일" },
];

const DIFFICULTY_OPTIONS = [
  { value: "all", label: "전체 난이도" },
  { value: "beginner", label: "초급" },
  { value: "intermediate", label: "중급" },
  { value: "advanced", label: "고급" },
  { value: "intermediate_advanced", label: "중·고급" },
  { value: "mixed", label: "혼합" },
];

const SELECT_CLASS =
  "h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none";

const COMPLETION_LABELS = {
  completed: "완료",
  quit: "중단",
  timeout: "시간초과",
  error: "오류",
};

const COMPLETION_STYLE = {
  completed: "bg-emerald-50 text-emerald-700",
  quit: "bg-slate-100 text-slate-500",
  timeout: "bg-amber-50 text-amber-700",
  error: "bg-red-50 text-red-600",
};

function scoreOf(s) {
  if (s.session_mode === "relay") {
    return `${formatNumberWithCommas(Number(s.total_raw_score) || 0)} / ${formatNumberWithCommas(Number(s.total_max_score) || 0)}`;
  }
  return `${formatNumberWithCommas(normalizeGameScore(s.ranking_points, s.scoring_version, s.total_questions))}`;
}

/**
 * 관리자 학생 상세 다이얼로그의 "최근 게임 플레이 기록" 섹션.
 * userSessions는 상위에서 이미 dedupe + completed 필터된 LearningSession.
 * period(전체/7일/30일, 기본 30일) · 게임 · 난이도 클라이언트 필터 + 클릭 시 세션 상세 펼침.
 * 신규 조회 없이 전달받은 sessions만 사용. 문제별 답안은 기존 LearningHistorySection 오답보기 flow에서 처리.
 */
export default function StudentRecentPlayRecord({ sessions }) {
  const [filters, setFilters] = useState({ period: 30, game: "all", difficulty: "all" });
  const [expandedId, setExpandedId] = useState(null);

  const gameOptions = useMemo(() => {
    const set = new Set();
    for (const s of sessions || []) {
      if (Array.isArray(s.game_types)) {
        for (const g of s.game_types) {
          const n = normalizeGameType(g);
          if (n) set.add(n);
        }
      }
    }
    return [...set].map((g) => ({ value: g, label: GAME_OVERVIEW_LABELS[g] || g }));
  }, [sessions]);

  const filtered = useMemo(() => {
    let r = sessions || [];
    if (filters.period !== "all") {
      const tz = DEFAULT_TIMEZONE;
      const todayKey = getTodayKey(tz);
      const cutoff = shiftDaysKey(todayKey, -(Number(filters.period) - 1));
      r = r.filter((s) => {
        const k = sessionDateKey(s, tz);
        return !!k && k >= cutoff;
      });
    }
    if (filters.game !== "all") {
      const g = filters.game;
      r = r.filter((s) => Array.isArray(s.game_types) && s.game_types.some((x) => normalizeGameType(x) === g));
    }
    if (filters.difficulty !== "all") {
      r = r.filter((s) => s.difficulty === filters.difficulty);
    }
    return [...r].sort(
      (a, b) => new Date(b.ended_at || 0).getTime() - new Date(a.ended_at || 0).getTime()
    );
  }, [sessions, filters]);

  const update = (key) => (e) => {
    const v = e.target.value;
    const num = key === "period" && v !== "all" ? Number(v) : v;
    setFilters((f) => ({ ...f, [key]: num }));
    setExpandedId(null);
  };

  return (
    <section>
      <h3 className="text-sm font-bold text-slate-700">최근 게임 플레이 기록</h3>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <select value={String(filters.period)} onChange={update("period")} className={SELECT_CLASS} aria-label="기간">
          {PERIOD_OPTIONS.map((o) => (
            <option key={String(o.value)} value={String(o.value)}>{o.label}</option>
          ))}
        </select>
        <select value={filters.game} onChange={update("game")} className={SELECT_CLASS} aria-label="게임">
          <option value="all">전체 게임</option>
          {gameOptions.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <select value={filters.difficulty} onChange={update("difficulty")} className={SELECT_CLASS} aria-label="난이도">
          {DIFFICULTY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-4 flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50">
          <p className="flex items-center gap-1.5 text-xs text-slate-400">
            <Inbox className="h-4 w-4" /> 조건에 맞는 기록이 없습니다.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          {/* 데스크톱 표 */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[760px] text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-2 py-2 text-left font-medium">날짜/시간</th>
                  <th className="px-2 py-2 text-left font-medium">게임명</th>
                  <th className="px-2 py-2 text-left font-medium">난이도</th>
                  <th className="px-2 py-2 text-left font-medium">유형</th>
                  <th className="px-2 py-2 text-right font-medium">점수</th>
                  <th className="px-2 py-2 text-right font-medium">정답</th>
                  <th className="px-2 py-2 text-right font-medium">오답</th>
                  <th className="px-2 py-2 text-right font-medium">정확도</th>
                  <th className="px-2 py-2 text-right font-medium">학습시간</th>
                  <th className="px-2 py-2 text-center font-medium">상태</th>
                  <th className="px-2 py-2 text-center font-medium"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((s) => {
                  const open = expandedId === s.id;
                  const comp = COMPLETION_LABELS[s.completion_status] || s.completion_status || "—";
                  return (
                    <React.Fragment key={s.id}>
                      <tr
                        className="cursor-pointer hover:bg-blue-50/40"
                        onClick={() => setExpandedId(open ? null : s.id)}
                      >
                        <td className="px-2 py-2 whitespace-nowrap text-slate-600">{formatDateTime(s.ended_at)}</td>
                        <td className="px-2 py-2 font-medium text-slate-700">{getGameTypeLabel(s.game_types)}</td>
                        <td className="px-2 py-2 text-slate-600">{getDifficultyLabel(s.difficulty)}</td>
                        <td className="px-2 py-2 text-slate-600">{getSessionModeLabel(s.session_mode)}</td>
                        <td className="px-2 py-2 text-right text-slate-700">{scoreOf(s)}</td>
                        <td className="px-2 py-2 text-right text-slate-600">{s.correct_count ?? 0}</td>
                        <td className="px-2 py-2 text-right text-slate-600">{s.wrong_count ?? 0}</td>
                        <td className="px-2 py-2 text-right font-bold text-slate-700">{Math.round(s.accuracy_percent ?? 0)}%</td>
                        <td className="px-2 py-2 text-right text-slate-600">{formatDurationShort(s.active_duration_seconds)}</td>
                        <td className="px-2 py-2 text-center">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${COMPLETION_STYLE[s.completion_status] || "bg-slate-100 text-slate-500"}`}>{comp}</span>
                        </td>
                        <td className="px-2 py-2 text-center text-slate-400">
                          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </td>
                      </tr>
                      {open && (
                        <tr className="bg-slate-50">
                          <td colSpan={11} className="px-3 py-3">
                            <DetailGrid s={s} />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 모바일 카드 */}
          <div className="space-y-2 md:hidden">
            {filtered.map((s) => {
              const open = expandedId === s.id;
              const comp = COMPLETION_LABELS[s.completion_status] || s.completion_status || "—";
              return (
                <div key={s.id} className="rounded-xl border border-slate-100 bg-white p-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : s.id)}
                    className="flex w-full items-center justify-between gap-2 text-left"
                  >
                    <span className="text-sm font-medium text-slate-700">{getGameTypeLabel(s.game_types)}</span>
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${COMPLETION_STYLE[s.completion_status] || "bg-slate-100 text-slate-500"}`}>{comp}</span>
                  </button>
                  <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(s.ended_at)}</p>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-600">
                    <span>난이도: {getDifficultyLabel(s.difficulty)}</span>
                    <span>유형: {getSessionModeLabel(s.session_mode)}</span>
                    <span>정확도: {Math.round(s.accuracy_percent ?? 0)}%</span>
                    <span>정답: {s.correct_count ?? 0}</span>
                    <span>오답: {s.wrong_count ?? 0}</span>
                    <span>시간: {formatDurationShort(s.active_duration_seconds)}</span>
                  </div>
                  {open && (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <DetailGrid s={s} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function DetailGrid({ s }) {
  const rows = [
    { label: "게임", value: getGameTypeLabel(s.game_types) },
    { label: "난이도", value: getDifficultyLabel(s.difficulty) },
    { label: "플레이 유형", value: getSessionModeLabel(s.session_mode) },
    { label: "플레이 날짜", value: formatDateTime(s.ended_at) },
    { label: "시작 시각", value: formatDateTime(s.started_at) },
    { label: "점수", value: scoreOf(s) },
    { label: "정답 수", value: `${s.correct_count ?? 0}개` },
    { label: "오답 수", value: `${s.wrong_count ?? 0}개` },
    { label: "총 문제 수", value: `${s.total_questions ?? 0}개` },
    { label: "정확도", value: `${Math.round(s.accuracy_percent ?? 0)}%` },
    { label: "학습시간", value: formatDurationShort(s.active_duration_seconds) },
    { label: "완료 상태", value: COMPLETION_LABELS[s.completion_status] || s.completion_status || "—" },
  ];
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col">
          <dt className="text-[11px] font-medium text-slate-400">{r.label}</dt>
          <dd className="break-words text-slate-700">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}