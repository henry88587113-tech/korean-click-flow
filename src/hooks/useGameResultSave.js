import { useState, useCallback, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { saveGameResult } from "@/services/gameResultSaveService";
import { markGuestGameCompleted } from "@/lib/guestTrialUtils";
import { recordGuestGamePlay } from "@/lib/signupAttribution";
import { trackGameCompleted } from "@/services/attributionService";
import { recordWrongAnswers } from "@/lib/wrongAnswerNotebook";
import { recordUnifiedSession } from "@/lib/unifiedHistory";
import { gameDataToLogEntry } from "@/lib/autoStudy";
import { appendLearningLog } from "@/lib/autoStudyService";
import { reportUserBlock } from "@/lib/errorReporter";
import { recordGameComplete } from "@/lib/rewards";

/**
 * 로그인 회원 게임 결과 저장 훅
 * - saving / saved / error 상태 관리
 * - 저장 중 연속 실행 차단
 * - 비회원은 저장하지 않음
 */
export function useGameResultSave() {
  const { isAuthenticated, user } = useAuth();
  const [saveState, setSaveState] = useState("idle"); // idle | saving | saved | error
  const savingRef = useRef(false);

  const doSave = useCallback(
    async (gameData) => {
      // 오답노트: 로그인·비회원 모두 기기에 틀린 문항을 누적한다(결과 화면·누적 오답노트에서 사용).
      try {
        recordWrongAnswers(gameData?.answerRecords, { gameType: gameData?.gameType });
      } catch {
        /* 저장 실패는 게임 진행에 영향을 주지 않는다 */
      }
      // 🏆 학습 보상 — 게임을 끝까지 마치면 불꽃·별·XP 적립(이 기기 · 회원·비회원 모두 · 실패해도 게임 흐름을 막지 않는다)
      //   같은 완료 신호가 30초 안에 두 번 들어오면 rewards.js 가 한 번만 센다.
      try {
        const rwRecords = Array.isArray(gameData?.answerRecords) ? gameData.answerRecords : [];
        const rwTotal = rwRecords.length || (Number(gameData?.correctCount) || 0) + (Number(gameData?.wrongCount) || 0);
        const rwCorrect = rwRecords.length
          ? rwRecords.filter((r) => r?.isCorrect).length
          : Number(gameData?.correctCount) || 0;
        recordGameComplete({
          gameType: gameData?.gameType || "game",
          accuracy: rwTotal > 0 ? Math.round((rwCorrect / rwTotal) * 100) : 0,
        });
      } catch (e) {
        /* 보상 적립 실패는 게임 흐름을 막지 않는다 */
      }
      // 비회원: DB 저장 없이 클라이언트 체험 횟수만 차감(완료 중복 차감 방지).
      // 모든 게임 러너가 이 훅을 사용하므로 여기서 중앙 집중 처리한다.
      if (!isAuthenticated) {
        const sid =
          gameData?.client_learning_session_id || gameData?.clientLearningSessionId || "";
        if (sid) markGuestGameCompleted(sid);
        // 가입 전환 Attribution: 게스트 첫 게임 체험 기록 + 게임 완료 이벤트
        recordGuestGamePlay(gameData?.gameType);
        trackGameCompleted(gameData?.gameType);
        // 게스트 완료 → 가입 유도 CTA 표시 신호 (UI는 GuestPostGameCta가 렌더링)
        const records = Array.isArray(gameData?.answerRecords) ? gameData.answerRecords : [];
        const correctCount = records.length
          ? records.filter((r) => r?.isCorrect).length
          : Number(gameData?.correctCount) || 0;
        const totalCount = records.length
          ? records.length
          : (Number(gameData?.correctCount) || 0) + (Number(gameData?.wrongCount) || 0);
        window.dispatchEvent(
          new CustomEvent("malmoonclick:guest-game-complete", {
            detail: {
              score: Number(gameData?.score) || 0,
              accuracy: totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0,
            },
          })
        );
        return;
      }
      if (savingRef.current) return;
      savingRef.current = true;
      setSaveState("saving");
      try {
        const result = await saveGameResult(gameData);
        setSaveState(result.ok ? "saved" : "error");
        if (!result.ok) {
          reportUserBlock({
            site: "malmun",
            action: "score_save",
            code: result.error || "save-failed",
            message: `[${gameData?.gameType || "game"}] result not saved`,
          });
        }
        // 📊 통합 학습 관리 — 4개 사이트 공용 기록(best-effort · 저장 흐름을 막지 않는다)
        try {
          const records = Array.isArray(gameData?.answerRecords) ? gameData.answerRecords : [];
          const total = Number(gameData?.totalQuestions) || records.length || (Number(gameData?.correctCount) || 0) + (Number(gameData?.wrongCount) || 0);
          const correct = records.length ? records.filter((r) => r?.isCorrect).length : Number(gameData?.correctCount) || 0;
          let minutes = 1;
          if (gameData?.startedAt && gameData?.endedAt) {
            const diff = (new Date(gameData.endedAt).getTime() - new Date(gameData.startedAt).getTime()) / 60000;
            if (Number.isFinite(diff) && diff > 0) minutes = Math.max(1, Math.round(diff));
          }
          recordUnifiedSession({
            site: "malmun",
            game: gameData?.gameType,
            minutes,
            score: Number(gameData?.score) || 0,
            total,
            accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
            wrongItems: records
              .filter((r) => r && !r.isCorrect)
              .map((r) => ({
                item: r.prompt || r.question || r.correctAnswer || "",
                answer: r.correctAnswer || r.expected || "",
                given: r.userAnswer || r.myAnswer || "",
              })),
            email: user?.email || "",
          }).catch(() => {});
        } catch (e) { /* 무시 */ }
        // 🎓 2027 자동 학습 통합 이력(learning_logs) — 개별 게임에서 풀어도 같은 기록에 중복 없이 자동 합산(best-effort)
        if (result.ok) {
          try {
            const logEntry = gameDataToLogEntry(gameData);
            if (logEntry && logEntry.total > 0) {
              appendLearningLog(user?.id || "", logEntry).catch(() => {});
            }
          } catch (e) { /* 기록 실패는 게임 흐름을 막지 않는다 */ }
        }
        // 가입 전환 Attribution: 회원 게임 완료 이벤트
        if (result.ok) trackGameCompleted(gameData?.gameType);
      } catch (e) {
        setSaveState("error");
        reportUserBlock({
          site: "malmun",
          action: "score_save",
          code: e?.code || "save-exception",
          message: `[${gameData?.gameType || "game"}] ${e?.message || "save_failed"}`,
        });
      } finally {
        savingRef.current = false;
      }
    },
    [isAuthenticated, user?.email, user?.id]
  );

  const resetSave = useCallback(() => {
    savingRef.current = false;
    setSaveState("idle");
  }, []);

  return {
    isAuthenticated,
    saveState,
    saveResult: doSave,
    retrySave: doSave,
    resetSave,
  };
}