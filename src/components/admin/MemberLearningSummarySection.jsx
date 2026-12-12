import React, { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useMemberLearningSessions } from "@/hooks/useMemberLearningSessions";
import LearningSummaryCards from "@/components/student/LearningSummaryCards";
import GameOverviewSection from "@/components/student/GameOverviewSection";
import LearningHistorySection from "@/components/student/LearningHistorySection";
import RelayAnswerReview from "@/components/student/RelayAnswerReview";
import {
  computeStudentSummary,
  computeStudentGameOverview,
  DEFAULT_TIMEZONE,
} from "@/lib/studentLearningSummary";

/**
 * 관리자 회원 상세: 해당 학생 1명의 학습 종합을 학생 본인 페이지와 동일 기준으로 표시.
 * LearningSession(완료+중복제거) 공통 집계 재사용 → 학생 페이지 값과 일치.
 * 기존 회원관리의 GameSession 기반 통계를 대체하지 않고, 별도 섹션으로 추가.
 */
export default function MemberLearningSummarySection({ userId }) {
  const { sessions, loading, error } = useMemberLearningSessions(userId);
  const summary = useMemo(
    () => computeStudentSummary(sessions, DEFAULT_TIMEZONE),
    [sessions]
  );
  const gameOverview = useMemo(
    () => computeStudentGameOverview(sessions),
    [sessions]
  );
  const [relayReview, setRelayReview] = useState(null);

  return (
    <section>
      <h3 className="mb-3 text-sm font-bold text-slate-700">
        학습 종합 (학생 본인 페이지와 동일 기준)
      </h3>
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
        </div>
      ) : error ? (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-400">
          학습 기록을 불러오지 못했습니다.
        </p>
      ) : sessions.length === 0 ? (
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-400">
          학습 기록이 없습니다.
        </p>
      ) : (
        <div className="space-y-5">
          <LearningSummaryCards stats={summary} loading={loading} />
          <GameOverviewSection gameOverview={gameOverview} loading={loading} />
          <LearningHistorySection
            sessions={sessions}
            loading={loading}
            variant="full"
            pageSize={10}
            onViewRelayAnswers={(session) => setRelayReview({ id: session.id })}
          />
        </div>
      )}
      <Dialog open={!!relayReview} onOpenChange={(o) => { if (!o) setRelayReview(null); }}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>릴레이 오답 보기</DialogTitle>
          </DialogHeader>
          {relayReview && (
            <RelayAnswerReview learningSessionId={relayReview.id} targetUserId={userId} embedded />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}