/**
 * 게임 결과 저장 서비스
 *
 * 보안: ranking_eligible은 클라이언트가 전달하지 않고,
 * saveGameResult Backend Function에서 서버 판정합니다.
 * 클라이언트는 원본 gameData를 백엔드로 전달하기만 합니다.
 */
import { base44 } from "@/api/base44Client";
import { validateGameResultData } from "@/lib/gameResultPayloadUtils";
import { reportUserBlock } from "@/lib/errorReporter";

/**
 * 단판 게임 결과 저장
 *
 * 순서:
 * 1. 클라이언트 검증 (조기 실패)
 * 2. saveGameResult Backend Function 호출 (서버에서 중복 확인 + ranking_eligible 판정 + Entity 생성)
 *
 * 반환: { ok: boolean, gameSessionId?, learningSessionId?, rankingEligible?, duplicate?, error? }
 */
export async function saveGameResult(gameData) {
  const validation = validateGameResultData(gameData);
  if (!validation.valid) {
    return { ok: false, error: validation.error };
  }

  try {
    const response = await base44.functions.invoke("saveGameResult", gameData);
    const result = response?.data ?? response;
    return {
      ok: !!result.ok,
      gameSessionId: result.gameSessionId || null,
      learningSessionId: result.learningSessionId || null,
      rankingEligible: result.rankingEligible,
      duplicate: result.duplicate || false,
      error: result.ok ? undefined : result.error,
    };
  } catch (e) {
    // 🚨 조용한 결과 저장 실패 신고 — 관제탑 「사용자 실시간 막힘」 카드(개인정보 0)
    reportUserBlock({
      site: "korean-click-flow",
      action: "score_save",
      code: e?.code || "result-save-failed",
      message: `[${gameData?.gameType || "game"}] ${e?.message || "save_invoke_failed"}`,
    });
    return { ok: false, error: "저장 중 오류가 발생했습니다." };
  }
}