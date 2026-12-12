/**
 * 관리자 랭킹 통계 유틸리티 (읽기 전용)
 *
 * 기존 shared/rankingUtils.ts의 순수 함수를 재사용하여
 * 관리자 화면용 다차원 랭킹을 계산한다.
 * 점수 계산·정규화 로직은 단일 원본(shared)을 변경하지 않는다.
 *
 * 공통 인정 조건:
 * - completion_status === "completed"
 * - ranking_eligible === true
 * - active_duration_seconds > 0
 * - active_duration_seconds <= 14400 (4시간)
 * - total_questions > 0
 * - correct_count + wrong_count === total_questions
 * - client_learning_session_id 중복 제거
 * - 관리자 계정 제외
 */

import {
  filterRankingEligibleSessions,
  getRankingKey,
  compareRankingRecords,
  computePersonalBestRecords,
  computeComprehensiveScore,
  computeComprehensiveStats,
} from "../../base44/shared/rankingUtils";
import { normalizeGameScore } from "../../base44/shared/scoringConfig";
import { dedupeLearningSessions } from "@/lib/learningStatsUtils";
import { GAME_TYPE_LABELS, DIFFICULTY_LABELS } from "@/lib/learningStatsUtils";
import { LEVEL_LABELS } from "@/lib/levelLabels";
import { effectiveOwnerId } from "@/lib/ownerId";

const MAX_DURATION = 14400; // 4시간

function clampNonNegative(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

/**
 * 관리자 랭킹용 정식 세션 필터
 * - ranking_eligible + completion_status + 시간/문제수 정합성
 */
export function filterAdminRankingSessions(sessions) {
  if (!Array.isArray(sessions)) return [];
  return dedupeLearningSessions(
    filterRankingEligibleSessions(sessions).filter((s) => {
      const dur = clampNonNegative(s.active_duration_seconds);
      const totalQ = clampNonNegative(s.total_questions);
      const correct = clampNonNegative(s.correct_count);
      const wrong = clampNonNegative(s.wrong_count);
      return dur > 0 && dur <= MAX_DURATION && totalQ > 0 && correct + wrong === totalQ;
    })
  );
}

/**
 * 랭킹 제외 사유별 통계
 */
export function computeExclusionReasons(allSessions) {
  if (!Array.isArray(allSessions)) return [];
  const reasons = {
    not_eligible: 0,
    duplicate: 0,
    incomplete: 0,
    abnormal_time: 0,
    question_mismatch: 0,
    admin_test: 0,
    zero_questions: 0,
  };

  const seenClientIds = new Set();
  for (const s of allSessions) {
    if (!s) continue;
    const cid = s.client_learning_session_id;
    if (cid && seenClientIds.has(cid)) {
      reasons.duplicate++;
      continue;
    }
    if (cid) seenClientIds.add(cid);

    if (s.completion_status !== "completed") {
      reasons.incomplete++;
      continue;
    }
    if (s.ranking_eligible !== true) {
      reasons.not_eligible++;
      continue;
    }
    const dur = clampNonNegative(s.active_duration_seconds);
    if (dur === 0 || dur > MAX_DURATION) {
      reasons.abnormal_time++;
      continue;
    }
    const totalQ = clampNonNegative(s.total_questions);
    if (totalQ === 0) {
      reasons.zero_questions++;
      continue;
    }
    const correct = clampNonNegative(s.correct_count);
    const wrong = clampNonNegative(s.wrong_count);
    if (correct + wrong !== totalQ) {
      reasons.question_mismatch++;
      continue;
    }
  }
  return [
    { reason: "not_eligible", label: "랭킹 비인정", count: reasons.not_eligible },
    { reason: "duplicate", label: "중복 세션", count: reasons.duplicate },
    { reason: "incomplete", label: "미완료", count: reasons.incomplete },
    { reason: "abnormal_time", label: "비정상 시간", count: reasons.abnormal_time },
    { reason: "question_mismatch", label: "문제 수 불일치", count: reasons.question_mismatch },
    { reason: "zero_questions", label: "문제 수 0", count: reasons.zero_questions },
  ].filter((r) => r.count > 0);
}

/**
 * 기간 필터 (Asia/Seoul 기준)
 */
export function filterByPeriod(sessions, periodKey, customStart = null, customEnd = null) {
  if (!periodKey || periodKey === "all") return sessions;
  const now = new Date();
  const seoulOffset = 9 * 60 * 60 * 1000;
  const seoulNow = new Date(now.getTime() + seoulOffset);
  let startMs;

  switch (periodKey) {
    case "today": {
      const d = new Date(seoulNow);
      d.setHours(0, 0, 0, 0);
      startMs = d.getTime() - seoulOffset;
      break;
    }
    case "7d":
      startMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
      break;
    case "30d":
      startMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
      break;
    case "90d":
      startMs = now.getTime() - 90 * 24 * 60 * 60 * 1000;
      break;
    case "this_month": {
      const d = new Date(seoulNow);
      d.setDate(1);
      d.setHours(0, 0, 0, 0);
      startMs = d.getTime() - seoulOffset;
      break;
    }
    case "custom":
      if (customStart) {
        startMs = new Date(customStart).getTime();
      } else {
        return sessions;
      }
      break;
    default:
      return sessions;
  }

  const endMs = customEnd ? new Date(customEnd).getTime() : now.getTime();

  return sessions.filter((s) => {
    const endedAt = s.ended_at || s.created_date;
    if (!endedAt) return false;
    const ms = new Date(endedAt).getTime();
    return ms >= startMs && ms <= endMs;
  });
}

/**
 * 전체 랭킹 — 개인별 공식 랭킹 점수 합계
 * 단판 점수와 릴레이 점수 분리 제공
 */
export function computeOverallRanking(sessions, adminIds = new Set()) {
  const eligible = filterAdminRankingSessions(sessions).filter(
    (s) => !adminIds.has(effectiveOwnerId(s))
  );

  const byUser = new Map();
  for (const s of eligible) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(s);
  }

  const entries = [];
  for (const [userId, userSessions] of byUser) {
    const singleSessions = userSessions.filter((s) => s.session_mode !== "relay");
    const relaySessions = userSessions.filter((s) => s.session_mode === "relay");

    const bestRecords = computePersonalBestRecords(userSessions);
    const overallScore = computeComprehensiveScore(bestRecords);
    const stats = computeComprehensiveStats(bestRecords);

    // 단판 점수
    const singleBest = computePersonalBestRecords(singleSessions);
    const singleScore = computeComprehensiveScore(singleBest);

    // 릴레이 점수 (누적)
    const relayScore = relaySessions.reduce(
      (sum, s) => sum + normalizeGameScore(s.ranking_points, s.scoring_version, s.total_questions),
      0
    );

    entries.push({
      userId,
      overallScore,
      singleScore,
      relayScore,
      sessionCount: userSessions.length,
      singleCount: singleSessions.length,
      relayCount: relaySessions.length,
      avgAccuracy: Math.round((stats.comprehensiveAccuracy || 0) * 10) / 10,
      totalActiveDuration: stats.comprehensiveActiveDurationSeconds,
      lastAchievedAt: stats.comprehensiveAchievedAt,
      gameCount: bestRecords.size,
    });
  }

  entries.sort((a, b) => {
    if (a.overallScore !== b.overallScore) return b.overallScore - a.overallScore;
    if (a.avgAccuracy !== b.avgAccuracy) return b.avgAccuracy - a.avgAccuracy;
    if (a.sessionCount !== b.sessionCount) return a.sessionCount - b.sessionCount;
    const aMs = a.lastAchievedAt ? new Date(a.lastAchievedAt).getTime() : 0;
    const bMs = b.lastAchievedAt ? new Date(b.lastAchievedAt).getTime() : 0;
    return aMs - bMs;
  });

  let rank = 0, sameCount = 0;
  for (let i = 0; i < entries.length; i++) {
    if (i > 0 && entries[i].overallScore === entries[i - 1].overallScore &&
        entries[i].avgAccuracy === entries[i - 1].avgAccuracy) {
      sameCount++;
    } else {
      rank = rank + sameCount + 1;
      sameCount = 0;
    }
    entries[i].rank = rank;
  }

  return entries;
}

/**
 * 단판 랭킹
 */
export function computeSingleRanking(sessions, adminIds = new Set()) {
  const eligible = filterAdminRankingSessions(sessions).filter(
    (s) => !adminIds.has(effectiveOwnerId(s)) && s.session_mode !== "relay"
  );

  const byUser = new Map();
  for (const s of eligible) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(s);
  }

  const entries = [];
  for (const [userId, userSessions] of byUser) {
    const bestRecords = computePersonalBestRecords(userSessions);
    const totalScore = computeComprehensiveScore(bestRecords);
    const stats = computeComprehensiveStats(bestRecords);

    const scores = [...bestRecords.values()].map((s) =>
      normalizeGameScore(s.ranking_points, s.scoring_version, s.total_questions)
    );
    const bestScore = scores.length > 0 ? Math.max(...scores) : 0;
    const avgScore = scores.length > 0
      ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
      : 0;

    // 가장 잘한 게임
    let bestGame = null;
    let bestGameScore = 0;
    for (const [key, s] of bestRecords) {
      const score = normalizeGameScore(s.ranking_points, s.scoring_version, s.total_questions);
      if (score > bestGameScore) {
        bestGameScore = score;
        bestGame = key;
      }
    }

    entries.push({
      userId,
      totalScore,
      bestScore,
      avgScore,
      avgAccuracy: Math.round((stats.comprehensiveAccuracy || 0) * 10) / 10,
      completionCount: userSessions.length,
      bestGame,
      lastAchievedAt: stats.comprehensiveAchievedAt,
      gameCount: bestRecords.size,
    });
  }

  entries.sort((a, b) => b.totalScore - a.totalScore);

  let rank = 0, sameCount = 0;
  for (let i = 0; i < entries.length; i++) {
    if (i > 0 && entries[i].totalScore === entries[i - 1].totalScore) {
      sameCount++;
    } else {
      rank = rank + sameCount + 1;
      sameCount = 0;
    }
    entries[i].rank = rank;
  }

  return entries;
}

/**
 * 릴레이 랭킹
 * - 누적 총점 랭킹과 최고 기록(score_percent) 랭킹 분리
 */
export function computeRelayRanking(sessions, adminIds = new Set()) {
  const eligible = filterAdminRankingSessions(sessions).filter(
    (s) => !adminIds.has(effectiveOwnerId(s)) && s.session_mode === "relay"
  );

  const byUser = new Map();
  for (const s of eligible) {
    const uid = effectiveOwnerId(s);
    if (!uid) continue;
    if (!byUser.has(uid)) byUser.set(uid, []);
    byUser.get(uid).push(s);
  }

  const entries = [];
  for (const [userId, userSessions] of byUser) {
    const totalScore = userSessions.reduce(
      (sum, s) => sum + normalizeGameScore(s.ranking_points, s.scoring_version, s.total_questions),
      0
    );
    const bestSession = userSessions.sort(compareRankingRecords)[0];
    const bestScore = normalizeGameScore(
      bestSession.ranking_points, bestSession.scoring_version, bestSession.total_questions
    );
    const avgAccuracy = userSessions.length > 0
      ? Math.round(
          (userSessions.reduce((sum, s) => sum + clampNonNegative(s.accuracy_percent), 0) /
            userSessions.length) * 10
        ) / 10
      : 0;
    const relayCount = userSessions.length;

    // 게임 수별 분류
    const byGameCount = { 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const s of userSessions) {
      const gtLen = Array.isArray(s.game_types) ? s.game_types.length : 1;
      if (byGameCount[gtLen] !== undefined) byGameCount[gtLen]++;
    }

    // 5게임 최고 점수
    const fiveGameSessions = userSessions.filter(
      (s) => Array.isArray(s.game_types) && s.game_types.length === 5
    );
    const bestFiveGameScore = fiveGameSessions.length > 0
      ? Math.max(...fiveGameSessions.map((s) =>
          normalizeGameScore(s.ranking_points, s.scoring_version, s.total_questions)
        ))
      : 0;

    entries.push({
      userId,
      totalScore,
      bestScore,
      bestPercentScore: bestSession.score_percent || 0,
      avgAccuracy,
      relayCount,
      byGameCount,
      bestFiveGameScore,
      lastAchievedAt: bestSession.ended_at || null,
    });
  }

  // 누적 총점순
  entries.sort((a, b) => {
    if (a.totalScore !== b.totalScore) return b.totalScore - a.totalScore;
    if (a.bestFiveGameScore !== b.bestFiveGameScore) return b.bestFiveGameScore - a.bestFiveGameScore;
    if (a.avgAccuracy !== b.avgAccuracy) return b.avgAccuracy - a.avgAccuracy;
    const aMs = a.lastAchievedAt ? new Date(a.lastAchievedAt).getTime() : 0;
    const bMs = b.lastAchievedAt ? new Date(b.lastAchievedAt).getTime() : 0;
    return aMs - bMs;
  });

  let rank = 0, sameCount = 0;
  for (let i = 0; i < entries.length; i++) {
    if (i > 0 && entries[i].totalScore === entries[i - 1].totalScore &&
        entries[i].bestFiveGameScore === entries[i - 1].bestFiveGameScore) {
      sameCount++;
    } else {
      rank = rank + sameCount + 1;
      sameCount = 0;
    }
    entries[i].rank = rank;
  }

  return entries;
}

/**
 * 국가별 랭킹
 */
export function computeCountryRanking(entries, profileMap, opts = {}) {
  const excludeUnset = opts.excludeUnset || false;
  const minStudents = opts.minStudents || 3;

  const byCountry = new Map();
  for (const e of entries) {
    const profile = profileMap.get(e.userId);
    const country = profile?.country_code || "";
    if (!country) {
      if (!excludeUnset) {
        if (!byCountry.has("__unset__")) byCountry.set("__unset__", []);
        byCountry.get("__unset__").push(e);
      }
      continue;
    }
    if (!byCountry.has(country)) byCountry.set(country, []);
    byCountry.get(country).push(e);
  }

  const countryEntries = [];
  for (const [country, userEntries] of byCountry) {
    const totalScore = userEntries.reduce((sum, e) => sum + e.overallScore, 0);
    const studentCount = userEntries.length;
    const avgScore = studentCount > 0 ? Math.round(totalScore / studentCount) : 0;
    const avgAccuracy = studentCount > 0
      ? Math.round(
          (userEntries.reduce((sum, e) => sum + e.avgAccuracy, 0) / studentCount) * 10
        ) / 10
      : 0;
    const totalSessions = userEntries.reduce((sum, e) => sum + e.sessionCount, 0);
    const singleScore = userEntries.reduce((sum, e) => sum + e.singleScore, 0);
    const relayScore = userEntries.reduce((sum, e) => sum + e.relayScore, 0);
    const bestStudent = userEntries.sort((a, b) => b.overallScore - a.overallScore)[0];

    countryEntries.push({
      country: country === "__unset__" ? "" : country,
      countryLabel: country === "__unset__" ? "국가 미설정" : country,
      studentCount,
      totalScore,
      avgScore,
      avgAccuracy,
      totalSessions,
      bestUserId: bestStudent?.userId || null,
      singleScore,
      relayScore,
    });
  }

  // 누적 랭킹
  const totalRanking = [...countryEntries].sort((a, b) => b.totalScore - a.totalScore);

  // 평균 랭킹 (최소 학생 수 충족 시)
  const avgRanking = countryEntries
    .filter((c) => c.studentCount >= minStudents)
    .sort((a, b) => b.avgScore - a.avgScore);

  return { totalRanking, avgRanking };
}

/**
 * 게임별 랭킹 (단판만)
 */
export function computeGameTypeRanking(sessions, adminIds = new Set()) {
  const eligible = filterAdminRankingSessions(sessions).filter(
    (s) => !adminIds.has(effectiveOwnerId(s)) && s.session_mode !== "relay"
  );

  const byGame = new Map();
  for (const s of eligible) {
    const gameTypes = Array.isArray(s.game_types) ? s.game_types : [];
    if (gameTypes.length !== 1) continue;
    const game = gameTypes[0];
    if (!byGame.has(game)) byGame.set(game, []);
    byGame.get(game).push(s);
  }

  const gameRankings = {};
  for (const [gameType, gameSessions] of byGame) {
    const byUser = new Map();
    for (const s of gameSessions) {
      const uid = effectiveOwnerId(s);
      if (!uid) continue;
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid).push(s);
    }

    const entries = [];
    for (const [userId, userSessions] of byUser) {
      const sorted = [...userSessions].sort(compareRankingRecords);
      const best = sorted[0];
      const bestScore = normalizeGameScore(
        best.ranking_points, best.scoring_version, best.total_questions
      );
      const avgScore = Math.round(
        sorted.reduce((sum, s) =>
          sum + normalizeGameScore(s.ranking_points, s.scoring_version, s.total_questions), 0
        ) / sorted.length
      );
      const avgAccuracy = Math.round(
        (sorted.reduce((sum, s) => sum + clampNonNegative(s.accuracy_percent), 0) / sorted.length) * 10
      ) / 10;

      entries.push({
        userId,
        bestScore,
        avgScore,
        avgAccuracy,
        completionCount: sorted.length,
        lastAchievedAt: best.ended_at || null,
      });
    }

    entries.sort((a, b) => b.bestScore - a.bestScore);
    let rank = 0, sameCount = 0;
    for (let i = 0; i < entries.length; i++) {
      if (i > 0 && entries[i].bestScore === entries[i - 1].bestScore) {
        sameCount++;
      } else {
        rank = rank + sameCount + 1;
        sameCount = 0;
      }
      entries[i].rank = rank;
    }

    gameRankings[gameType] = {
      gameType,
      gameLabel: GAME_TYPE_LABELS[gameType] || gameType,
      totalSessions: gameSessions.length,
      topEntries: entries.slice(0, 10),
    };
  }

  return gameRankings;
}

/**
 * 난이도별 랭킹
 */
export function computeDifficultyRanking(sessions, adminIds = new Set()) {
  const eligible = filterAdminRankingSessions(sessions).filter(
    (s) => !adminIds.has(effectiveOwnerId(s))
  );

  const byDifficulty = { beginner: [], intermediate: [], advanced: [] };
  for (const s of eligible) {
    const diff = s.difficulty;
    if (diff && byDifficulty[diff]) {
      byDifficulty[diff].push(s);
    }
  }

  const result = {};
  for (const [diff, diffSessions] of Object.entries(byDifficulty)) {
    const byUser = new Map();
    for (const s of diffSessions) {
      const uid = effectiveOwnerId(s);
      if (!uid) continue;
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid).push(s);
    }

    const entries = [];
    for (const [userId, userSessions] of byUser) {
      const bestRecords = computePersonalBestRecords(userSessions);
      const totalScore = computeComprehensiveScore(bestRecords);
      const stats = computeComprehensiveStats(bestRecords);

      const totalQuestions = userSessions.reduce((sum, s) => sum + clampNonNegative(s.total_questions), 0);
      const completedGames = userSessions.length;
      const learningDays = new Set(
        userSessions.map((s) => {
          const d = s.ended_at || s.created_date;
          return d ? new Date(d).toISOString().slice(0, 10) : null;
        }).filter(Boolean)
      ).size;

      entries.push({
        userId,
        totalScore,
        avgAccuracy: Math.round((stats.comprehensiveAccuracy || 0) * 10) / 10,
        totalQuestions,
        completedGames,
        learningDays,
        lastAchievedAt: stats.comprehensiveAchievedAt,
        gameCount: bestRecords.size,
      });
    }

    entries.sort((a, b) => b.totalScore - a.totalScore);
    let rank = 0, sameCount = 0;
    for (let i = 0; i < entries.length; i++) {
      if (i > 0 && entries[i].totalScore === entries[i - 1].totalScore) {
        sameCount++;
      } else {
        rank = rank + sameCount + 1;
        sameCount = 0;
      }
      entries[i].rank = rank;
    }

    // 최소 표본 검사
    const meetsMinimum =
      diffSessions.reduce((sum, s) => sum + clampNonNegative(s.total_questions), 0) >= 100 &&
      diffSessions.length >= 10 &&
      new Set(
        diffSessions.map((s) => {
          const d = s.ended_at || s.created_date;
          return d ? new Date(d).toISOString().slice(0, 10) : null;
        }).filter(Boolean)
      ).size >= 5;

    result[diff] = {
      difficulty: diff,
      difficultyLabel: DIFFICULTY_LABELS[diff] || diff,
      meetsMinimum,
      totalSessions: diffSessions.length,
      entries: meetsMinimum ? entries.slice(0, 20) : entries,
    };
  }

  return result;
}

/**
 * 관리자 랭킹 요약 카드 데이터
 */
export function computeRankingSummaryCards(overallRanking, singleRanking, relayRanking, countryRanking, gameTypeRanking, difficultyRanking) {
  const top1 = overallRanking[0] || null;
  const singleTop1 = singleRanking[0] || null;
  const relayTop1 = relayRanking[0] || null;
  const countryTop1 = countryRanking.totalRanking[0] || null;

  // 가장 인기 있는 게임 (세션 수 최대)
  let mostPopularGame = null;
  let mostPopularCount = 0;
  for (const [gameType, data] of Object.entries(gameTypeRanking)) {
    if (data.totalSessions > mostPopularCount) {
      mostPopularCount = data.totalSessions;
      mostPopularGame = gameType;
    }
  }
  const mostPopularTop1 = mostPopularGame ? gameTypeRanking[mostPopularGame]?.topEntries?.[0] : null;

  // 난이도별 1위
  const diffTop1 = {};
  for (const diff of ["beginner", "intermediate", "advanced"]) {
    diffTop1[diff] = difficultyRanking[diff]?.entries?.[0] || null;
  }

  return {
    overall: {
      topUser: top1,
      totalParticipants: overallRanking.length,
      totalSessions: overallRanking.reduce((sum, e) => sum + e.sessionCount, 0),
    },
    single: {
      topUser: singleTop1,
      bestScore: singleRanking.length > 0 ? Math.max(...singleRanking.map((e) => e.bestScore)) : 0,
      totalSessions: singleRanking.reduce((sum, e) => sum + e.completionCount, 0),
    },
    relay: {
      topUser: relayTop1,
      bestFiveGameScore: relayRanking.length > 0
        ? Math.max(...relayRanking.map((e) => e.bestFiveGameScore))
        : 0,
      totalRelayCount: relayRanking.reduce((sum, e) => sum + e.relayCount, 0),
    },
    country: {
      topCountry: countryTop1,
      totalCountries: countryRanking.totalRanking.length,
      totalStudents: overallRanking.length,
    },
    gameType: {
      mostPopularGame,
      mostPopularLabel: mostPopularGame ? (GAME_TYPE_LABELS[mostPopularGame] || mostPopularGame) : "",
      mostPopularTop1,
      totalGames: Object.keys(gameTypeRanking).length,
    },
    difficulty: diffTop1,
  };
}

export { GAME_TYPE_LABELS, DIFFICULTY_LABELS, LEVEL_LABELS };