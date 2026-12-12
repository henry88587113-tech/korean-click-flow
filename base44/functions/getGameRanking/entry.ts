import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import {
  computeGlobalRanking,
  computePerGameRankings,
  computePersonalBestRecords,
  findUserRank,
  getRankingKey,
} from "../../shared/rankingUtils.ts";
import { normalizeGameScore } from "../../shared/scoringConfig.ts";
import { effectiveOwnerId } from "../../shared/ownerId.ts";

const MAX_PAGES = 100;
const PAGE_SIZE = 500;
const RANKING_LIST_LIMIT = 100;

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

export default async function(req: Request): Promise<Response> {
  try {
    if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);

    const base44 = createClientFromRequest(req);
    let user;
    try {
      user = await base44.auth.me();
    } catch {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    if (!user || !user.id) return json({ ok: false, error: "unauthenticated" }, 401);

    // 모든 완료된 랭킹 대상 LearningSession 조회 (asServiceRole)
    const allSessions: Record<string, unknown>[] = [];
    let skip = 0;
    for (let page = 0; page < MAX_PAGES; page++) {
      // 누적 랭킹(V1): ranking_eligible 필터 제거 → 릴레이(ranking_eligible=false)도 포함.
      // completion_status=completed + 중복 제거는 computeGlobalRanking에서 처리한다.
      const batch = await base44.asServiceRole.entities.LearningSession.filter(
        { completion_status: "completed" },
        "created_date",
        PAGE_SIZE,
        skip
      );
      const safeBatch = Array.isArray(batch) ? batch : [];
      allSessions.push(...safeBatch);
      if (safeBatch.length < PAGE_SIZE) break;
      skip += PAGE_SIZE;
    }

    // 종합 랭킹 계산
    const rankingEntries = computeGlobalRanking(allSessions as any);

    // 닉네임 조회용 UserProfile
    const profiles = await base44.asServiceRole.entities.UserProfile.list(500);
    const nicknameMap = new Map<string, string>();
    for (const profile of profiles as any[]) {
      if (profile?.created_by_id && profile?.nickname) {
        nicknameMap.set(profile.created_by_id, profile.nickname);
      }
    }

    // 랭킹 목록 (개인정보 제외, 상위 100명)
    // 공개 정보: 닉네임, 순위, 종합점수, 게임 수, 현재 사용자 여부
    // 비공개: 이메일, 실명, 전화번호, 내부 사용자 ID 전체값
    const rankingList = rankingEntries.map((entry: any) => ({
      rank: entry.rank,
      nickname: nicknameMap.get(entry.userId) || "학습자",
      comprehensiveScore: entry.comprehensiveScore,
      comprehensiveAccuracy: Math.round((entry.comprehensiveAccuracy || 0) * 10) / 10,
      comprehensiveActiveDurationSeconds: entry.comprehensiveActiveDurationSeconds,
      comprehensiveAchievedAt: entry.comprehensiveAchievedAt,
      gameCount: entry.gameCount,
      isCurrentUser: entry.userId === user.id,
    })).slice(0, RANKING_LIST_LIMIT);

    // 현재 사용자의 종합 순위 (본인 데이터이므로 userId 포함 허용)
    const myEntry = findUserRank(rankingEntries as any, user.id);
    const myRank = myEntry
      ? {
          rank: myEntry.rank,
          comprehensiveScore: myEntry.comprehensiveScore,
          comprehensiveAccuracy: Math.round((myEntry.comprehensiveAccuracy || 0) * 10) / 10,
          comprehensiveActiveDurationSeconds: myEntry.comprehensiveActiveDurationSeconds,
          comprehensiveAchievedAt: myEntry.comprehensiveAchievedAt,
          gameCount: myEntry.gameCount,
          totalPlayers: rankingEntries.length,
        }
      : {
          rank: null,
          comprehensiveScore: 0,
          comprehensiveAccuracy: 0,
          comprehensiveActiveDurationSeconds: 0,
          comprehensiveAchievedAt: null,
          gameCount: 0,
          totalPlayers: rankingEntries.length,
        };

    // 현재 사용자의 게임·난이도별 최고 기록
    const mySessions = allSessions.filter((s: any) => effectiveOwnerId(s) === user.id);
    const myBestRecords = computePersonalBestRecords(mySessions as any);
    const myBestList: Record<string, unknown>[] = [];
    for (const [key, session] of myBestRecords) {
      myBestList.push({
        rankingKey: key,
        rankingPoints: normalizeGameScore((session as any).ranking_points, (session as any).scoring_version, (session as any).total_questions),
        rawScore: normalizeGameScore((session as any).total_raw_score ?? (session as any).ranking_points, (session as any).scoring_version, (session as any).total_questions),
        accuracyPercent: (session as any).accuracy_percent,
        activeDurationSeconds: (session as any).active_duration_seconds,
        endedAt: (session as any).ended_at,
      });
    }

    // 게임·난이도별 현재 사용자 순위
    const perGameRankings = computePerGameRankings(allSessions as any);
    const myGameRanks: Record<string, unknown>[] = [];
    for (const [key, entries] of perGameRankings) {
      const myGameEntry = findUserRank(entries as any, user.id);
      if (myGameEntry) {
        myGameRanks.push({
          rankingKey: key,
          rank: myGameEntry.rank,
          score: myGameEntry.comprehensiveScore,
          totalPlayers: entries.length,
        });
      }
    }

    return json({
      ok: true,
      rankingList,
      myRank,
      myBestRecords: myBestList,
      myGameRanks,
    });
  } catch (error) {
    return json(
      { ok: false, error: "internal_error", message: error instanceof Error ? error.message : "unknown" },
      500
    );
  }
}