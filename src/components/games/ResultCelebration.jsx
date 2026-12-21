import React, { useEffect, useRef, useState } from "react";
import { celebrateHighScore, celebrateRecord, prefersReducedMotion } from "@/lib/confetti";
import { noteResult } from "@/lib/deviceBest";
import { trackLiveActivity } from "@/lib/liveActivityTracker";

/**
 * ResultCelebration — 게임 결과 화면의 축하 담당(화면에는 작은 배지 하나만 그린다).
 *
 * · 정답률 90% 이상  → 폭죽 팡파레 + `🎉 정답률 90% 돌파!`
 * · 이 기기 신기록    → 더 큰 폭죽 + `🎉 이 기기 신기록!`
 * · '동작 줄이기' 사용자는 폭죽 없이 배지만 보여 준다.
 *
 * 결과 화면마다 <ResultCelebration gameKey="fill_blank" accuracy={accuracy} score={score} /> 한 줄.
 */
export default function ResultCelebration({ gameKey = "", accuracy = 0, score = null, className = "" }) {
  // 👥 관제탑 「실제 사람 실시간 활동」 — 결과 화면이 뜨면 완주 1건 (화면당 세션 1번 · QA·로봇 제외)
  useEffect(() => {
    try { trackLiveActivity('game_complete'); } catch (e) { /* 무시 */ }
  }, []);
  const doneRef = useRef(false);
  const [state, setState] = useState(null);

  useEffect(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    let verdict = null;
    try {
      verdict = noteResult(gameKey, { accuracy, score });
    } catch {
      verdict = null;
    }
    if (!verdict) return;
    setState(verdict);
    if (verdict.isNewRecord) celebrateRecord();
    else if (verdict.isHighScore) celebrateHighScore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameKey, accuracy, score]);

  if (!state) return null;
  const { isNewRecord, isHighScore, best, score: sc } = state;
  if (!isNewRecord && !isHighScore) return null;

  const reduced = prefersReducedMotion();
  const bestText = sc != null && sc > 0 ? `${Number(best.bestScore).toLocaleString()}점` : `${best.bestAccuracy}%`;

  return (
    <div
      className={`celebration-chip ${isNewRecord ? "celebration-chip--record" : "celebration-chip--high"} ${className}`}
      data-testid="result-celebration"
      data-celebration={isNewRecord ? "record" : "high-score"}
      role="status"
    >
      <span aria-hidden="true">{reduced ? "🏅" : "🎉"}</span>
      <span className="celebration-chip__text">
        {isNewRecord ? "이 기기 신기록!" : "정답률 90% 돌파!"}
        <span className="celebration-chip__best">최고 {bestText}</span>
      </span>
    </div>
  );
}
