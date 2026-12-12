import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Inbox,
  Loader2,
  AlertCircle,
  FileSearch,
  RotateCcw,
  ChevronDown,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import {
  getGameTypeLabel,
  getDifficultyLabel,
  getSessionModeLabel,
  formatNumberWithCommas,
  formatDuration,
  formatDateTime,
  normalizeGameType,
  GAME_OVERVIEW_LABELS,
} from "@/lib/learningStatsUtils";
import { normalizeGameScore } from "@/lib/gameRulesConfig";
import { HISTORY_SOURCE } from "@/lib/learningHistorySources";
import useMyLearningHistory from "@/hooks/useMyLearningHistory";
import HistoryFilters from "@/components/student/learning-history/HistoryFilters";
import ListenSessionCard from "@/components/student/learning-history/ListenSessionCard";
import TextbookSessionCard from "@/components/student/learning-history/TextbookSessionCard";
import ExamSessionCard from "@/components/student/learning-history/ExamSessionCard";
import { useI18n } from "@/i18n/I18nContext";

/**
 * 학습 이력 섹션.
 * - variant="recent"(오버뷰용): 최근 recentLimit건만 표시, 필터 없음.
 * - variant="full"(이력 탭용): 필터 + pageSize 건 단위 더 보기.
 *
 * 데이터 조회 방식 두 가지:
 * - 기본(props sessions/listenSessions): 관리자 회원 열람 등 상위에서 이미 조회한 목록을 그대로 사용.
 * - usePagedHistory=true(학생 본인): 게임/교재/듣기/시험 4종을 서버 페이지네이션으로 직접 조회해
 *   날짜 내림차순으로 병합한다. 50건 상한 없이 과거 기록까지 열람할 수 있다.
 */
export default function LearningHistorySection({
  sessions,
  listenSessions = [],
  loading,
  error,
  onRetry,
  variant = "full",
  recentLimit = 5,
  pageSize = 10,
  onViewRelayAnswers,
  onViewAnswers,
  usePagedHistory = false,
  history = null,
  hideFilters = false,
  hidePracticeCta = false,
  showActiveDuration = false,
  detailedListenSource = false,
}) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const isFull = variant === "full";
  const isPaged = Boolean(usePagedHistory) || Boolean(history);

  const handleViewAnswers = async (session, setBusy) => {
    // 릴레이: 중간 GameSession/GameAnswer을 저장하지 않으므로 LearningSession.result_summary 기반 오답보기로 직행.
    // 관리자 컨텍스트(onViewRelayAnswers)에서는 다이얼로그로, 학생 컨텍스트에서는 /my-learning 서브 라우트로 이동.
    // 관리자 상세 등 외부 컨텍스트: 화면 이동 없이 상위에서 다이얼로그로 처리한다.
    if (typeof onViewAnswers === "function") {
      onViewAnswers(session);
      return;
    }
    if (session.session_mode === "relay") {
      if (typeof onViewRelayAnswers === "function") {
        onViewRelayAnswers(session);
        return;
      }
      if (!session.id) return;
      navigate(`/my-learning?view=relay-answers&learning_session_id=${encodeURIComponent(session.id)}`);
      return;
    }
    // 단판: 기존 GameSession → GameAnswer 경로 유지
    const clientLearningSessionId = session.client_learning_session_id;
    if (!clientLearningSessionId) return;
    setBusy(true);
    try {
      const gameSessions = await base44.entities.GameSession.filter(
        { client_learning_session_id: clientLearningSessionId },
        "-created_date",
        5
      );
      if (gameSessions && gameSessions.length > 0 && gameSessions[0].client_session_id) {
        const sid = gameSessions[0].client_session_id;
        navigate(`/my-learning?view=answers&client_session_id=${encodeURIComponent(sid)}`);
      }
    } catch {
      // 조회 실패 시 조용히 무시
    } finally {
      setBusy(false);
    }
  };

  const [filters, setFilters] = useState({
    source: "all",
    mode: "all",
    gameType: "all",
    difficulty: "all",
    sort: "latest",
  });
  const [visibleCount, setVisibleCount] = useState(pageSize);

  // 필터 변경 시 페이징 초기화
  useEffect(() => {
    setVisibleCount(pageSize);
  }, [filters, pageSize]);

  // 관리자 상세(history prop)에서는 상위에서 조회한 결과를 그대로 사용하고,
  // 본인 조회에서는 기존 학생 전용 훅을 그대로 사용한다.
  const internalHistory = useMyLearningHistory({
    enabled: Boolean(usePagedHistory) && !history,
    filter: filters.source,
    initialCount: isFull ? pageSize : recentLimit,
    pageSize,
  });
  const paged = history || internalHistory;

  const gameTypeOptions = useMemo(() => {
    const set = new Set();
    for (const s of sessions || []) {
      if (Array.isArray(s.game_types)) {
        for (const g of s.game_types) {
          const norm = normalizeGameType(g);
          if (norm) set.add(norm);
        }
      }
    }
    return [...set].map((g) => ({ value: g, label: GAME_OVERVIEW_LABELS[g] || g }));
  }, [sessions]);

  // 게임 이력 + 듣고 따라 말하기 이력을 하나의 시간순 목록으로 합친다(구분 표시는 카드에서).
  // 통합(paged) 모드에서는 훅이 이미 4종을 날짜순으로 병합해 준다.
  const items = useMemo(() => {
    if (isPaged) {
      return paged.rows.map((row) => ({ kind: row.kind, session: row.data, row }));
    }
    const out = [];
    if (filters.source !== HISTORY_SOURCE.listen) {
      for (const s of sessions || []) {
        out.push({
          kind: "game",
          session: s,
          at: new Date(s.ended_at || s.started_at || s.created_date || 0).getTime() || 0,
        });
      }
    }
    if (filters.source !== HISTORY_SOURCE.game) {
      for (const s of listenSessions || []) {
        out.push({
          kind: "listen",
          session: s,
          at: new Date(s.ended_at || s.started_at || s.created_date || 0).getTime() || 0,
        });
      }
    }
    return out.sort((a, b) => b.at - a.at);
  }, [isPaged, paged.rows, sessions, listenSessions, filters.source]);

  const filteredItems = useMemo(() => {
    if (isPaged) return items;
    if (!isFull) return items;
    let rows = items;
    // 게임 전용 필터가 걸리면 듣기 기록은 제외한다(듣기에는 해당 필드가 없음).
    const gameFilterActive =
      filters.mode !== "all" || filters.gameType !== "all" || filters.difficulty !== "all";
    if (gameFilterActive) {
      rows = rows.filter((it) => {
        if (it.kind !== "game") return false;
        const s = it.session;
        if (filters.mode !== "all" && s.session_mode !== filters.mode) return false;
        if (
          filters.gameType !== "all" &&
          !(Array.isArray(s.game_types) &&
            s.game_types.some((g) => normalizeGameType(g) === filters.gameType))
        )
          return false;
        if (filters.difficulty !== "all" && s.difficulty !== filters.difficulty) return false;
        return true;
      });
    }
    if (filters.sort === "score") {
      const game = rows
        .filter((it) => it.kind === "game")
        .sort(
          (a, b) =>
            normalizeGameScore(
              b.session.ranking_points,
              b.session.scoring_version,
              b.session.total_questions
            ) -
            normalizeGameScore(
              a.session.ranking_points,
              a.session.scoring_version,
              a.session.total_questions
            )
        );
      const listen = rows.filter((it) => it.kind === "listen");
      rows = [...game, ...listen];
    }
    return rows;
  }, [items, filters, isFull, isPaged]);

  const title = isFull ? t("p4.history.titleFull") : t("p4.history.titleRecent");
  const isLoading = isPaged ? paged.loading : loading;
  const isError = isPaged ? paged.error : error;
  const isEmpty = isPaged
    ? items.length === 0
    : !sessions || (sessions.length === 0 && (!listenSessions || listenSessions.length === 0));
  const handleRetry = isPaged ? paged.retry : onRetry;

  const baseList = isPaged
    ? items
    : isFull
      ? filteredItems
      : items.slice(0, recentLimit);
  const visible = isPaged ? items : isFull ? baseList.slice(0, visibleCount) : baseList;
  const hasMore = isPaged ? paged.hasMore : isFull && visibleCount < filteredItems.length;

  const resetFilters = () =>
    setFilters({ source: "all", mode: "all", gameType: "all", difficulty: "all", sort: "latest" });

  if (isLoading && visible.length === 0) {
    return (
      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle className="text-slate-800">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-500">
              {t("p4.history.loading")}
            </p>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isError && visible.length === 0) {
    return (
      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle className="text-slate-800">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-red-200 bg-red-50 px-6 py-12 text-center">
            <AlertCircle className="h-8 w-8 text-red-400" />
            <p className="mt-3 text-sm font-medium text-red-600">
              {t("p4.history.error")}
            </p>
            {handleRetry && (
              <Button
                onClick={handleRetry}
                variant="outline"
                className="mt-4 h-11 rounded-xl px-5"
              >
                <RotateCcw className="mr-2 h-4 w-4" />
                {t("p4.history.retry")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isEmpty && !isLoading && !isError) {
    return (
      <Card className="border-blue-100">
        <CardHeader>
          <CardTitle className="text-slate-800">{title}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-12 text-center">
            <Inbox className="h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-500">
              {t("p4.history.empty")}
            </p>
            {!hidePracticeCta && (
              <Link to="/practice">
                <Button className="mt-4 h-11 rounded-xl bg-blue-600 px-6 text-white hover:bg-blue-700">
                  {t("p4.mypage.startPractice")}
                </Button>
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-blue-100">
      <CardHeader>
        <CardTitle className="text-slate-800">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isFull && !hideFilters && (
          <HistoryFilters
            filters={filters}
            onChange={setFilters}
            gameTypeOptions={gameTypeOptions}
            compact={isPaged}
          />
        )}

        {isPaged && paged.partialError && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
            <span>일부 학습 기록을 불러오지 못했습니다. 표시된 기록은 정상입니다.</span>
            <button
              type="button"
              onClick={paged.retry}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-700 hover:bg-amber-100"
            >
              다시 시도
            </button>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-500">
              {t("p4.history.noMatch")}
            </p>
            <Button
              onClick={resetFilters}
              variant="outline"
              className="mt-3 h-10 rounded-xl px-4 text-sm"
            >
              {t("p4.history.resetFilter")}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((item) => {
              const key = item.row?.key || `${item.kind}-${item.session.id}`;
              if (item.kind === HISTORY_SOURCE.listen) {
                return (
                  <ListenSessionCard
                    key={key}
                    session={item.session}
                    detailedSource={detailedListenSource}
                  />
                );
              }
              if (item.kind === HISTORY_SOURCE.textbook) {
                return <TextbookSessionCard key={key} row={item.row} />;
              }
              if (item.kind === HISTORY_SOURCE.exam) {
                return <ExamSessionCard key={key} row={item.row} />;
              }
              return (
                <SessionCard
                  key={key}
                  session={item.session}
                  onViewAnswers={handleViewAnswers}
                  showActiveDuration={showActiveDuration}
                />
              );
            })}
          </div>
        )}

        {hasMore && (
          <div className="flex justify-center pt-1">
            <Button
              onClick={() => (isPaged ? paged.loadMore() : setVisibleCount((c) => c + pageSize))}
              disabled={isPaged && paged.loadingMore}
              variant="outline"
              className="h-11 rounded-xl px-6"
            >
              {isPaged && paged.loadingMore ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <ChevronDown className="mr-2 h-4 w-4" />
              )}
              {t("p4.mypage.viewMore")}
              {isPaged ? ` (${visible.length})` : ` (${visible.length}/${filteredItems.length})`}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SessionCard({ session, onViewAnswers, showActiveDuration = false }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const isCompleted = session.completion_status === "completed";
  const gameLabel = getGameTypeLabel(session.game_types);
  const modeLabel = getSessionModeLabel(session.session_mode);
  const difficultyLabel = getDifficultyLabel(session.difficulty);

  return (
    <div
      className={`rounded-xl border-2 p-4 ${
        isCompleted ? "border-slate-100 bg-white" : "border-slate-100 bg-slate-50"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
          {gameLabel}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {modeLabel}
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {difficultyLabel}
        </span>
        {!isCompleted && (
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-700">
            {t("p4.history.incomplete")}
          </span>
        )}
      </div>

      <p className="mt-3 text-xs text-slate-500">
        {formatDateTime(session.ended_at)} {t("p4.history.completedAt")}
      </p>

      <div
        className={`mt-3 grid grid-cols-2 gap-3 ${showActiveDuration ? "sm:grid-cols-6" : "sm:grid-cols-5"}`}
      >
        <StatItem
          label={t("p4.history.score")}
          value={
            session.session_mode === "relay"
              ? `${formatNumberWithCommas(Number(session.total_raw_score) || Number(session.ranking_points) || 0)} / ${formatNumberWithCommas(Number(session.total_max_score) || 0)}${t("p4.summary.points")}`
              : `${formatNumberWithCommas(normalizeGameScore(session.ranking_points, session.scoring_version, session.total_questions))}${t("p4.summary.points")}`
          }
        />
        <StatItem label={t("p4.history.correct")} value={`${session.correct_count ?? 0}${t("p4.summary.count")}`} />
        <StatItem label={t("p4.history.wrong")} value={`${session.wrong_count ?? 0}${t("p4.summary.count")}`} />
        <StatItem label={t("p4.history.accuracy")} value={`${Math.round(session.accuracy_percent ?? 0)}%`} />
        <StatItem label={t("p4.history.duration")} value={formatDuration(session.elapsed_duration_seconds ?? 0)} />
        {showActiveDuration && (
          <StatItem label="실제 학습시간" value={formatDuration(session.active_duration_seconds ?? 0)} />
        )}
      </div>
      <p className="mt-2 text-xs text-slate-400">
        {session.session_mode === "relay" && Array.isArray(session.game_types)
          ? `${t("p4.history.selectedGames")} ${session.game_types.length}${t("p4.summary.count")} · `
          : ""}
        {t("p4.history.questionCount")} {session.total_questions ?? 0}{t("p4.summary.count")}
      </p>

      <div className="mt-3 flex justify-end">
        <Button
          onClick={() => onViewAnswers(session, setBusy)}
          disabled={busy || (session.session_mode === "relay" ? !session.id : !session.client_learning_session_id)}
          variant="outline"
          className="h-11 rounded-xl px-5 text-sm"
        >
          {busy ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              {t("p4.history.loadingShort")}
            </>
          ) : (
            <>
              <FileSearch className="mr-2 h-4 w-4" />
              {t("p4.history.viewAnswers")}
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

function StatItem({ label, value }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-slate-700">{value}</p>
    </div>
  );
}