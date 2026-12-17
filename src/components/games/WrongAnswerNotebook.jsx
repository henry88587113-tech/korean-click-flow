import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookMarked, Check, CalendarClock, RotateCcw, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import WrongAnswerPractice from "@/components/games/WrongAnswerPractice";
import {
  buildOneLineExplanation,
  clearWrongNotebook,
  gameLabelFor,
  listWrongRecords,
  loadWrongNotebook,
  normalizeText,
  recordWrongAnswersOnce,
  removeWrongNotebookItem,
  toPracticeRecords,
} from "@/lib/wrongAnswerNotebook";
import { formatNextDue, getReviewCard, listDueItems, syncReviewCards } from "@/lib/fsrsReview";

/**
 * WrongAnswerNotebook — 모든 학습게임 공통 오답노트 화면.
 *
 *  - 결과 화면: <WrongAnswerNotebook records={answerRecords} /> 로 요약 패널 +
 *    [틀린 문제만 다시 풀기] 버튼.
 *  - 메뉴(#/wrong-notebook): <WrongNotebookPanel /> 로 누적 오답 모아 보기/재도전.
 *
 * 저장·계산 규칙은 src/lib/wrongAnswerNotebook.js 한 곳에 있다.
 */

/**
 * 결과 화면에 한 번 끼워 넣으면 틀린 문항이 기기 오답노트에 쌓인다(비회원 포함).
 * 화면에는 아무것도 그리지 않는다.
 */
export function WrongNotebookRecorder({ records = [], gameType = "", marker = "" }) {
  useEffect(() => {
    if (!Array.isArray(records) || records.length === 0) return;
    recordWrongAnswersOnce(records, gameType, marker);
  }, [records, gameType, marker]);
  return null;
}

function AccuracyBadge({ accuracy }) {
  const tone = accuracy >= 80 ? "ok" : accuracy >= 50 ? "mid" : "bad";
  return (
    <div className={`wan-score wan-score--${tone}`}>
      <span className="wan-score__num">{accuracy}</span>
      <span className="wan-score__unit">%</span>
    </div>
  );
}

function AnswerRow({ label, value, tone }) {
  return (
    <div className={`wan-answer wan-answer--${tone}`}>
      <span className="wan-answer__label">{label}</span>
      <span className="wan-answer__mark" aria-hidden="true">
        {tone === "wrong" ? <X className="h-3 w-3" /> : <Check className="h-3 w-3" />}
      </span>
      <span className={`wan-answer__value ${tone === "wrong" ? "wan-answer__value--strike" : ""}`}>
        {value || "—"}
      </span>
    </div>
  );
}

export default function WrongAnswerNotebook({
  records = [],
  gameName = "",
  totalQuestions = null,
  correctCount = null,
  score = null,
  averageResponseSeconds = null,
  reviewQuestions = {},
  className = "",
  showPracticeButton = true,
  compact = false,
}) {
  const wrongRecords = useMemo(() => listWrongRecords(records), [records]);
  const total = Number(totalQuestions) || (Array.isArray(records) ? records.length : 0);
  const correct =
    correctCount != null && Number.isFinite(Number(correctCount))
      ? Number(correctCount)
      : Array.isArray(records)
        ? records.filter((r) => r?.isCorrect).length
        : 0;
  const accuracy = total > 0 ? Math.round((correct / total) * 100) : 0;
  const wrongCount = wrongRecords.length;
  const shown = compact ? 3 : 5;
  // 결과 화면이 평균 시간을 넘기지 않을 때(오답 복습 패널 등)는 푼 기록에서 직접 계산한다.
  //  (뮤즈 검수 FAIL: 오답 복습의 '평균 풀이'가 늘 '—'로 비어 있었음)
  const derivedAverage = useMemo(() => {
    const times = (Array.isArray(records) ? records : [])
      .map((r) => Number(r?.responseTimeSeconds) || Number(r?.timeSpentSeconds) || 0)
      .filter((n) => n > 0);
    if (!times.length) return 0;
    return Math.round((times.reduce((a, b) => a + b, 0) / times.length) * 10) / 10;
  }, [records]);
  const avgSeconds =
    Number.isFinite(Number(averageResponseSeconds)) && Number(averageResponseSeconds) > 0
      ? Number(averageResponseSeconds)
      : derivedAverage;

  const reviewTitles = useMemo(() => {
    const seen = new Set();
    return wrongRecords
      .map((r) => String(r?.prompt || "").trim())
      .filter((prompt) => {
        const key = normalizeText(prompt);
        if (!prompt || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 4);
  }, [wrongRecords]);

  if (!wrongCount) {
    return (
      <section className={`wan wan--clean ${className}`} aria-label="오답노트">
        <div className="wan-head">
          <div className="wan-head__lead">
            <span className="wan-head__icon wan-head__icon--ok" aria-hidden="true">
              <Check className="h-4 w-4" />
            </span>
            <div className="wan-head__body">
              <p className="wan-head__title">오답노트</p>
              <p className="wan-head__sub">틀린 문제가 없어요. 이번 게임은 오답노트가 비어 있습니다.</p>
            </div>
          </div>
          <AccuracyBadge accuracy={accuracy} />
        </div>
      </section>
    );
  }

  return (
    <section className={`wan ${className}`} aria-label="오답노트">
      <div className="wan-head">
        <div className="wan-head__lead">
          <span className="wan-head__icon" aria-hidden="true">
            <BookMarked className="h-4 w-4" />
          </span>
          <div className="wan-head__body">
            <p className="wan-head__title">오답노트</p>
            <p className="wan-head__sub">
              {total > 0 ? `${total}문항 중 ${wrongCount}문항을 틀렸어요.` : `${wrongCount}문항을 틀렸어요.`} 다시 풀면
              점수가 올라가요.
            </p>
          </div>
        </div>
        <div className="wan-head__score">
          <AccuracyBadge accuracy={accuracy} />
          <p className="wan-head__score-cap">
            {correct} / {total || correct} 정답
          </p>
        </div>
      </div>

      <div className="wan-stats">
        <div className="wan-stat wan-stat--bad">
          <b>{wrongCount}문항</b>
          <span>틀린 문제</span>
        </div>
        <div className="wan-stat">
          <b>
            {avgSeconds > 0 ? `${avgSeconds}초` : "—"}
          </b>
          <span>평균 풀이</span>
        </div>
        <div className="wan-stat">
          <b>{score != null ? `${Number(score).toLocaleString()}점` : `${accuracy}%`}</b>
          <span>{score != null ? "획득 점수" : "정답률"}</span>
        </div>
      </div>

      <ul className="wan-list">
        {wrongRecords.slice(0, shown).map((record, index) => (
          <li className="wan-item" key={`${normalizeText(record.prompt)}-${index}`}>
            <div className="wan-item__top">
              <span className="wan-item__no">Q{(Number(record.questionIndex) || index) + 1}</span>
              {gameName || record.gameType ? (
                <span className="wan-item__tag">{gameLabelFor(gameName || record.gameType)}</span>
              ) : null}
            </div>
            <p className="wan-item__q">{record.prompt}</p>
            <div className="wan-item__answers">
              <AnswerRow label="내 답" value={record.userAnswer} tone="wrong" />
              <AnswerRow label="정답" value={record.correctAnswer} tone="right" />
            </div>
            <p className="wan-item__why">{buildOneLineExplanation(record)}</p>
          </li>
        ))}
      </ul>

      {wrongCount > shown && (
        <p className="wan-more">외 {wrongCount - shown}문항은 [틀린 문제만 다시 풀기]에서 모두 볼 수 있어요.</p>
      )}

      {reviewTitles.length > 0 && (
        <div className="wan-review">
          <p className="wan-review__title">이번 오답에서 다시 볼 문제</p>
          <div className="wan-review__chips">
            {reviewTitles.map((title) => (
              <span key={title}>{title.length > 18 ? `${title.slice(0, 18)}…` : title}</span>
            ))}
          </div>
        </div>
      )}

      {showPracticeButton && (
        <div className="wan-actions">
          <WrongAnswerPractice records={records} reviewQuestions={reviewQuestions} />
          <Link to="/wrong-notebook" className="wan-link">
            누적 오답노트 전체 보기 <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}
    </section>
  );
}

/** 누적 오답노트 모아 보기 — #/wrong-notebook */
export function WrongNotebookPanel({ className = "" }) {
  const [items, setItems] = useState([]);
  const [gameFilter, setGameFilter] = useState("all");
  const [retrying, setRetrying] = useState(false);
  const [dueReview, setDueReview] = useState(false);

  useEffect(() => {
    const rows = loadWrongNotebook();
    try {
      // 새 오답에 망각곡선 복습 카드를 붙이고, 지워진 문항의 카드는 정리한다.
      syncReviewCards(rows);
    } catch {
      /* 복습 카드를 못 만들어도 오답노트는 그대로 보여 준다 */
    }
    setItems(rows);
  }, []);

  const games = useMemo(() => {
    const map = new Map();
    items.forEach((row) => {
      const key = row.gameName || row.gameType || "게임";
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries());
  }, [items]);

  const filtered = useMemo(() => {
    if (gameFilter === "all") return items;
    return items.filter((row) => (row.gameName || row.gameType || "게임") === gameFilter);
  }, [items, gameFilter]);

  const practiceRecords = useMemo(() => toPracticeRecords(filtered), [filtered]);
  const dueItems = useMemo(() => listDueItems(filtered), [filtered]);
  const dueRecords = useMemo(() => toPracticeRecords(dueItems), [dueItems]);

  if (!items.length) {
    return (
      <section className={`wan wan--empty ${className}`}>
        <span className="wan-head__icon wan-head__icon--ok" aria-hidden="true">
          <Check className="h-4 w-4" />
        </span>
        <p className="wan-empty__title">아직 저장된 오답이 없어요</p>
        <p className="wan-empty__desc">게임에서 틀린 문제는 자동으로 이곳에 쌓입니다. 게임을 한 번 플레이해 보세요.</p>
        <Link to="/games" className="wan-btn wan-btn--primary">
          게임 하러 가기 <ArrowRight className="h-4 w-4" />
        </Link>
      </section>
    );
  }

  return (
    <section className={`wan wan--page ${className}`}>
      <div className="wan-head">
        <div className="wan-head__lead">
          <span className="wan-head__icon" aria-hidden="true">
            <BookMarked className="h-4 w-4" />
          </span>
          <div className="wan-head__body">
            <p className="wan-head__title">내 오답노트</p>
            <p className="wan-head__sub">
              지금까지 틀린 문제 {items.length}개를 모았어요. 이 기기에 저장되며, 다시 풀어 실력을 확인할 수 있어요.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="wan-btn wan-btn--ghost"
          onClick={() => {
            if (typeof window !== "undefined" && !window.confirm("오답노트를 모두 지울까요? 되돌릴 수 없습니다.")) return;
            setItems(clearWrongNotebook());
          }}
        >
          <Trash2 className="h-4 w-4" /> 모두 지우기
        </button>
      </div>

      <div className="wan-due" data-testid="fsrs-due-banner">
        <div className="wan-due__lead">
          <span className="wan-due__icon" aria-hidden="true">📅</span>
          <div>
            <p className="wan-due__title">
              오늘 복습할 문제 <b>{dueItems.length}</b>개
            </p>
            <p className="wan-due__sub">
              {dueItems.length > 0
                ? "틀린 문제를 잊어버릴 때가 됐어요. 지금 1~2분이면 떠올릴 수 있어요."
                : `지금은 복습할 문제가 없어요. 다음 복습은 ${formatNextDue(
                    filtered.map((row) => getReviewCard(row.id)?.due).filter(Boolean).sort((a, b) => a - b)[0],
                    new Date()
                  ) || "내일"}예요.`}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="wan-btn wan-btn--primary wan-due__btn"
          disabled={!dueItems.length}
          onClick={() => setDueReview(true)}
          data-testid="fsrs-start-review"
        >
          <CalendarClock className="h-4 w-4" /> {dueItems.length > 0 ? `지금 복습 시작 (${dueItems.length})` : "오늘은 다 됐어요"}
        </button>
      </div>

      {dueReview && (
        <WrongAnswerPractice
          records={dueRecords}
          title="오늘 복습할 문제"
          autoOpen
          hideTrigger
          showNotebook={false}
          onClose={() => {
            setDueReview(false);
            // 복습을 마치면 남은 문제 수·다음 복습 날짜를 다시 계산한다.
            setItems(loadWrongNotebook());
          }}
        />
      )}

      {games.length > 1 && (
        <div className="wan-filter" role="tablist" aria-label="게임별 오답">          <button
            type="button"
            role="tab"
            aria-selected={gameFilter === "all"}
            className={`wan-filter__chip ${gameFilter === "all" ? "is-active" : ""}`}
            onClick={() => setGameFilter("all")}
          >
            전체 {items.length}
          </button>
          {games.map(([name, count]) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={gameFilter === name}
              className={`wan-filter__chip ${gameFilter === name ? "is-active" : ""}`}
              onClick={() => setGameFilter(name)}
            >
              {name} {count}
            </button>
          ))}
        </div>
      )}

      <ul className="wan-list wan-list--page">
        {filtered.map((row) => (
          <li className="wan-item" key={row.id}>
            <div className="wan-item__top">
              <span className="wan-item__no">{gameLabelFor(row.gameName || row.gameType)}</span>
              <button
                type="button"
                className="wan-item__del"
                aria-label="이 문항 지우기"
                onClick={() => setItems(removeWrongNotebookItem(row.id))}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="wan-item__q">{row.prompt}</p>
            <div className="wan-item__answers">
              <AnswerRow label="내 답" value={row.userAnswer} tone="wrong" />
              <AnswerRow label="정답" value={row.correctAnswer} tone="right" />
            </div>
            <p className="wan-item__why">{row.explanation}</p>
            {(() => {
              const card = getReviewCard(row.id);
              const isDueNow = !card || card.due.getTime() <= Date.now();
              const label = isDueNow ? "오늘 복습" : formatNextDue(card.due, new Date());
              return (
                <p className={`wan-item__due ${isDueNow ? "wan-item__due--now" : ""}`}>
                  📅 다음 복습: <b>{label}</b>
                  {card && card.reps > 0 ? ` · ${card.reps}회 복습함` : ""}
                </p>
              );
            })()}
          </li>
        ))}
      </ul>

      <div className="wan-actions wan-actions--sticky">
        <button
          type="button"
          className="wan-btn wan-btn--primary"
          onClick={() => setRetrying(true)}
          disabled={!filtered.length}
        >
          <RotateCcw className="h-4 w-4" /> 틀린 문제만 다시 풀기 ({filtered.length})
        </button>
      </div>

      {retrying && (
        <WrongAnswerPractice
          records={practiceRecords}
          title={gameFilter === "all" ? "누적 오답 다시 풀기" : `${gameFilter} 오답 다시 풀기`}
          autoOpen
          hideTrigger
        />
      )}
    </section>
  );
}
