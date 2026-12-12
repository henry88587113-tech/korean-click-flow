import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import ExamCard from "@/components/exams/ExamCard";
import { listExamsForLibrary, listMyExamAttempts, getExamCovers } from "@/services/examService";
import { getExamReviewSummaries } from "@/services/examCommunityService";
import { EXAM_COVER_RATIO_CLASS } from "@/components/exams/ExamCover";
import ExamsFilterBar from "@/components/exams/ExamsFilterBar";
import {
  DIFFICULTY_FILTER_OPTIONS,
  matchesDifficulty,
} from "@/components/exams/examDifficulty";

// 한국어 시험 목록 (/korean-exams)
// - 일반 학습자에게는 공개(published) 시험만 노출한다.
// - 관리자는 비공개 시험까지 확인하고 기존 '테스트 응시'로 응시 화면에 진입할 수 있다.
function pickLatestAttempts(attempts) {
  const map = new Map();
  attempts.forEach((a) => {
    const prev = map.get(a.exam_id);
    if (!prev) map.set(a.exam_id, a);
    else if (new Date(a.created_date) > new Date(prev.created_date)) map.set(a.exam_id, a);
  });
  return map;
}

export default function KoreanExamsPage() {
  const [exams, setExams] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [attemptMap, setAttemptMap] = useState(new Map());
  const [coverMap, setCoverMap] = useState(new Map());
  const [summaryMap, setSummaryMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("all");

  // 검색어(시험명·회차)와 난이도 필터를 동시에 적용한다.
  const filteredExams = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exams.filter((exam) => {
      if (!matchesDifficulty(exam, level)) return false;
      if (!q) return true;
      return [exam.title, exam.round_label, exam.exam_type]
        .map((v) => String(v || "").toLowerCase())
        .some((v) => v.includes(q));
    });
  }, [exams, query, level]);

  // 해당 난이도 시험이 아예 없는지(고급 등) — 결과 없음 안내 문구를 구분한다.
  const levelHasNoExam =
    level !== "all" && !exams.some((exam) => matchesDifficulty(exam, level));
  const levelFilterLabel =
    DIFFICULTY_FILTER_OPTIONS.find((o) => o.value === level)?.label || "";

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        // 로그인하지 않은 경우(401)만 비회원으로 처리하고, 그 밖의 인증 오류는
        // '공개 시험이 없음'으로 감추지 않고 오류 화면으로 올린다(관리자 권한 오판 방지).
        const me = await base44.auth
          .me()
          .catch((e) => (e?.status === 401 ? null : Promise.reject(e)));
        const admin = me?.role === "admin";
        const items = await listExamsForLibrary(admin);
        let attempts = [];
        if (me?.id) attempts = await listMyExamAttempts(me.id).catch(() => []);
        if (!alive) return;
        setIsAdmin(admin);
        setExams(items);
        setAttemptMap(pickLatestAttempts(attempts));
        // 표지는 목록을 막지 않는다: 실패해도 '표지 준비 중' 상태로 카드를 그대로 보여 준다.
        getExamCovers(items.map((exam) => exam.id))
          .then((covers) => {
            if (alive) setCoverMap(covers);
          })
          .catch(() => {});
        // 카드 평균 별점·후기 수 — 실패해도 목록은 그대로 보여 준다.
        getExamReviewSummaries(items.map((exam) => exam.id))
          .then((summaries) => {
            if (alive) setSummaryMap(summaries);
          })
          .catch(() => {});
      } catch {
        if (alive) setError(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [retry]);

  let body;
  if (loading) {
    body = (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3" aria-busy="true">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className={"w-full animate-pulse bg-slate-100 " + EXAM_COVER_RATIO_CLASS} />
            <div className="space-y-2 p-5">
              <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
              <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
              <div className="h-12 animate-pulse rounded-xl bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    );
  } else if (error) {
    body = (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
        <p className="text-base font-semibold text-slate-700">시험 목록을 불러오지 못했습니다.</p>
        <Button
          variant="outline"
          onClick={() => setRetry((n) => n + 1)}
          className="mt-4 rounded-xl border-slate-200 text-slate-600"
        >
          다시 시도
        </Button>
      </div>
    );
  } else if (exams.length === 0) {
    body = (
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-10 text-center">
        <p className="text-base font-semibold text-slate-700">
          {isAdmin ? "등록된 시험이 없습니다." : "아직 공개된 시험이 없습니다."}
        </p>
        <p className="mt-2 text-sm text-slate-500">
          {isAdmin
            ? "관리자 시험 관리에서 시험을 등록하면 이 화면에 표시됩니다."
            : "시험이 준비되면 이 화면에서 바로 확인할 수 있습니다."}
        </p>
      </div>
    );
  } else if (filteredExams.length === 0) {
    body = (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
        <p className="text-base font-semibold text-slate-700">
          {levelHasNoExam
            ? `${levelFilterLabel} 난이도 시험이 아직 없습니다.`
            : "검색 결과가 없습니다."}
        </p>
        <p className="mt-2 text-sm text-slate-500">
          {levelHasNoExam
            ? "다른 난이도를 선택하거나 전체 목록에서 시험을 골라 보세요."
            : "검색어나 난이도 필터를 바꿔 다시 찾아보세요."}
        </p>
        {(query || level !== "all") && (
          <Button
            variant="outline"
            onClick={() => {
              setQuery("");
              setLevel("all");
            }}
            className="mt-4 rounded-xl border-slate-200 text-slate-600"
          >
            검색·필터 초기화
          </Button>
        )}
      </div>
    );
  } else {
    body = (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
        {filteredExams.map((exam) => (
          <ExamCard
            key={exam.id}
            exam={exam}
            latestAttempt={attemptMap.get(exam.id)}
            cover={coverMap.get(exam.id)}
            reviewSummary={summaryMap[exam.id]}
            isAdmin={isAdmin}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">한국어 시험보기</h1>
          <p className="mt-2 text-sm text-slate-600 md:text-base">
            말문클릭 한국어 시험을 선택해 실력을 확인해 보세요.
          </p>
        </div>
        {!loading && !error && exams.length > 0 ? (
          <ExamsFilterBar
            query={query}
            onQueryChange={setQuery}
            level={level}
            onLevelChange={setLevel}
            shown={filteredExams.length}
            total={exams.length}
          />
        ) : null}
        {body}
        <p className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
          {isAdmin
            ? "관리자는 비공개 시험도 확인할 수 있으며, '테스트 응시'로 실제 응시 화면을 점검할 수 있습니다."
            : "공개된 시험만 응시할 수 있으며, 제출하면 자동 채점 결과를 확인할 수 있습니다."}
        </p>
        <div className="mt-6">
          <Link to="/korean-level-test" className="text-sm font-semibold text-blue-600 hover:underline">
            나의 한국어 레벨테스트 보기 →
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}