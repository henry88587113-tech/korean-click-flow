import React, { useEffect, useRef, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Check, Loader2, AlertCircle, PartyPopper } from "lucide-react";
import SiteHeader from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { base44 } from "@/api/base44Client";
import { SURVEY_STEPS, SURVEY_CLIENT_SCHEMA_VERSION } from "@/lib/surveyConfig";
import SurveyField, { isFieldFilled } from "@/components/survey/SurveyField";
import SurveySubmitErrorBanner, { classifySubmitError } from "@/components/survey/SurveySubmitErrorBanner";
import { useI18n } from "@/i18n/I18nContext";

// UI 안내 문구 — ko/en. 설문 문항/선택지(surveyConfig)는 콘텐츠 그대로 유지하고
// UI 크롬만 다국어 처리한다. 다른 언어는 en으로 fallback(기존 i18n 정책 준수).
const M = {
  ko: {
    backToGames: "게임으로",
    stepLabel: (a, b, c) => `${a} / ${b} 단계 · ${c}`,
    prev: "이전",
    next: "다음",
    submit: "설문 제출",
    submitting: "제출 중...",
    notFoundTitle: "설문을 찾을 수 없어요",
    notFoundDesc: "링크를 다시 확인해주세요.",
    home: "홈으로",
    doneTitle: "설문 참여 완료!",
    doneDesc: "소중한 의견 감사합니다. 말문클릭 개선에 큰 도움이 돼요.",
    backToGameBtn: "게임으로 돌아가기",
    alreadyTitle: "이미 참여 완료한 설문이에요",
    alreadyDesc: "동일 설문은 한 번만 참여할 수 있습니다.",
    toGames: "게임으로",
    ineligibleTitle: "아직 참여 대상이 아니에요",
    ineligibleDesc: (n) => `게임을 ${n}회 이상 이용한 기존 학습자만 참여할 수 있어요.`,
    currentCount: (n) => `현재 이용 횟수: ${n}회`,
    goPlay: "게임하러 가기",
  },
  en: {
    backToGames: "Back to games",
    stepLabel: (a, b, c) => `Step ${a} of ${b} · ${c}`,
    prev: "Back",
    next: "Next",
    submit: "Submit survey",
    submitting: "Submitting...",
    notFoundTitle: "Survey not found",
    notFoundDesc: "Please check the link and try again.",
    home: "Home",
    doneTitle: "Survey complete!",
    doneDesc: "Thank you for your feedback. It helps us improve MalmoonClick.",
    backToGameBtn: "Back to games",
    alreadyTitle: "You already completed this survey",
    alreadyDesc: "Each survey can only be submitted once.",
    toGames: "Games",
    ineligibleTitle: "You're not eligible yet",
    ineligibleDesc: (n) => `Only learners who played at least ${n} games can participate.`,
    currentCount: (n) => `Games played so far: ${n}`,
    goPlay: "Play a game",
  },
};

// 임시저장(localStorage 백업) — 서버 autosave와 별개로 즉시 복원용
const draftStorageKey = (surveyId) => `survey_draft_v2_${surveyId}`;

function saveLocalDraft(surveyId, step, values) {
  try {
    localStorage.setItem(draftStorageKey(surveyId), JSON.stringify({ step, values, savedAt: Date.now() }));
  } catch {
    // 저장 실패가 작성 흐름을 방해하지 않는다
  }
}

function readLocalDraft(surveyId) {
  try {
    const raw = localStorage.getItem(draftStorageKey(surveyId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearLocalDraft(surveyId) {
  try {
    localStorage.removeItem(draftStorageKey(surveyId));
  } catch {
    // 무시
  }
}

// values → 제출/임시저장 answers 변환 (country는 label, code 분리 저장)
function buildAnswers(values) {
  const answers = { ...values };
  answers.country = values.__country_label || "";
  answers.country_code = values.country || "";
  delete answers.__country_label;
  return answers;
}

export default function SurveyPage() {
  const routeParams = useParams();
  const slug = routeParams.slug || new URLSearchParams(window.location.search).get("slug");
  const { lang } = useI18n();
  const t = lang === "ko" ? M.ko : M.en;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [survey, setSurvey] = useState(null);
  const [gameCount, setGameCount] = useState(0);
  const [eligible, setEligible] = useState(false);
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);

  const [stepIndex, setStepIndex] = useState(0);
  const [values, setValues] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  // 제출 실패 상태 — 실패를 절대 조용히 무시하지 않는다. { category, fieldName }
  const [submitError, setSubmitError] = useState(null);

  // 렌더와 무관한 최신값 참조(autosave/제출 시 stale state 방지)
  const valuesRef = useRef({});
  const stepRef = useRef(0);
  const surveyRef = useRef(null);
  const autosaveTimerRef = useRef(null);

  useEffect(() => { valuesRef.current = values; }, [values]);
  useEffect(() => { stepRef.current = stepIndex; }, [stepIndex]);
  useEffect(() => { surveyRef.current = survey; }, [survey]);
  // 언마운트 시 예약된 autosave 타이머 정리
  useEffect(() => () => { if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current); }, []);

  // 최소 추적 이벤트 — 개인정보/실제 답변 내용은 넣지 않는다.
  // analytics 오류가 절대 설문 흐름을 방해하지 않도록 try/catch로 감싼다.
  const trackSurveyEvent = (eventName, extra = {}) => {
    try {
      base44.analytics.track({
        eventName,
        properties: { survey_id: surveyRef.current?.id || "", ...extra },
      });
    } catch {
      // 추적 실패가 제출 흐름을 방해하지 않도록 한다
    }
  };

  // 서버 임시저장(autosave) — 단일 in_progress 유지. 실패해도 작성 흐름을 방해하지 않는다.
  const autosaveToServer = async (surveyId, vals) => {
    try {
      const res = await base44.functions.invoke("submitSurveyResponse", {
        action: "autosave",
        survey_id: surveyId,
        client_schema_version: SURVEY_CLIENT_SCHEMA_VERSION,
        answers: buildAnswers(vals),
      });
      return res.data?.ok === true;
    } catch {
      return false;
    }
  };

  const scheduleServerAutosave = () => {
    const surveyId = surveyRef.current?.id;
    if (!surveyId) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      autosaveToServer(surveyId, valuesRef.current);
    }, 1200);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await base44.functions.invoke("getSurveyState", { slug });
        const d = res.data;
        if (!alive) return;
        if (!d?.ok) { setError(d?.error || "load_failed"); setLoading(false); return; }
        setSurvey(d.survey);
        setGameCount(d.gameCount);
        setEligible(d.eligible);
        setAlreadyCompleted(d.alreadyCompleted);

        // 임시저장 복원 — 서버 in_progress 우선, 없으면 로컬 백업 사용.
        // 새로고침/재방문 시 기존 답변을 되살린다. 기존 completed 응답은 건드리지 않는다.
        const local = readLocalDraft(d.survey?.id);
        const serverValues = d.draft?.values && Object.keys(d.draft.values).length > 0 ? d.draft.values : null;
        const restore = serverValues || (local?.values && Object.keys(local.values).length > 0 ? local.values : null);
        if (restore) {
          valuesRef.current = restore;
          setValues(restore);
          if (Number.isInteger(local?.step) && local.step >= 0 && local.step < SURVEY_STEPS.length) {
            stepRef.current = local.step;
            setStepIndex(local.step);
          }
        }
      } catch (e) {
        if (alive) setError("load_failed");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [slug]);

  // 자격 충족 학습자가 설문 작성 화면에 진입한 시점 1회 추적
  useEffect(() => {
    if (survey && eligible && !alreadyCompleted) {
      trackSurveyEvent("survey_started");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [survey, eligible]);

  const setField = (key, val) => {
    const next = { ...valuesRef.current, [key]: val };
    valuesRef.current = next;
    setValues(next);
    setSubmitError(null);
    // 로컬 백업 즉시 + 서버 autosave 디바운스
    if (surveyRef.current?.id) {
      saveLocalDraft(surveyRef.current.id, stepRef.current, next);
      scheduleServerAutosave();
    }
  };

  const goToStep = (idx) => {
    setSubmitError(null);
    stepRef.current = idx;
    setStepIndex(idx);
    // 단계 이동 시 작성 내용 저장(로컬 + 서버 즉시)
    if (surveyRef.current?.id) {
      saveLocalDraft(surveyRef.current.id, idx, valuesRef.current);
      autosaveToServer(surveyRef.current.id, valuesRef.current);
    }
  };

  const step = SURVEY_STEPS[stepIndex];
  const stepValid = step ? step.fields.every((f) => isFieldFilled(f, values)) : true;
  const isLastStep = stepIndex === SURVEY_STEPS.length - 1;

  const handleSubmit = async () => {
    if (!survey) return;
    setSubmitError(null);
    // 전체 필수 검증(타입별) — 누락 시 해당 단계로 이동하고 화면에 안내
    for (const s of SURVEY_STEPS) {
      for (const f of s.fields) {
        if (!isFieldFilled(f, valuesRef.current)) {
          const idx = SURVEY_STEPS.indexOf(s);
          stepRef.current = idx;
          setStepIndex(idx);
          setSubmitError({ category: "missing_field", fieldName: f.label });
          trackSurveyEvent("survey_submit_attempt");
          trackSurveyEvent("survey_submit_failed", { error_code: "missing_field" });
          return;
        }
      }
    }
    setSubmitting(true);
    trackSurveyEvent("survey_submit_attempt");
    try {
      const res = await base44.functions.invoke("submitSurveyResponse", {
        survey_id: survey.id,
        client_schema_version: SURVEY_CLIENT_SCHEMA_VERSION,
        answers: buildAnswers(valuesRef.current),
      });
      const d = res.data;
      if (d?.ok === true) {
        // 서버가 DB 재조회로 저장(status=completed, completed_at)을 확인한 뒤에만
        // ok를 반환하므로 이 시점에 완료 화면을 띄운다.
        trackSurveyEvent("survey_submit_success");
        clearLocalDraft(survey.id);
        if (d.already_completed) {
          setAlreadyCompleted(true);
        } else {
          setDone(true);
        }
      } else {
        const errCode = d?.error || "submit_failed";
        if (errCode === "already_completed") {
          setAlreadyCompleted(true);
        } else {
          // 실패 상태를 화면에 표시 — 값을 초기화하지 않는다
          setSubmitError({ category: classifySubmitError(errCode), fieldName: d?.field ? String(d.field) : null });
          trackSurveyEvent("survey_submit_failed", { error_code: errCode });
        }
      }
    } catch (e) {
      const errStr = String(e?.message || e?.error || e || "");
      if (errStr.includes("already_completed")) {
        setAlreadyCompleted(true);
      } else {
        setSubmitError({ category: classifySubmitError("", errStr), fieldName: null });
        trackSurveyEvent("survey_submit_failed", { error_code: "network_or_server_error" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader />
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      </div>
    );
  }

  if (error === "survey_not_found" || (!survey && error)) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader />
        <div className="mx-auto max-w-md px-4 py-20 text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-slate-400" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t.notFoundTitle}</h1>
          <p className="mt-2 text-sm text-slate-500">{t.notFoundDesc}</p>
          <Link to="/"><Button variant="outline" className="mt-6">{t.home}</Button></Link>
        </div>
      </div>
    );
  }

  if (!survey) return null;

  if (done) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader />
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
            <PartyPopper className="h-8 w-8 text-emerald-600" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t.doneTitle}</h1>
          <p className="mt-2 text-sm text-slate-500">{t.doneDesc}</p>
          <Link to="/games"><Button className="mt-6">{t.backToGameBtn}</Button></Link>
        </div>
      </div>
    );
  }

  if (alreadyCompleted) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader />
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <Check className="mx-auto h-12 w-12 text-emerald-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t.alreadyTitle}</h1>
          <p className="mt-2 text-sm text-slate-500">{t.alreadyDesc}</p>
          <Link to="/games"><Button variant="outline" className="mt-6">{t.toGames}</Button></Link>
        </div>
      </div>
    );
  }

  if (!eligible) {
    const minCount = survey.target_min_game_count || 3;
    return (
      <div className="min-h-screen bg-slate-50">
        <SiteHeader />
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-4 text-xl font-bold text-slate-800">{t.ineligibleTitle}</h1>
          <p className="mt-2 text-sm text-slate-500">
            {t.ineligibleDesc(minCount)}
            <br />{t.currentCount(gameCount)}
          </p>
          <Link to="/games"><Button variant="outline" className="mt-6">{t.goPlay}</Button></Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <div className="mx-auto max-w-2xl px-4 py-8">
        <Link to="/games" className="inline-flex items-center text-sm text-slate-500 hover:text-slate-700">
          <ArrowLeft className="mr-1 h-4 w-4" /> {t.backToGames}
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-slate-800">{survey.title}</h1>
        {survey.description && <p className="mt-1 text-sm text-slate-500">{survey.description}</p>}

        {/* 제출 실패 안내 — 실패를 절대 조용히 무시하지 않는다 */}
        {submitError && (
          <SurveySubmitErrorBanner category={submitError.category} fieldName={submitError.fieldName} />
        )}

        {/* 진행 표시 */}
        <div className="mt-5 flex items-center gap-1.5">
          {SURVEY_STEPS.map((s, i) => (
            <div
              key={s.id}
              className={`h-1.5 flex-1 rounded-full transition ${i <= stepIndex ? "bg-blue-600" : "bg-slate-200"}`}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-400">
          {t.stepLabel(stepIndex + 1, SURVEY_STEPS.length, step.title)}
        </p>

        {/* 단계 카드 */}
        <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
          <h2 className="text-lg font-bold text-slate-800">{step.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{step.subtitle}</p>

          <div className="mt-5 space-y-6">
            {step.fields.map((f) => (
              <SurveyField key={f.key} field={f} values={values} onChange={setField} />
            ))}
          </div>

          <div className="mt-7 flex gap-2">
            {stepIndex > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => goToStep(stepIndex - 1)}
                className="rounded-xl"
              >
                <ArrowLeft className="mr-1 h-4 w-4" /> {t.prev}
              </Button>
            )}
            {!isLastStep ? (
              <Button
                type="button"
                disabled={!stepValid}
                onClick={() => goToStep(stepIndex + 1)}
                className="ml-auto rounded-xl bg-blue-600 hover:bg-blue-700"
              >
                {t.next} <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            ) : (
              <Button
                type="button"
                disabled={!stepValid || submitting}
                onClick={handleSubmit}
                className="ml-auto rounded-xl bg-blue-600 hover:bg-blue-700"
              >
                {submitting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Check className="mr-1 h-4 w-4" />}
                {submitting ? t.submitting : t.submit}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}