import React, { useState } from "react";
import { ChevronDown, ChevronUp, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import LearningHistorySection from "@/components/student/LearningHistorySection";
import useAdminMemberLearningHistory from "@/hooks/useAdminMemberLearningHistory";
import AdminTextbookProgress from "@/components/admin/member-history/AdminTextbookProgress";
import AdminGameAnswerDialog from "@/components/admin/member-history/AdminGameAnswerDialog";

const PERIOD_OPTIONS = [
  { value: 7, label: "최근 7일" },
  { value: 30, label: "최근 30일" },
  { value: 90, label: "최근 90일" },
  { value: 0, label: "전체 기록" },
];

const SOURCE_OPTIONS = [
  { value: "all", label: "전체" },
  { value: "game", label: "게임" },
  { value: "textbook", label: "교재 읽기" },
  { value: "listen", label: "듣기" },
  { value: "exam", label: "시험·레벨테스트" },
];

const SELECT_CLASS =
  "h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-blue-400 focus:outline-none";

/**
 * 관리자 회원 상세 > 학습이력 상세.
 * - 접었을 때는 아무 조회도 하지 않고, 펼쳤을 때만 서버 함수로 해당 회원 기록을 조회한다.
 * - 카드·정렬·중복 제거는 학생 학습이력 컴포넌트를 그대로 재사용한다.
 * - 회원이 바뀌면 훅이 이전 회원 행을 즉시 비운다.
 */
export default function AdminMemberHistorySection({ userId }) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(30);
  const [source, setSource] = useState("all");
  const [review, setReview] = useState(null);

  const history = useAdminMemberLearningHistory({
    userId,
    enabled: open && Boolean(userId),
    days,
    filter: source,
    initialCount: 10,
    pageSize: 10,
  });

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
          <History className="h-4 w-4 text-slate-400" aria-hidden="true" />
          학습이력 상세 조회
        </h3>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setOpen((v) => !v)}
          className="h-9 rounded-lg px-3 text-xs"
        >
          {open ? (
            <>
              <ChevronUp className="mr-1 h-4 w-4" /> 접기
            </>
          ) : (
            <>
              <ChevronDown className="mr-1 h-4 w-4" /> 학습이력 조회
            </>
          )}
        </Button>
      </div>

      {!open ? (
        <p className="mt-2 rounded-lg bg-slate-50 px-4 py-3 text-xs text-slate-500">
          펼치면 게임·교재·듣기·시험 기록을 최신순으로 조회합니다. (조회 전에는 데이터를 불러오지 않습니다)
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-500">
              조회 기간
              <select
                value={days}
                onChange={(e) => setDays(Number(e.target.value))}
                className={`mt-1 ${SELECT_CLASS}`}
                aria-label="조회 기간"
              >
                {PERIOD_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-500">
              학습 종류
              <select
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className={`mt-1 ${SELECT_CLASS}`}
                aria-label="학습 종류"
              >
                {SOURCE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <p className="text-[11px] text-slate-400">
            원본 기록 기준 · 0초 교재·재생 0회 듣기 세션도 그대로 표시됩니다. 표시된 건수 {history.rows.length}건
          </p>

          {(source === "all" || source === "textbook") && (
            <AdminTextbookProgress progress={history.textbookProgress} />
          )}

          <LearningHistorySection
            key={`admin-history-${userId}-${source}-${days}`}
            history={history}
            variant="full"
            pageSize={10}
            hideFilters
            hidePracticeCta
            showActiveDuration
            detailedListenSource
            onViewRelayAnswers={(session) =>
              setReview({ mode: "relay", learningSessionId: session.id })
            }
            onViewAnswers={(session) =>
              setReview({
                mode: "single",
                clientLearningSessionId: session.client_learning_session_id,
              })
            }
          />
        </div>
      )}

      <AdminGameAnswerDialog review={review} userId={userId} onClose={() => setReview(null)} />
    </section>
  );
}