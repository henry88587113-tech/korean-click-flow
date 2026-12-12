import { base44 } from "@/api/base44Client";

/**
 * 게임 랭킹 조회 서비스
 * Backend Function getGameRanking 호출
 */
export async function fetchGameRanking() {
  const response = await base44.functions.invoke("getGameRanking", {});
  const data = response?.data ?? response;
  if (!data || data.ok !== true) {
    throw new Error(data?.error || "랭킹 조회에 실패했습니다.");
  }
  return data;
}