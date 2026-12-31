import React from "react";
import {
  Loader2,
  Compass,
  ClipboardList,
  BookOpen,
  Headphones,
  CalendarClock,
  ClipboardCheck,
} from "lucide-react";
import { useLearningJourney } from "@/hooks/useLearningJourney";
import PreAssessmentAnswerRows from "@/components/level-test/PreAssessmentAnswerRows";

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

function fmtDuration(seconds) {
  const s = Number(seconds) || 0;
  if (s <= 0) return "0분";
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h > 0 ? `${h}시간 ${m}분` : `${m}분`;
}

/**
 * 관리자 회원 상세 — 한국어 시험·레벨테스트·교재·듣기 통합 분석.
 * 게임 학습(종류·횟수·정답률·시간)은 바로 위 '학습 종합' 섹션이 이미 같은 기준으로
 * 보여주므로 중복 계산하지 않고 이 섹션에서는 다루지 않는다.
 * 실제 기록이 없는 영역은 '데이터 부족'으로 표시한다.
 */
export default function MemberJourneySection({ userId }) {
  const { data, loading, error, refetch } = useLearningJourney(userId, !!userId);

  if (loading) {
    return (
      <section className="flex items-center justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </section>
    );
  }

  if (error || !data) {
    return (
      <section>
        <h3 className="mb-3 text-sm font-bold text-slate-700">통합 학습 분석 (시험·레벨·교재·듣기)</h3>
        <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-500">
          학습 여정을 불러오지 못했습니다.
          <button onClick={refetch} className="ml-2 font-semibold text-blue-600 hover:underline">
            다시 시도
          </button>
        </div>
      </section>
    );
  }

  const { exams, examChanges, levels, textbooks, listen, activity, dataFlags, levelTest, preAssessment } = data;
  // 🛡️ 2026-12-31 — 응답이 일부 필드만 담아 와도(dataFlags 없음 · 축약 응답) 크래시하지 않게 안전 폴백 (hasLevels · YH9GqxgAjNd2Wp4UHod6)
  const flags = dataFlags || {};
  const examsSafe = Array.isArray(exams) ? exams : [];
  const examChangesSafe = Array.isArray(examChanges) ? examChanges : [];
  const levelsSafe = levels || {};
  const textbooksSafe = textbooks || { items: [], count: 0, totalActiveSeconds: 0 };
  const listenSafe = listen || { books: 0, listenedSeconds: 0, uniqueSentences: 0, lastStudiedAt: null };
  const activitySafe = activity || { lastStudiedAt: null, activeIn7Days: false, activeIn30Days: false, counts7Days: { exam: 0, level: 0, textbook: 0, listen: 0 } };

  return (
    <section className="space-y-4">
      <h3 className="text-sm font-bold text-slate-700">통합 학습 분석 (시험·레벨·교재·듣기)</h3>

      {/* 레벨테스트 */}
      <div className="rounded-lg border border-slate-100 bg-white p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Compass className="h-3.5 w-3.5" /> 레벨테스트
        </p>
        {flags.hasLevels ? (
          <>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold">
              <span className="rounded bg-slate-100 px-2 py-1 text-slate-600">
                최초 {levelsSafe.first?.label}
              </span>
              <span className="text-slate-300">→</span>
              <span className="rounded bg-blue-600 px-2 py-1 text-white">현재 {levelsSafe.latest?.label}</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              최근 진단 {fmtDate(levelsSafe.latest?.finishedAt)} · 정확도 {levelsSafe.latest?.accuracy}%
              {levelsSafe.change
                ? ` · 재진단 변화 ${levelsSafe.change.accuracyChange > 0 ? "+" : ""}${levelsSafe.change.accuracyChange}%p`
                : " · 재진단 기록 없음"}
            </p>
          </>
        ) : (
          <p className="mt-1.5 text-xs text-slate-400">레벨테스트 기록이 없습니다(데이터 부족).</p>
        )}
        {levelTest && levelTest.status !== "no_diagnostic" ? (
          <p className="mt-2 rounded bg-indigo-50 px-2 py-1.5 text-[11px] text-indigo-700">
            자동 판정:{" "}
            {levelTest.confirmed
              ? `${levelTest.confirmedLevelLabel} 확정`
              : levelTest.status === "need_more"
                ? `추가 확인 필요${levelTest.recommendedLevelLabel ? ` (우선 추천 ${levelTest.recommendedLevelLabel})` : ""}`
                : levelTest.recommendedLevelLabel
                  ? `${levelTest.recommendedLevelLabel} 확인 응시 필요`
                  : "판정 전"}
            {levelTest.nextExam
              ? ` · 추천 ${levelTest.nextExam.levelLabel} ${levelTest.nextExam.setLabel}세트`
              : ""}
          </p>
        ) : null}
      </div>

      {/* 사전 학습 경험 확인 (자기평가 — 실제 시험 점수와 구분) */}
      <div className="rounded-lg border border-slate-100 bg-white p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <ClipboardCheck className="h-3.5 w-3.5" /> 사전 학습 경험 확인 (자기평가)
        </p>
        {preAssessment?.answered ? (
          <>
            <div className="mt-1.5">
              <PreAssessmentAnswerRows preAssessment={preAssessment} />
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              최초 {fmtDate(preAssessment.firstAnsweredAt)} → 최근 {fmtDate(preAssessment.answeredAt)}
              {preAssessment.changed ? " · 변경 있음" : " · 변경 없음"}
            </p>
            <p
              className={
                preAssessment.eligible
                  ? "mt-1 text-[11px] text-slate-500"
                  : "mt-1 text-[11px] font-semibold text-amber-600"
              }
            >
              {preAssessment.eligible
                ? "레벨테스트 진행 가능 응답(한글 인지 + 기초 문장 읽기 가능)"
                : "한글 읽기 어려움 응답 — 안내 팝업 노출 대상(한글 교재 안내)"}
            </p>
          </>
        ) : (
          <p className="mt-1.5 text-xs text-slate-400">사전 확인 응답이 없습니다.</p>
        )}
      </div>

      {/* 한국어 시험 */}
      <div className="rounded-lg border border-slate-100 bg-white p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <ClipboardList className="h-3.5 w-3.5" /> 한국어 시험 ({examsSafe.length}회 · 테스트 응시 제외)
        </p>
        {flags.hasExams ? (
          <div className="mt-1.5 space-y-1.5">
            {examsSafe.slice(-5).reverse().map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate font-medium text-slate-700">{e.title}</span>
                <span className="shrink-0 text-slate-500">
                  {e.score}/{e.maxScore}점 · {e.percent}%
                </span>
                <span className="shrink-0 text-slate-400">{fmtDate(e.answeredAt)}</span>
              </div>
            ))}
            {examChangesSafe.length > 0 && (
              <div className="mt-2 space-y-1 border-t border-slate-100 pt-2">
                {examChangesSafe.map((c) => (
                  <p key={c.examId} className="text-[11px] text-slate-500">
                    {c.title}: {c.firstPercent}% → {c.latestPercent}%{" "}
                    <span className={c.change > 0 ? "font-bold text-emerald-600" : c.change < 0 ? "font-bold text-red-500" : "font-bold text-slate-500"}>
                      ({c.change > 0 ? "+" : ""}
                      {c.change}%p, {c.attempts}회 응시)
                    </span>
                  </p>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-slate-400">응시 기록이 없습니다(데이터 부족).</p>
        )}
      </div>

      {/* 교재·듣기 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-100 bg-white p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <BookOpen className="h-3.5 w-3.5" /> 교재 학습
          </p>
          {flags.hasTextbooks ? (
            <>
              <p className="mt-1 text-xs font-bold text-slate-700">
                {textbooksSafe.count}권 · {fmtDuration(textbooksSafe.totalActiveSeconds)}
              </p>
              <div className="mt-1 space-y-0.5">
                {textbooksSafe.slice(0, 4).map((t) => (
                  <p key={t.textbookId || t.slug || t.title} className="truncate text-[11px] text-slate-500">
                    {t.title} · {t.progressPercent}% · {fmtDuration(t.activeSeconds)} · {fmtDate(t.lastOpenedAt)}
                  </p>
                ))}
              </div>
            </>
          ) : (
            <p className="mt-1.5 text-xs text-slate-400">교재 학습 기록이 없습니다(데이터 부족).</p>
          )}
        </div>
        <div className="rounded-lg border border-slate-100 bg-white p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Headphones className="h-3.5 w-3.5" /> 듣고 따라 말하기
          </p>
          {flags.hasListen ? (
            <>
              <p className="mt-1 text-xs font-bold text-slate-700">
                {listenSafe.books}권 · {fmtDuration(listenSafe.listenedSeconds)} · 문장 {listenSafe.uniqueSentences}개
              </p>
              {listenSafe.lastStudiedAt && (
                <p className="mt-1 text-[11px] text-slate-500">최근 연습 {fmtDate(listenSafe.lastStudiedAt)}</p>
              )}
            </>
          ) : (
            <p className="mt-1.5 text-xs text-slate-400">듣기 학습 기록이 없습니다(데이터 부족).</p>
          )}
        </div>
      </div>

      {/* 최근 활동 */}
      <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <CalendarClock className="h-3.5 w-3.5" /> 학습 활동
        </p>
        <p className="mt-1 text-xs text-slate-700">
          최근 학습일 {fmtDate(activitySafe.lastStudiedAt)} · 최근 7일 {activitySafe.activeIn7Days ? "활동 있음" : "활동 없음"} · 최근 30일{" "}
          {activitySafe.activeIn30Days ? "활동 있음" : "활동 없음"}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          7일 기록: 시험 {activitySafe.counts7Days.exam} · 레벨 {activitySafe.counts7Days.level} · 교재 {activitySafe.counts7Days.textbook} · 듣기{" "}
          {activitySafe.counts7Days.listen}
        </p>
      </div>

      <p className="text-[11px] text-slate-400">
        게임 학습(종류·횟수·정답률·시간)은 위 '학습 종합' 섹션의 동일 기준 값을 그대로 사용합니다. 서로 다른 영역 점수를 합산한 성장률은 만들지 않습니다.
      </p>
    </section>
  );
}