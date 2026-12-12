/**
 * 한국어 게임 랭킹 계산용 순수 함수 모듈 (shared 단일 원본)
 *
 * 클라이언트와 Backend Function이 동일한 랭킹 계산을 사용합니다.
 * React, DOM, Base44 Entity, SDK에 의존하지 않습니다.
 *
 * 랭킹 정책 (MALMOONCLICK CUMULATIVE SCORE & RANKING V1):
 * - 종합 랭킹 점수 = 모든 정상 완료 세션의 실제 획득 점수 합(누적)
 * - 정답 1개 = +10점, 오답 0점, 감점 없음, 반복 플레이도 매번 누적
 * - 단판: normalizeGameScore(0~100), 릴레이: 원본 ranking_points(0~게임수×100) 그대로 합산
 * - 랭킹 대상: completion_status=completed + 중복 client_learning_session_id 제거
 *   (ranking_eligible 불필요 → 릴레이도 포함)
 * - 게임·난이도별 개인 최고 기록은 통계용으로 별도 유지(computePersonalBestRecords)
 */

import { normalizeGameScore } from "./scoringConfig.ts";
import { effectiveOwnerId } from "./ownerId.ts";

function clampNonNegative(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

function clampPercent(value: number): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

interface LearningSessionLike {
  game_types?: string[];
  difficulty?: string;
  ranking_points?: number;
  accuracy_percent?: number;
  correct_count?: number;
  total_questions?: number;
  active_duration_seconds?: number;
  elapsed_duration_seconds?: number;
  ended_at?: string;
  created_date?: string;
  completion_status?: string;
  ranking_eligible?: boolean;
  created_by_id?: string;
  session_mode?: string;
  client_learning_session_id?: string;
  raw_score?: number;
  scoring_version?: number;
  total_questions?: number;
}

export function getRankingKey(session: LearningSessionLike): string | null {
  if (!session) return null;
  const gameTypes = session.game_types;
  const gameType = Array.isArray(gameTypes) && gameTypes.length > 0 ? gameTypes[0] : null;
  const difficulty = session.difficulty;
  if (!gameType || !difficulty) return null;
  return `${gameType}|${difficulty}`;
}

export function filterRankingEligibleSessions(records: LearningSessionLike[]): LearningSessionLike[] {
  if (!Array.isArray(records)) return [];
  return records.filter(
    (r) => r && r.completion_status === "completed" && r.ranking_eligible === true
  );
}

/**
 * 두 랭킹 기록 비교 (상위 기록 판단)
 * 반환: 음수면 a가 상위, 양수면 b가 상위
 *
 * 순서:
 * 1. ranking_points 높을수록 상위
 * 2. accuracy_percent 높을수록 상위
 * 3. active_duration_seconds 짧을수록 상위 (실제 응답시간 합계, 피드백 대기 제외)
 * 4. ended_at 빠를수록 상위 (먼저 달성한 기록)
 */
export function compareRankingRecords(a: LearningSessionLike, b: LearningSessionLike): number {
  const scoreA = normalizeGameScore(a.ranking_points ?? 0, a.scoring_version, a.total_questions);
  const scoreB = normalizeGameScore(b.ranking_points ?? 0, b.scoring_version, b.total_questions);
  if (scoreA !== scoreB) return scoreB - scoreA;

  const accA = clampPercent(a.accuracy_percent ?? 0);
  const accB = clampPercent(b.accuracy_percent ?? 0);
  if (accA !== accB) return accB - accA;

  const timeA = clampNonNegative(a.active_duration_seconds ?? 0);
  const timeB = clampNonNegative(b.active_duration_seconds ?? 0);
  if (timeA !== timeB) return timeA - timeB;

  const dateA = new Date(a.ended_at || a.created_date || 0).getTime();
  const dateB = new Date(b.ended_at || b.created_date || 0).getTime();
  return dateA - dateB;
}

/**
 * 개인의 게임·난이도별 최고 기록 계산
 *
 * 입력: 한 사용자의 랭킹 대상 LearningSession 목록
 * 출력: Map<rankingKey, bestSession>
 */
export function computePersonalBestRecords(
  sessions: LearningSessionLike[]
): Map<string, LearningSessionLike> {
  const eligible = filterRankingEligibleSessions(sessions);
  const bestByKey = new Map<string, LearningSessionLike>();

  for (const session of eligible) {
    const key = getRankingKey(session);
    if (!key) continue;
    const current = bestByKey.get(key);
    if (!current || compareRankingRecords(session, current) < 0) {
      bestByKey.set(key, session);
    }
  }

  return bestByKey;
}

/**
 * 종합 랭킹 점수 = 각 게임·난이도별 개인 최고점 합계
 */
export function computeComprehensiveScore(
  bestRecordsMap: Map<string, LearningSessionLike>
): number {
  if (!bestRecordsMap) return 0;
  let total = 0;
  for (const session of bestRecordsMap.values()) {
    total += normalizeGameScore(session.ranking_points ?? 0, session.scoring_version, session.total_questions);
  }
  return Math.round(total);
}

/**
 * 종합 랭킹 통계 (게임·난이도별 개인 최고 기록 기준)
 *
 * - comprehensiveScore: 각 최고 기록의 ranking_points 합계
 * - comprehensiveAccuracy: 총 정답 수 ÷ 총 완료 문제 수 × 100 (가중 평균)
 * - comprehensiveActiveDurationSeconds: 각 최고 기록의 active_duration_seconds 합계
 * - comprehensiveAchievedAt: 포함된 최고 기록들의 ended_at 중 가장 늦은 시간
 */
export interface ComprehensiveStats {
  comprehensiveScore: number;
  comprehensiveAccuracy: number;
  comprehensiveActiveDurationSeconds: number;
  comprehensiveAchievedAt: string | null;
}

export function computeComprehensiveStats(
  bestRecordsMap: Map<string, LearningSessionLike>
): ComprehensiveStats {
  if (!bestRecordsMap || bestRecordsMap.size === 0) {
    return {
      comprehensiveScore: 0,
      comprehensiveAccuracy: 0,
      comprehensiveActiveDurationSeconds: 0,
      comprehensiveAchievedAt: null,
    };
  }
  let totalScore = 0;
  let totalCorrect = 0;
  let totalQuestions = 0;
  let totalActive = 0;
  let latestAchievedAt: string | null = null;
  let latestAchievedMs = 0;
  for (const session of bestRecordsMap.values()) {
    totalScore += normalizeGameScore(session.ranking_points ?? 0, session.scoring_version, session.total_questions);
    totalCorrect += clampNonNegative(session.correct_count ?? 0);
    totalQuestions += clampNonNegative(session.total_questions ?? 0);
    totalActive += clampNonNegative(session.active_duration_seconds ?? 0);
    const endedAt = session.ended_at || null;
    if (endedAt) {
      const ms = new Date(endedAt).getTime();
      if (!Number.isNaN(ms) && ms > latestAchievedMs) {
        latestAchievedMs = ms;
        latestAchievedAt = endedAt;
      }
    }
  }
  const comprehensiveAccuracy = totalQuestions > 0 ? (totalCorrect / totalQuestions) * 100 : 0;
  return {
    comprehensiveScore: Math.round(totalScore),
    comprehensiveAccuracy,
    comprehensiveActiveDurationSeconds: Math.round(totalActive),
    comprehensiveAchievedAt: latestAchievedAt,
  };
}

export interface RankingEntry {
  userId: string;
  bestRecords: Map<string, LearningSessionLike>;
  comprehensiveScore: number;
  comprehensiveAccuracy: number;
  comprehensiveActiveDurationSeconds: number;
  comprehensiveAchievedAt: string | null;
  gameCount: number;
  rank: number;
}

function achievedAtMs(entry: RankingEntry): number {
  return entry.comprehensiveAchievedAt ? new Date(entry.comprehensiveAchievedAt).getTime() : 0;
}

/**
 * 종합 랭킹 엔트리 정렬 비교
 * 순서: 점수↑ → 정확도↑ → 실제 풀이시간(짧을수록) ↑ → 달성일(빠를수록) ↑
 * 시간은 점수에 가감하지 않고 동점 비교 기준으로만 사용합니다.
 */
function compareRankingEntries(a: RankingEntry, b: RankingEntry): number {
  if (a.comprehensiveScore !== b.comprehensiveScore) return b.comprehensiveScore - a.comprehensiveScore;
  if (a.comprehensiveAccuracy !== b.comprehensiveAccuracy) return b.comprehensiveAccuracy - a.comprehensiveAccuracy;
  if (a.comprehensiveActiveDurationSeconds !== b.comprehensiveActiveDurationSeconds) {
    return a.comprehensiveActiveDurationSeconds - b.comprehensiveActiveDurationSeconds;
  }
  return achievedAtMs(a) - achievedAtMs(b);
}

/**
 * 모든 종합 비교값이 같으면 공동 순위 부여
 */
function sameComprehensiveRank(a: RankingEntry, b: RankingEntry): boolean {
  return (
    a.comprehensiveScore === b.comprehensiveScore &&
    a.comprehensiveAccuracy === b.comprehensiveAccuracy &&
    a.comprehensiveActiveDurationSeconds === b.comprehensiveActiveDurationSeconds &&
    achievedAtMs(a) === achievedAtMs(b)
  );
}

/**
 * 세션 1개의 실제 획득 점수(누적 랭킹 점수 계산용).
 * - 단판: normalizeGameScore(0~100). 과거 v1 1000점 체계는 /10 변환.
 * - 릴레이: 원본 ranking_points 그대로(0~게임수×100). 단판 100점 정규화를 릴레이 합계에
 *   적용하면 /10 또는 100 상한으로 실제 학습 점수가 과소 평가된다.
 */
export function getSessionEarnedPoints(session: LearningSessionLike): number {
  if (!session) return 0;
  const isRelay =
    session.session_mode === "relay" ||
    (Array.isArray(session.game_types) && session.game_types.length > 1);
  const rp = Number(session.ranking_points);
  if (!Number.isFinite(rp) || rp < 0) return 0;
  if (isRelay) return rp;
  return normalizeGameScore(rp, session.scoring_version, session.total_questions);
}

/**
 * 중복 client_learning_session_id 제거(누적 중복 누적 방지).
 * 같은 client_learning_session_id 중 completed 상태 가장 빠른 created_date 1개 사용.
 * client_learning_session_id가 없으면 개별 세션으로 취급.
 */
export function dedupeRankingSessions(records: LearningSessionLike[]): LearningSessionLike[] {
  if (!Array.isArray(records)) return [];
  const byClientId = new Map<string, LearningSessionLike[]>();
  const noClientId: LearningSessionLike[] = [];
  for (const r of records) {
    if (!r) continue;
    const cid = r.client_learning_session_id;
    if (cid) {
      if (!byClientId.has(cid)) byClientId.set(cid, []);
      byClientId.get(cid)!.push(r);
    } else {
      noClientId.push(r);
    }
  }
  const result: LearningSessionLike[] = [];
  for (const [, group] of byClientId) {
    const completed = group.filter((r) => r.completion_status === "completed");
    const pool = completed.length > 0 ? completed : group;
    pool.sort(
      (a, b) =>
        new Date(a.created_date || 0).getTime() - new Date(b.created_date || 0).getTime()
    );
    result.push(pool[0]);
  }
  return [...result, ...noClientId];
}

/**
 * 누적 랭킹 통계(모든 완료 세션 기준).
 * - comprehensiveScore: 모든 세션의 실제 획득 점수 합(누적)
 * - comprehensiveAccuracy: 총 정답 수 ÷ 총 문제 수 × 100
 * - comprehensiveActiveDurationSeconds: 모든 세션 활동 시간 합
 * - comprehensiveAchievedAt: 포함된 세션 중 가장 늦은 ended_at
 */
export function computeCumulativeStats(sessions: LearningSessionLike[]): ComprehensiveStats {
  if (!Array.isArray(sessions) || sessions.length === 0) {
    return {
      comprehensiveScore: 0,
      comprehensiveAccuracy: 0,
      comprehensiveActiveDurationSeconds: 0,
      comprehensiveAchievedAt: null,
    };
  }
  let totalScore = 0;
  let totalCorrect = 0;
  let totalQuestions = 0;
  let totalActive = 0;
  let latestAchievedAt: string | null = null;
  let latestAchievedMs = 0;
  for (const s of sessions) {
    totalScore += getSessionEarnedPoints(s);
    totalCorrect += clampNonNegative(s.correct_count ?? 0);
    totalQuestions += clampNonNegative(s.total_questions ?? 0);
    totalActive += clampNonNegative(s.active_duration_seconds ?? 0);
    const endedAt = s.ended_at || null;
    if (endedAt) {
      const ms = new Date(endedAt).getTime();
      if (!Number.isNaN(ms) && ms > latestAchievedMs) {
        latestAchievedMs = ms;
        latestAchievedAt = endedAt;
      }
    }
  }
  const comprehensiveAccuracy = totalQuestions > 0 ? (totalCorrect / totalQuestions) * 100 : 0;
  return {
    comprehensiveScore: Math.round(totalScore),
    comprehensiveAccuracy,
    comprehensiveActiveDurationSeconds: Math.round(totalActive),
    comprehensiveAchievedAt: latestAchievedAt,
  };
}

/**
 * 전체 사용자 랭킹 계산 (누적 점수 기준)
 *
 * 입력: 모든 사용자의 LearningSession(completed) 목록
 * 출력: 누적 획득 점수 내림차순 정렬된 랭킹 배열
 */
export function computeGlobalRanking(allSessions: LearningSessionLike[]): RankingEntry[] {
  const completed = (Array.isArray(allSessions) ? allSessions : []).filter(
    (r) => r && r.completion_status === "completed"
  );
  const deduped = dedupeRankingSessions(completed);

  const byUser = new Map<string, LearningSessionLike[]>();
  for (const session of deduped) {
    const userId = effectiveOwnerId(session);
    if (!userId) continue;
    if (!byUser.has(userId)) byUser.set(userId, []);
    byUser.get(userId)!.push(session);
  }

  const rankingEntries: RankingEntry[] = [];
  for (const [userId, userSessions] of byUser) {
    const stats = computeCumulativeStats(userSessions);
    const bestRecords = computePersonalBestRecords(userSessions);
    rankingEntries.push({
      userId,
      bestRecords,
      comprehensiveScore: stats.comprehensiveScore,
      comprehensiveAccuracy: stats.comprehensiveAccuracy,
      comprehensiveActiveDurationSeconds: stats.comprehensiveActiveDurationSeconds,
      comprehensiveAchievedAt: stats.comprehensiveAchievedAt,
      gameCount: userSessions.length,
      rank: 0,
    });
  }

  rankingEntries.sort(compareRankingEntries);

  let currentRank = 0;
  let sameRankCount = 0;
  let prevEntry: RankingEntry | null = null;
  for (let i = 0; i < rankingEntries.length; i++) {
    const entry = rankingEntries[i];
    if (prevEntry !== null && sameComprehensiveRank(prevEntry, entry)) {
      sameRankCount++;
    } else {
      currentRank = currentRank + sameRankCount + 1;
      sameRankCount = 0;
      prevEntry = entry;
    }
    entry.rank = currentRank;
  }

  return rankingEntries;
}

/**
 * 게임·난이도별 랭킹 계산 (각 게임+난이도마다 별도 랭킹)
 *
 * 반환: Map<rankingKey, RankingEntry[]>
 */
export function computePerGameRankings(
  allSessions: LearningSessionLike[]
): Map<string, RankingEntry[]> {
  const eligible = filterRankingEligibleSessions(allSessions);
  const byGameKey = new Map<string, LearningSessionLike[]>();

  for (const session of eligible) {
    const key = getRankingKey(session);
    if (!key) continue;
    if (!byGameKey.has(key)) byGameKey.set(key, []);
    byGameKey.get(key)!.push(session);
  }

  const result = new Map<string, RankingEntry[]>();

  for (const [key, sessions] of byGameKey) {
    const byUser = new Map<string, LearningSessionLike[]>();
    for (const s of sessions) {
      const uid = effectiveOwnerId(s);
      if (!uid) continue;
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid)!.push(s);
    }

    const entries: RankingEntry[] = [];
    for (const [userId, userSessions] of byUser) {
      const sorted = [...userSessions].sort(compareRankingRecords);
      const best = sorted[0];
      const stats = computeComprehensiveStats(new Map([[key, best]]));
      entries.push({
        userId,
        bestRecords: new Map([[key, best]]),
        comprehensiveScore: stats.comprehensiveScore,
        comprehensiveAccuracy: stats.comprehensiveAccuracy,
        comprehensiveActiveDurationSeconds: stats.comprehensiveActiveDurationSeconds,
        comprehensiveAchievedAt: stats.comprehensiveAchievedAt,
        gameCount: 1,
        rank: 0,
      });
    }

    entries.sort((a, b) => b.comprehensiveScore - a.comprehensiveScore);

    let currentRank = 0;
    let prevScore: number | null = null;
    let sameRankCount = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (prevScore !== null && entry.comprehensiveScore === prevScore) {
        sameRankCount++;
      } else {
        currentRank = currentRank + sameRankCount + 1;
        sameRankCount = 0;
        prevScore = entry.comprehensiveScore;
      }
      entry.rank = currentRank;
    }

    result.set(key, entries);
  }

  return result;
}

/**
 * 특정 사용자의 랭킹 엔트리 찾기
 */
export function findUserRank(
  rankingEntries: RankingEntry[],
  userId: string
): RankingEntry | null {
  if (!Array.isArray(rankingEntries) || !userId) return null;
  const entry = rankingEntries.find((e) => e.userId === userId);
  return entry || null;
}