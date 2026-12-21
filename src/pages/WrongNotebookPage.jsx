import React from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BookMarked } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { WrongNotebookPanel } from "@/components/games/WrongAnswerNotebook";
import UsageGuideButton from "@/components/help/UsageGuide";
import ClassroomReviewBanner from "@/components/student/ClassroomReviewBanner";

/**
 * #/wrong-notebook — 누적 오답노트.
 *
 * 게임에서 틀린 문제가 기기에 자동으로 쌓이고, 여기서 게임별로 모아 보거나
 * [틀린 문제만 다시 풀기]로 재도전할 수 있다. 로그인 없이도 동작한다.
 */
export default function WrongNotebookPage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-6 md:pt-10">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link
            to="/games"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-500 hover:text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" /> 게임 학습으로
          </Link>
          <div className="flex items-center gap-2">
            <UsageGuideButton guideId="wrong-notebook" testId="wrong-usage-guide" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-500 shadow-sm">
              <BookMarked className="h-3.5 w-3.5" /> 오답노트
            </span>
          </div>
        </div>

        <ClassroomReviewBanner />

        <div className="mb-5">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">내 오답노트</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            게임에서 틀린 문제를 자동으로 모아 둡니다. 내 답과 정답, 한 줄 해설을 확인하고
            <b className="text-slate-800"> 틀린 문제만 다시 풀어 </b>
            실력을 올려 보세요.
          </p>
        </div>

        <WrongNotebookPanel />
      </main>
    </div>
  );
}
