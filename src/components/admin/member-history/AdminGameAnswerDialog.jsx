import React, { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import GameAnswerReview from "@/components/student/GameAnswerReview";
import RelayAnswerReview from "@/components/student/RelayAnswerReview";

/**
 * 관리자 학습이력 > 게임 정답·오답 보기.
 * 학생 화면과 동일한 기존 컴포넌트를 임베드 모드로 재사용한다.
 * - single: GameSession(client_learning_session_id) → GameAnswerReview
 * - relay: LearningSession.result_summary → RelayAnswerReview(targetUserId)
 */
export default function AdminGameAnswerDialog({ review, userId, onClose }) {
  const open = Boolean(review);
  const isRelay = review?.mode === "relay";
  const [clientSessionId, setClientSessionId] = useState(null);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    setClientSessionId(null);
    if (!review || isRelay || !review.clientLearningSessionId) return;
    let mounted = true;
    setResolving(true);
    (async () => {
      try {
        const sessions = await base44.entities.GameSession.filter(
          { client_learning_session_id: review.clientLearningSessionId },
          "-created_date",
          5
        );
        if (mounted) setClientSessionId(sessions?.[0]?.client_session_id || null);
      } catch {
        if (mounted) setClientSessionId(null);
      } finally {
        if (mounted) setResolving(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [review, isRelay]);

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isRelay ? "릴레이 오답 보기" : "정답·오답 보기"}</DialogTitle>
        </DialogHeader>

        {isRelay ? (
          review?.learningSessionId ? (
            <RelayAnswerReview
              key={review.learningSessionId}
              learningSessionId={review.learningSessionId}
              targetUserId={userId}
              embedded
            />
          ) : null
        ) : resolving || !clientSessionId ? (
          <div className="flex items-center justify-center py-16">
            {resolving ? (
              <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
            ) : (
              <p className="text-sm text-slate-500">정답 기록을 찾을 수 없습니다.</p>
            )}
          </div>
        ) : (
          <GameAnswerReview key={clientSessionId} clientSessionId={clientSessionId} embedded />
        )}
      </DialogContent>
    </Dialog>
  );
}