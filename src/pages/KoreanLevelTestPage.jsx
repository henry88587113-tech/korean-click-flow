import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { base44 } from "@/api/base44Client";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Info, Loader2, Lock, PlayCircle } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { listLevelTestExams, listMyLevelTestAttempts } from "@/services/examService";
import { LEVEL_TEST_CODE_OPTIONS, levelTestLabel } from "@/components/exams/examLabels";
import LevelTestRecommendationCard from "@/components/level-test/LevelTestRecommendationCard";
import LevelTestPreAssessment from "@/components/level-test/LevelTestPreAssessment";
import LevelTestNotReadyDialog from "@/components/level-test/LevelTestNotReadyDialog";
import { loadMyPreAssessment } from "@/services/levelTestPreAssessmentService";
import { needsHangulGuide } from "@/lib/levelTestPreAssessment";

// 나의 한국어 레벨테스트 (/korean-level-test)
// 운영 방식은 기존 한국어 시험보기와 완전히 동일하다:
//   관리자가 웹진 URL + 정답 CSV를 등록 → 학생이 웹진 문제지를 보며 답안 선택 → 서버 채점.
// 즉 여기서는 '레벨테스트 세트 목록'만 보여 주고, 응시·채점·결과는 기존 시험 화면을 재사용한다.
const SLOTS = [
  { code: "diagnostic", setLabel: "" },
  ...["absolute_beginner", "beginner", "intermediate", "advanced"].flatMap((code) => [
    { code, setLabel: "A" },
    { code, setLabel: "B" },
  ]),
];

function slotKey(code, setLabel) {
  return `${code}|${setLabel || ""}`;
}

function fmtDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
}

// 사전 확인에서 '한글 읽기 어려움' 응답을 받았을 때 이동할 한글 교재 경로.
// 이미 등록된 교재를 찾아 쓰기만 하고, 교재를 새로 만들지 않는다.
async function findHangulTextbookPath() {
  try {
    const page = await base44.entities.Textbook.filter(
      { is_published: true },
      { sort: "sort_order", limit: 100 }
    );
    const items = Array.isArray(page) ? page : page.items || [];
    const book = items.find((t) => /한글|알파벳|hangul|alphabet/i.test(`${t.title} ${t.slug}`));
    return book?.slug ? `/textbooks/${book.slug}/read` : "/textbooks";
  } catch {
    return "/textbooks";
  }
}

export default function KoreanLevelTestPage() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [me, setMe] = useState(null);
  const [exams, setExams] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  // 사전 학습 경험 확인(자기평가) — 응답이 있으면 재사용하고 '답변 수정'만 제공한다.
  const [preAssessment, setPreAssessment] = useState(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [startNotice, setStartNotice] = useState("");
  const [hangulPath, setHangulPath] = useState("");
  const [savedJustNow, setSavedJustNow] = useState(false);
  const guideRef = useRef(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError(false);
      try {
        const currentUser = await base44.auth
          .me()
          .catch((e) => (e?.status === 401 ? null : Promise.reject(e)));
        const [items, myAttempts, pre] = await Promise.all([
          listLevelTestExams(),
          currentUser?.id ? listMyLevelTestAttempts(currentUser.id).catch(() => []) : Promise.resolve([]),
          currentUser?.id ? loadMyPreAssessment(currentUser).catch(() => null) : Promise.resolve(null),
        ]);
        if (!alive) return;
        setMe(currentUser);
        setExams(items);
        setAttempts(myAttempts);
        if (pre) setPreAssessment(pre);
        // 재방문(응답 재사용) 시에도 한글 교재로 바로 이동할 수 있도록 기존 교재 경로를 미리 확인한다.
        if (pre?.answered && !pre.eligible) {
          const path = await findHangulTextbookPath();
          if (alive) setHangulPath(path);
        }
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

  const examBySlot = new Map();
  for (const exam of exams) {
    examBySlot.set(slotKey(exam.level_code, exam.set_label), exam);
  }

  const attemptsByExam = new Map();
  for (const a of [...attempts].sort((x, y) => new Date(x.graded_at || x.created_date) - new Date(y.graded_at || y.created_date))) {
    if (!attemptsByExam.has(a.exam_id)) attemptsByExam.set(a.exam_id, []);
    attemptsByExam.get(a.exam_id).push(a);
  }

  const diagnosticExam = examBySlot.get(slotKey("diagnostic", ""));
  const diagnosticReady = !!diagnosticExam && diagnosticExam.status === "published";
  const diagnosticAttempts = diagnosticExam ? attemptsByExam.get(diagnosticExam.id) || [] : [];
  const firstDiagnostic = diagnosticAttempts[0] || null;
  const latestDiagnostic = diagnosticAttempts[diagnosticAttempts.length - 1] || null;
  const diagnosticChange =
    firstDiagnostic && latestDiagnostic && firstDiagnostic.id !== latestDiagnostic.id
      ? Math.round((latestDiagnostic.score_percent - firstDiagnostic.score_percent) * 10) / 10
      : null;

  const registeredCount = SLOTS.filter((s) => examBySlot.get(slotKey(s.code, s.setLabel))).length;

  // 한글 교재는 이미 등록된 교재만 찾아 이동한다(신규 교재 생성 없음).
  async function resolveHangulPath() {
    if (hangulPath) return hangulPath;
    const path = await findHangulTextbookPath();
    setHangulPath(path);
    return path;
  }

  // 사전 응답이 저장되어야 레벨테스트를 시작할 수 있다.
  const canStart = !!me && !!preAssessment?.answered;

  // 사전 문항을 저장한 직후 공통 진단 시험지가 아직 없더라도 절대 지정/멈춤 없이
  // 완료 안내 카드로 바로 이어지도록 스크롤한다.
  useEffect(() => {
    if (!savedJustNow) return;
    if (!preAssessment?.answered || diagnosticReady) return;
    try {
      guideRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (e) {
      /* ignore */
    }
  }, [savedJustNow, preAssessment, diagnosticReady]);

  // 저장 직후에는 팝업을 자동으로 열지 않는다.
  // 한글 인지 + 문장 읽기 가능(yes/yes) 응답만 기존처럼 공통 진단으로 바로 진행한다.
  async function handlePreSaved(next) {
    setPreAssessment(next);
    setStartNotice("");
    if (next?.eligible && diagnosticReady) {
      navigate(`/korean-exams/${diagnosticExam.id}`);
      return;
    }
    if (!diagnosticReady) setSavedJustNow(true);
  }

  // '레벨테스트 시작하기' — 한글을 전혀 모르거나 읽을 수 없다고 답한 경우에만 안내 팝업을 띄운다.
  async function handleStartLevelTest() {
    setStartNotice("");
    if (!canStart) return;
    if (needsHangulGuide(preAssessment?.latest)) {
      await resolveHangulPath();
      setNoticeOpen(true);
      return;
    }
    if (diagnosticReady) {
      navigate(`/korean-exams/${diagnosticExam.id}`);
      return;
    }
    setSavedJustNow(true);
    setStartNotice("공통 진단 세트가 아직 등록되지 않았습니다. 아래 안내 카드에서 2027 모집 신청이나 교실 체험으로 바로 이동할 수 있어요.");
  }

  function handleStudyTextbook() {
    setNoticeOpen(false);
    navigate(hangulPath || "/textbooks");
  }

  function handleContinueTest() {
    setNoticeOpen(false);
    if (diagnosticReady) navigate(`/korean-exams/${diagnosticExam.id}`);
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <h1 className="text-2xl font-bold text-slate-800 md:text-3xl">나의 한국어 레벨테스트</h1>
        <p className="mt-2 text-sm text-slate-600 md:text-base">
          웹진 문제지를 보면서 답을 고르면 서버가 자동 채점합니다. 결과는 최초·최근 진단 비교와 추천 교재에 사용됩니다.
        </p>
        {/* 📝 2027 입학 레벨테스트(Pre · 30문항 · KC2027-STD-V1) 새 화면 안내 — 기존 진단 세트 흐름은 그대로 */}
        <Link
          to="/kc2027-level-test"
          data-testid="legacy-to-kc2027-leveltest"
          className="mt-3 block rounded-2xl border-2 border-indigo-200 bg-indigo-50 px-4 py-3 text-sm font-black text-indigo-800 transition hover:border-indigo-400 hover:bg-indigo-100"
        >
          {t("p26.levelTest.legacyBanner")}
        </Link>

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-blue-500" />
          </div>
        ) : error ? (
          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-base font-semibold text-slate-700">레벨테스트 정보를 불러오지 못했습니다.</p>
            <button
              onClick={() => setRetry((n) => n + 1)}
              className="mt-4 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              다시 시도
            </button>
          </div>
        ) : (
          <>
            {/* 레벨테스트 시작 전 사전 학습 경험 확인(자기평가 4문항) — 응답이 있으면 재사용 */}
            {me ? (
              <LevelTestPreAssessment
                preAssessment={preAssessment}
                hangulTextbookPath={hangulPath || "/textbooks"}
                onSaved={handlePreSaved}
              />
            ) : null}

            {/* 저장 직후 공통 진단 시험지가 없어도 절대 멈추지 않는 완료·안내 카드 (10개국어) */}
            {preAssessment?.answered && !diagnosticReady ? (
              <div
                ref={guideRef}
                role="status"
                data-testid="level-test-saved-guide"
                className="mt-4 rounded-2xl border-2 border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-sky-50 p-5 shadow-sm"
              >
                <p className="flex items-start gap-2 break-keep text-sm font-black leading-relaxed text-emerald-900">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  <span>{t("p12.recruit.levelSavedGuide")}</span>
                </p>
                <div className="mt-3.5 flex flex-col gap-2 sm:flex-row">
                  <Link
                    to="/recruit-2027"
                    data-testid="level-test-go-recruit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-black text-white shadow-sm transition hover:bg-emerald-700"
                  >
                    {t("p12.recruit.levelGoRecruit")}
                  </Link>
                  <Link
                    to="/classroom"
                    data-testid="level-test-go-classroom"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-sky-300 bg-white px-4 py-2.5 text-sm font-black text-sky-800 transition hover:bg-sky-50"
                  >
                    {t("p12.recruit.levelGoClassroom")}
                  </Link>
                </div>
              </div>
            ) : null}

            {/* 공통 진단 요약 — 최초/최근 비교 */}
            <div className="mt-6 rounded-2xl border border-blue-200 bg-blue-50 p-5">
              <div className="flex items-start gap-3">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-500" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-blue-800">공통 진단 결과</p>
                  {diagnosticAttempts.length > 0 ? (
                    <p className="mt-1 break-keep text-sm text-blue-700">
                      최초 진단 {Math.round(firstDiagnostic.score_percent)}점 ({fmtDate(firstDiagnostic.graded_at)})
                      {diagnosticChange !== null ? (
                        <>
                          {" "}→ 최근 진단 {Math.round(latestDiagnostic.score_percent)}점{" "}
                          <span className={diagnosticChange >= 0 ? "font-bold text-emerald-700" : "font-bold text-red-600"}>
                            ({diagnosticChange > 0 ? "+" : ""}
                            {diagnosticChange}점)
                          </span>
                        </>
                      ) : (
                        " · 재진단 기록은 아직 없습니다."
                      )}
                    </p>
                  ) : (
                    <p className="mt-1 break-keep text-sm text-blue-700">
                      {diagnosticExam
                        ? "아직 공통 진단에 응시하지 않았습니다. 공통 진단부터 시작해 보세요."
                        : "공통 진단 세트가 아직 등록되지 않았습니다."}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-blue-600">
                    등록된 세트 {registeredCount} / {SLOTS.length} · 레벨테스트 결과로 수업이 자동 배정되지는 않습니다.
                  </p>

                  <div className="mt-3 flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={handleStartLevelTest}
                      disabled={!canStart}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                    >
                      <PlayCircle className="h-4 w-4" /> 레벨테스트 시작하기
                    </button>
                    {!me ? (
                      <p className="text-xs text-blue-600">로그인 후 사전 확인에 답하면 시작할 수 있습니다.</p>
                    ) : !preAssessment?.answered ? (
                      <p className="text-xs text-blue-600">위 사전 확인 4문항에 먼저 답해 주세요.</p>
                    ) : null}
                    {startNotice ? (
                      <p className="text-xs font-semibold text-amber-700">{startNotice}</p>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {/* 자동 레벨 판정(서버 계산 결과 표시) */}
            <LevelTestRecommendationCard />

            {/* 9세트 목록 */}
            <div className="mt-6 space-y-6">
              {LEVEL_TEST_CODE_OPTIONS.map((level) => {
                const levelSlots = SLOTS.filter((s) => s.code === level.value);
                return (
                  <section key={level.value}>
                    <h2 className="text-sm font-bold text-slate-700">{level.label}</h2>
                    <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {levelSlots.map((slot) => {
                        const exam = examBySlot.get(slotKey(slot.code, slot.setLabel));
                        const list = exam ? attemptsByExam.get(exam.id) || [] : [];
                        const latest = list[list.length - 1] || null;
                        const open = exam && exam.status === "published";
                        return (
                          <div key={slotKey(slot.code, slot.setLabel)} className="rounded-2xl border border-slate-200 bg-white p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-bold text-slate-800">
                                  {levelTestLabel(slot.code, slot.setLabel)}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  {exam
                                    ? `${exam.question_count || 0}문항 · ${exam.total_score || 0}점${
                                        exam.duration_minutes ? ` · ${exam.duration_minutes}분` : ""
                                      }`
                                    : "아직 세트가 등록되지 않았습니다."}
                                </p>
                              </div>
                              {exam ? (
                                open ? (
                                  <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-600">
                                    응시 가능
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="border-slate-200 bg-slate-100 text-slate-500">
                                    <Lock className="mr-1 h-3 w-3" /> 비공개
                                  </Badge>
                                )
                              ) : null}
                            </div>

                            {latest ? (
                              <p className="mt-2 text-xs text-slate-600">
                                최근 결과 {Math.round(latest.score_percent)}점 · 정답률{" "}
                                {latest.question_count
                                  ? Math.round((latest.correct_count / latest.question_count) * 100)
                                  : 0}
                                % · {fmtDate(latest.graded_at)}
                                {list.length > 1 ? ` · 응시 ${list.length}회` : ""}
                              </p>
                            ) : null}

                            {exam ? (
                              <Link
                                to={`/korean-exams/${exam.id}`}
                                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-700"
                              >
                                <PlayCircle className="h-3.5 w-3.5" />
                                {latest ? "다시 응시하기" : "응시하기"}
                              </Link>
                            ) : (
                              <p className="mt-3 text-xs text-slate-400">관리자가 웹진과 정답 CSV를 등록하면 열립니다.</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}

        <LevelTestNotReadyDialog
          open={noticeOpen}
          onOpenChange={setNoticeOpen}
          onClose={() => setNoticeOpen(false)}
          onStudyTextbook={handleStudyTextbook}
          onContinue={handleContinueTest}
          diagnosticRegistered={!!diagnosticExam}
        />

        <div className="mt-8 flex flex-wrap gap-4 text-sm">
          <Link to="/korean-exams" className="font-semibold text-blue-600 hover:underline">
            한국어 시험보기 →
          </Link>
          <Link to="/my-learning" className="font-semibold text-slate-500 hover:underline">
            마이페이지 학습 기록 보기
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}