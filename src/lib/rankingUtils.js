/**
 * 한국어 게임 랭킹 계산 유틸리티 (호환성 re-export)
 *
 * 실제 랭킹 계산 로직은 base44/shared/rankingUtils.ts 에 위치합니다.
 * 클라이언트와 Backend Function이 동일한 단일 원본을 사용합니다.
 * 기존 src/lib/rankingUtils import 경로가 깨지지 않도록 re-export만 제공합니다.
 * 랭킹 코드를 두 벌로 복사하지 않습니다.
 */
export {
  getRankingKey,
  filterRankingEligibleSessions,
  compareRankingRecords,
  computePersonalBestRecords,
  computeComprehensiveScore,
  computeComprehensiveStats,
  computeGlobalRanking,
  computePerGameRankings,
  findUserRank,
} from "../../base44/shared/rankingUtils";

import { GAME_TYPE_LABELS, DIFFICULTY_LABELS } from "@/lib/learningStatsUtils";

/**
 * 게임·난이도별 랭킹 표시용 라벨
 */
export function getRankingKeyLabel(rankingKey) {
  if (!rankingKey || typeof rankingKey !== "string") return "";
  const [gameType, difficulty] = rankingKey.split("|");
  const gameLabel = GAME_TYPE_LABELS[gameType] ?? gameType ?? "";
  const diffLabel = DIFFICULTY_LABELS[difficulty] ?? difficulty ?? "";
  return `${gameLabel} ${diffLabel}`.trim();
}