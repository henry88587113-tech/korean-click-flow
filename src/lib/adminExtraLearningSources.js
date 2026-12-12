/**
 * 관리자 통합 학습 분석용 추가 소스(일반교재 읽기 + 시험·레벨테스트) 파생 유틸.
 *
 * 원칙:
 * - 읽기 전용 순수 함수. 원본 엔티티/저장 로직은 변경하지 않는다.
 * - 기존 게임(LearningSession)·듣기(ListenRepeatLearningSession) 지표 정의는 건드리지 않고,
 *   교재·시험은 항상 별도 항목(source)으로만 집계한다.
 * - 점수 합산 금지: 시험 점수는 게임 정확도/점수와 절대 합치지 않는다(별도 평균만 제공).
 * - 학습 인정 시각: 시험은 제출시각(submitted_at) → 응시시작시각(started_at)만 사용한다.
 *   관리자 채점·수정 시각(graded_at, updated_date)은 학생의 새로운 학습으로 보지 않는다.
 * - 교재 학습시간은 기존 관리자 교재 통계와 동일하게 active_seconds 합계를 쓴다.
 */
import { toDateKey, getValidTimezone } from "@/lib/achievementStats";

export const SOURCE_TEXTBOOK = "textbook";
export const SOURCE_EXAM = "exam";

export const EXTRA_SOURCE_LABELS = {
  [SOURCE_TEXTBOOK]: "일반교재 읽기",
  [SOURCE_EXAM]: "시험·레벨테스트",
};

/** 시험 기록 중 학습 활동으로 인정하는 응시 상태(중단·테스트 응시 제외). */
const COUNTED_EXAM_STATUS = new Set(["in_progress", "submitted", "graded"]);

/** 교재 세션의 마지막 활동 시각(종료 → 하트비트 → 시작 순). */
export function textbookActivityAt(session) {
  if (!session) return "";
  return (
    session.ended_at ||
    session.last_heartbeat_at ||
    session.started_at ||
    session.created_date ||
    ""
  );
}

/** 교재 학습시간(초) — 기존 관리자 교재 통계(total_active_seconds)와 동일 기준. */
export function textbookSecondsOf(session) {
  const v = Number(session?.active_seconds);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

export function isCountedTextbookSession(session) {
  if (!session?.id) return false;
  if (!session.owner_user_id) return false;
  return textbookSecondsOf(session) > 0;
}

/** 시험 응시 시각 — 관리자 채점·수정 시각은 사용하지 않는다. */
export function examActivityAt(attempt) {
  if (!attempt) return "";
  return attempt.submitted_at || attempt.started_at || "";
}

export function isCountedExamAttempt(attempt) {
  if (!attempt?.id) return false;
  if (attempt.is_test_attempt === true) return false;
  if (!COUNTED_EXAM_STATUS.has(attempt.status)) return false;
  if (!attempt.owner_user_id) return false;
  return !!examActivityAt(attempt);
}

/** 채점 완료(또는 제출)된 응시의 점수(0~100). 점수 합산에는 쓰지 않고 평균에만 사용. */
export function examScoreOf(attempt) {
  if (!attempt) return null;
  if (attempt.status !== "graded" && attempt.status !== "submitted") return null;
  const max = Number(attempt.max_score);
  if (Number.isFinite(max) && max <= 0) return null;
  const score = Number(attempt.score_percent);
  return Number.isFinite(score) ? score : null;
}

/** 교재 세션 → 분석용 행. */
export function toTextbookActivityRow(session, timezone) {
  if (!isCountedTextbookSession(session)) return null;
  const at = textbookActivityAt(session);
  if (!at) return null;
  return {
    key: `${SOURCE_TEXTBOOK}:${session.id}`,
    id: session.id,
    source: SOURCE_TEXTBOOK,
    ownerUserId: session.owner_user_id || "",
    dateKey: toDateKey(at, getValidTimezone(timezone)),
    atIso: at,
    seconds: textbookSecondsOf(session),
    title: session.textbook_slug || "",
  };
}

/** 시험 응시 → 분석용 행. */
export function toExamActivityRow(attempt, timezone) {
  if (!isCountedExamAttempt(attempt)) return null;
  const at = examActivityAt(attempt);
  if (!at) return null;
  return {
    key: `${SOURCE_EXAM}:${attempt.id}`,
    id: attempt.id,
    source: SOURCE_EXAM,
    ownerUserId: attempt.owner_user_id || "",
    dateKey: toDateKey(at, getValidTimezone(timezone)),
    atIso: at,
    seconds: 0,
    score: examScoreOf(attempt),
    title: attempt.exam_title || "",
    isLevelTest: attempt.is_level_test === true,
    status: attempt.status || "",
  };
}

/** 교재·시험 세션 배열 → 파생 행 목록(중복 키 제거). 기존 지표는 변경하지 않는다. */
export function buildExtraLearningRows({
  textbookSessions = [],
  examAttempts = [],
  timezone,
} = {}) {
  const textbookRows = [];
  const examRows = [];
  const seen = new Set();
  for (const s of textbookSessions || []) {
    const row = toTextbookActivityRow(s, timezone);
    if (!row || seen.has(row.key)) continue;
    seen.add(row.key);
    textbookRows.push(row);
  }
  for (const a of examAttempts || []) {
    const row = toExamActivityRow(a, timezone);
    if (!row || seen.has(row.key)) continue;
    seen.add(row.key);
    examRows.push(row);
  }
  return { textbookRows, examRows, rows: [...textbookRows, ...examRows] };
}

/** 기간(currentStart~currentEnd) 내 행만 남긴다(dateKey 기준, KST). */
export function extraRowsInPeriod(rows, period) {
  if (!period) return rows || [];
  return (rows || []).filter(
    (r) => r?.dateKey && r.dateKey >= period.currentStart && r.dateKey <= period.currentEnd
  );
}

/** 추가 소스 단독 요약(교재 시간/세션, 시험 건수/평균). 점수는 합산하지 않는다. */
export function summarizeExtraLearning(rows) {
  const textbookMembers = new Set();
  const examMembers = new Set();
  let textbookSeconds = 0;
  let textbookSessions = 0;
  let examSessions = 0;
  let examLevelTestCount = 0;
  let scoreSum = 0;
  let scoreCount = 0;

  for (const r of rows || []) {
    if (!r?.ownerUserId) continue;
    if (r.source === SOURCE_TEXTBOOK) {
      textbookSeconds += r.seconds || 0;
      textbookSessions += 1;
      textbookMembers.add(r.ownerUserId);
    } else if (r.source === SOURCE_EXAM) {
      examSessions += 1;
      if (r.isLevelTest) examLevelTestCount += 1;
      examMembers.add(r.ownerUserId);
      if (r.score != null) {
        scoreSum += r.score;
        scoreCount += 1;
      }
    }
  }

  return {
    textbookMembers: textbookMembers.size,
    examMembers: examMembers.size,
    textbookSeconds,
    textbookSessions,
    examSessions,
    examLevelTestCount,
    examAvgScore: scoreCount ? Math.round((scoreSum / scoreCount) * 10) / 10 : null,
  };
}

/** 사용자별 마지막 학습 시각(ms) — 전달한 행들 중 최댓값. */
export function buildLastActivityMap(rows) {
  const map = {};
  for (const r of rows || []) {
    const uid = r?.ownerUserId;
    if (!uid) continue;
    const ms = r.atIso ? Date.parse(r.atIso) : NaN;
    if (!Number.isFinite(ms)) continue;
    if (!map[uid] || ms > map[uid]) map[uid] = ms;
  }
  return map;
}

/**
 * 게임 전체 누적 맵(allTimeGameMap)에 교재·듣기·시험의 마지막 활동 시각을 합쳐
 * "최근 학습일" 계산용 맵을 만든다. 누적 시간/세션 수는 기존 게임 값 그대로 둔다.
 */
export function mergeLastActivityIntoAllTime(allTimeMap, rows) {
  const base = { ...(allTimeMap || {}) };
  const lastMap = buildLastActivityMap(rows);
  for (const [uid, ms] of Object.entries(lastMap)) {
    const iso = new Date(ms).toISOString();
    const prev = base[uid];
    if (!prev) {
      base[uid] = { seconds: 0, sessions: 0, lastAt: iso, lastSource: "" };
      continue;
    }
    if (!prev.lastAt || ms > Date.parse(prev.lastAt)) {
      base[uid] = { ...prev, lastAt: iso };
    }
  }
  return base;
}