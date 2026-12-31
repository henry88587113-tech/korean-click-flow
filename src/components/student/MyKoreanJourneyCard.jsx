import React from "react";
import { Link } from "react-router-dom";
import {
  Loader2,
  Compass,
  BookOpen,
  Headphones,
  ClipboardList,
  Gamepad2,
  CalendarClock,
  ClipboardCheck,
} from "lucide-react";
import { useLearningJourney } from "@/hooks/useLearningJourney";
import PreAssessmentAnswerRows from "@/components/level-test/PreAssessmentAnswerRows";
import { formatDuration } from "@/lib/learningStatsUtils";

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function ChangeText({ value, unit = "%p" }) {
  if (value === null || value === undefined) return <span className="text-slate-400">데이터 부족</span>;
  const tone = value > 0 ? "text-emerald-600" : value < 0 ? "text-red-500" : "text-slate-500";
  return (
    <span className={tone}>
      {value > 0 ? "+" : ""}
      {value}
      {unit}
    </span>
  );
}

/**
 * 마이페이지 — 나의 한국어 학습 여정.
 * 이미 쌓인 기록(시험·레벨테스트·교재·듣기)만 서버 집계값으로 표시한다.
 * 게임 학습량은 마이페이지가 이미 조회한 LearningSession(sessions)을 그대로 사용하고,
 * 서로 다른 영역의 점수를 합산해 성장률을 만들지 않는다.
 */
export default function MyKoreanJourneyCard({ sessions = [] }) {
  const { data, loading, error, refetch } = useLearningJourney();

  const playedGames = sessions.reduce((sum, s) => sum + (Number(s.completed_games) || 0), 0);

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center rounded-2xl border border-slate-200 bg-white">
        <Loader2 className="h-6 w-6 animate-spin text-blue-500" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-sm text-slate-500">학습 여정을 불러오지 못했어요.</p>
        <button
          onClick={refetch}
          className="mt-3 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          다시 시도
        </button>
      </div>
    );
  }

  const { levels, textbooks, listen, exams, activity, recommendation, dataFlags, preAssessment } = data;
  // 🛡️ 2026-12-31 — 응답이 일부 필드만 담아 와도(예: dataFlags 없음 · 로컬 getLearningJourney 축약 응답) 크래시하지 않게 안전 폴백
  //   (관제탑 runtime_errors YH9GqxgAjNd2Wp4UHod6 — Cannot read properties of undefined (reading 'hasLevels'))
  const flags = dataFlags || {};
  const levelsSafe = levels || {};
  const first = levelsSafe.first;
  const latest = levelsSafe.latest;
  const change = levelsSafe.change;
  const textbooksSafe = textbooks || { items: [], count: 0, totalActiveSeconds: 0, lastOpenedAt: null };
  const listenSafe = listen || { books: 0, listenedSeconds: 0, uniqueSentences: 0, lastStudiedAt: null };
  const examsSafe = Array.isArray(exams) ? exams : [];
  const activitySafe = activity || { lastStudiedAt: null, activeIn7Days: false, activeIn30Days: false, counts7Days: { exam: 0, level: 0, textbook: 0, listen: 0 } };
  const recSafe = recommendation || { levelLabel: null, textbooks: [] };
  const recBooks = Array.isArray(recSafe.textbooks) ? recSafe.textbooks : [];

  return (
    <div className="rounded-2xl border border-blue-100 bg-white p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
          <Compass className="h-4 w-4 text-blue-600" /> 나의 한국어 학습 여정
        </h2>
        <span className="text-xs text-slate-400">시험 · 레벨테스트 · 교재 · 듣기 기록 연결</span>
      </div>

      {/* 1. 레벨 흐름 */}
      <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-4">
        {flags.hasLevels ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-700">
              <span className="rounded-full bg-white px-3 py-1.5 shadow-sm">
                최초 진단 {first?.label || "확인 전"}
              </span>
              <span className="text-slate-300">→</span>
              <span className="rounded-full bg-blue-600 px-3 py-1.5 text-white shadow-sm">
                현재 추천 {latest?.label || "확인 전"}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {change
                ? `재진단 정확도 변화 ${change.accuracyChange > 0 ? "+" : ""}${change.accuracyChange}%p · ${change.days}일 간격`
                : "아직 재진단 기록이 없어 변화량은 표시하지 않아요."}
              {latest?.finishedAt ? ` · 최근 진단 ${fmtDate(latest.finishedAt)}` : ""}
            </p>
          </>
        ) : (
          <p className="text-sm text-slate-500">
            레벨테스트 기록이 아직 없어요.{" "}
            <Link to="/korean-level-test" className="font-semibold text-blue-600 hover:underline">
              레벨테스트 보기 →
            </Link>
          </p>
        )}
      </div>

      {/* 1-2. 사전 학습 경험 확인 — 자기평가와 실제 시험 점수를 구분해 표시 */}
      <div className="mt-4 rounded-xl border border-slate-100 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
            <ClipboardCheck className="h-4 w-4 text-blue-500" /> 사전 학습 경험 확인
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
              자기평가
            </span>
          </h3>
          {preAssessment?.answered ? (
            <span className="text-[11px] text-slate-400">최근 응답 {fmtDate(preAssessment.answeredAt)}</span>
          ) : null}
        </div>

        {preAssessment?.answered ? (
          <>
            <div className="mt-2">
              <PreAssessmentAnswerRows preAssessment={preAssessment} />
            </div>
            <p className="mt-2 text-[11px] text-slate-400">
              최초 응답 {fmtDate(preAssessment.firstAnsweredAt)} → 최근 응답 {fmtDate(preAssessment.answeredAt)}
              {preAssessment.changed ? " · 변경된 항목은 위에 표시됩니다." : " · 변경 없음"}
            </p>
            <p className="mt-1 text-[11px] text-blue-600">
              자기평가는 응시 전 스스로 답한 값이며, 위 레벨테스트 점수·정확도(실제 시험 결과)와는 별개입니다.
              <Link to="/korean-level-test" className="ml-1 font-semibold underline">
                답변 수정 →
              </Link>
            </p>
          </>
        ) : (
          <p className="mt-2 text-xs text-slate-500">
            아직 사전 확인에 답하지 않았어요.{" "}
            <Link to="/korean-level-test" className="font-semibold text-blue-600 hover:underline">
              사전 확인 4문항 답하기 →
            </Link>
          </p>
        )}
      </div>

      {/* 2. 영역별 학습량 (합산 금지 · 영역별로만 표시) */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-100 bg-white px-3 py-3">
          <p className="flex items-center gap-1 text-xs font-medium text-slate-400">
            <Gamepad2 className="h-3.5 w-3.5" /> 게임
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-800">{playedGames}회</p>
          <p className="text-[11px] text-slate-400">마이페이지 학습 기록 기준</p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-white px-3 py-3">
          <p className="flex items-center gap-1 text-xs font-medium text-slate-400">
            <BookOpen className="h-3.5 w-3.5" /> 교재
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-800">
            {flags.hasTextbooks ? `${textbooksSafe.count}권` : "데이터 부족"}
          </p>
          <p className="text-[11px] text-slate-400">
            {flags.hasTextbooks ? `학습시간 ${formatDuration(textbooksSafe.totalActiveSeconds)}` : "학습 기록 없음"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-white px-3 py-3">
          <p className="flex items-center gap-1 text-xs font-medium text-slate-400">
            <Headphones className="h-3.5 w-3.5" /> 듣기
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-800">
            {flags.hasListen ? `${listenSafe.books}권` : "데이터 부족"}
          </p>
          <p className="text-[11px] text-slate-400">
            {flags.hasListen
              ? `${formatDuration(listenSafe.listenedSeconds)} · 문장 ${listenSafe.uniqueSentences}개`
              : "학습 기록 없음"}
          </p>
        </div>
        <div className="rounded-xl border border-slate-100 bg-white px-3 py-3">
          <p className="flex items-center gap-1 text-xs font-medium text-slate-400">
            <ClipboardList className="h-3.5 w-3.5" /> 한국어 시험
          </p>
          <p className="mt-1 text-lg font-extrabold text-slate-800">
            {flags.hasExams ? `${examsSafe.length}회` : "데이터 부족"}
          </p>
          <p className="text-[11px] text-slate-400">
            {flags.hasExams
              ? `최근 ${data.latestExam?.percent ?? 0}점 (${fmtDate(data.latestExam?.answeredAt)})`
              : "응시 기록 없음"}
          </p>
        </div>
      </div>

      {/* 3. 최근 활동 */}
      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-600">
        <CalendarClock className="h-4 w-4 text-slate-400" />
        <span>최근 학습일 {activitySafe.lastStudiedAt ? fmtDate(activitySafe.lastStudiedAt) : "기록 없음"}</span>
        <span className="rounded-full bg-white px-2.5 py-1 shadow-sm">
          최근 7일 {activitySafe.activeIn7Days ? "활동 있음" : "활동 없음"}
        </span>
        <span className="rounded-full bg-white px-2.5 py-1 shadow-sm">
          최근 30일 {activitySafe.activeIn30Days ? "활동 있음" : "활동 없음"}
        </span>
      </div>

      {/* 4. 추천 교재 (수업 자동 배정 없음) */}
      <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <h3 className="text-sm font-bold text-blue-800">추천 교재</h3>
        {recBooks.length > 0 ? (
          <>
            <p className="mt-1 text-xs text-blue-600">
              현재 추천 레벨({recSafe.levelLabel})에 맞는 교재만 보여드려요. 수업은 자동 배정되지 않습니다.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {recBooks.map((b) => (
                <Link
                  key={b.slug}
                  to={`/textbooks/${b.slug}/read`}
                  className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-blue-700 shadow-sm hover:bg-blue-100"
                >
                  {b.title} →
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p className="mt-1 text-xs text-blue-600">
            {flags.hasLevels
              ? "추천할 교재가 아직 등록되지 않았어요. 교재 라이브러리에서 직접 선택할 수 있습니다."
              : "레벨테스트를 완료하면 추천 교재가 표시됩니다."}
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap gap-3 text-xs font-semibold">
        <Link to="/korean-exams" className="text-blue-600 hover:underline">
          시험 기록 전체 보기 →
        </Link>
        <Link to="/textbooks" className="text-slate-500 hover:underline">
          교재 라이브러리
        </Link>
        <Link to="/listen-repeat-books" className="text-slate-500 hover:underline">
          듣기 교재
        </Link>
      </div>
    </div>
  );
}