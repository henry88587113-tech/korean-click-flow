import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  computeWrongAnswerGate,
  countReviewedWrongItems,
  countUnreviewedWrongItems,
  getClassDef,
  isStepDone,
  latestStampFor,
  readClassroomReviewEvidence,
  saveClassroomReviewEvidence,
  stepOf,
} from "@/lib/classroom";
import { loadMyClassroom, markClassroomStep } from "@/lib/classroomService";
import { loadWrongNotebook, toPracticeRecords } from "@/lib/wrongAnswerNotebook";
import { getReviewCard } from "@/lib/fsrsReview";
import WrongAnswerPractice from "@/components/games/WrongAnswerPractice";

/**
 * 🎓 오답노트에서 "교실 3단계 복습"으로 들어왔을 때 보여 주는 띠 배너.
 *   /wrong-notebook?from=classroom&cls=beginner&week=1&need=2
 *
 * ③ 강제 오답 잠금
 *  - ② 말문 월드 시험에서 틀린 수(need)만큼 오답을 실제로 다시 풀어야(FSRS 복습 평가가 찍혀야)
 *    [✅ 복습 완료! 불 켜기] 가 열리고, ③ 불빛이 켜진다.
 *  - 다른 기기라 오답 기록이 없으면 "오답노트에서 직접 확인했어요" 체크로 확인을 남긴다.
 */
export default function ClassroomReviewBanner() {
  const [searchParams] = useSearchParams();
  const from = searchParams.get("from");
  const clsParam = searchParams.get("cls") || "beginner";
  const weekParam = Math.max(1, Number(searchParams.get("week")) || 1);
  const needParam = Math.max(0, Number(searchParams.get("need")) || 0);
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";
  const clsDef = getClassDef(clsParam);

  const [progress, setProgress] = useState(null);
  const [stamps, setStamps] = useState([]);
  const [relevantItems, setRelevantItems] = useState([]);
  const [evidence, setEvidence] = useState(null);
  const [busy, setBusy] = useState(false);
  const [justDone, setJustDone] = useState(false);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [manualConfirm, setManualConfirm] = useState(false);

  const refreshLocal = useCallback(
    (resProgress, resStamps, ev) => {
      if (!clsDef) return;
      let items = [];
      try {
        items = loadWrongNotebook();
      } catch (e) {
        items = [];
      }
      const step2Node = stepOf(resProgress, clsDef.id, weekParam, 2);
      const stamp = latestStampFor(resStamps || [], clsDef.id, weekParam);
      const sinceIso = (step2Node && step2Node.at) || (stamp && stamp.completed_at) || "";
      const since = Date.parse(sinceIso || "") || 0;
      const relevant = since
        ? items.filter((it) => {
            const saved = Date.parse(it.savedAt || it.saved_at || "") || 0;
            return !saved || saved >= since;
          })
        : items;
      setRelevantItems(relevant);
      const evNow = ev !== undefined ? ev : readClassroomReviewEvidence(clsDef.id, weekParam);
      setEvidence(evNow);
    },
    [clsDef, weekParam]
  );

  useEffect(() => {
    let alive = true;
    if (!uid || from !== "classroom" || !clsDef) return undefined;
    (async () => {
      try {
        const res = await loadMyClassroom(uid);
        if (!alive) return;
        setProgress(res.progress);
        setStamps(res.stamps || []);
        refreshLocal(res.progress, res.stamps || []);
      } catch (e) {
        /* 무시 */
      }
    })();
    return () => {
      alive = false;
    };
  }, [uid, from, clsDef, refreshLocal]);

  const need = useMemo(() => {
    if (!clsDef) return 0;
    const step2Node = stepOf(progress, clsDef.id, weekParam, 2);
    const stamp = latestStampFor(stamps, clsDef.id, weekParam);
    const stampWrong = Number((step2Node && step2Node.wrong_count) ?? (stamp && stamp.wrong_count) ?? 0);
    return Math.max(Number(needParam) || 0, stampWrong || 0);
  }, [progress, stamps, clsDef, weekParam, needParam]);

  const localUnreviewed = useMemo(() => countUnreviewedWrongItems(relevantItems, getReviewCard), [relevantItems]);
  const localReviewed = useMemo(() => countReviewedWrongItems(relevantItems, getReviewCard), [relevantItems]);
  const reviewedCount = Math.max(Number(evidence?.reviewed || 0), localReviewed, manualConfirm ? need : 0);
  const gate = computeWrongAnswerGate({ stampWrong: need, localWrong: localUnreviewed, reviewed: reviewedCount });

  if (from !== "classroom") return null;
  if (!clsDef) return null;

  const done = justDone || isStepDone(progress, clsDef.id, weekParam, 3);
  const practiceRecords = toPracticeRecords(relevantItems);

  const completeReview = async () => {
    if (!uid || busy || !gate.resolved) return;
    setBusy(true);
    try {
      saveClassroomReviewEvidence(clsDef.id, weekParam, { reviewed: Math.max(gate.need, reviewedCount), need: gate.need, cls: clsDef.id, week: weekParam });
      await markClassroomStep({
        uid,
        cls: clsDef.id,
        week: weekParam,
        step: 3,
        extra: { auto: "wrong_notebook", wrong_count: gate.need, reviewed: Math.max(gate.need, reviewedCount) },
      });
      setJustDone(true);
    } catch (e) {
      /* 무시 */
    } finally {
      setBusy(false);
    }
  };

  const handlePracticeClose = () => {
    setPracticeOpen(false);
    refreshLocal(progress, stamps);
  };

  return (
    <div
      data-testid="classroom-review-banner"
      data-required={need}
      data-reviewed={Math.min(reviewedCount, Math.max(need, reviewedCount))}
      data-resolved={gate.resolved ? "1" : "0"}
      className={`mb-5 flex flex-col gap-3 rounded-2xl border-2 px-4 py-3 shadow-sm ${
        gate.resolved ? "border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50" : "border-rose-300 bg-gradient-to-r from-rose-50 to-amber-50"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-black text-amber-900">
            {t("p11.classroom.reviewBanner", { week: weekParam })}
            {need > 0 ? (
              <span className="ml-2 rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-black text-white" data-testid="classroom-review-required">
                🔒 {t("p11.classroom.wrongForceLock", { n: need })}
              </span>
            ) : null}
          </p>
          {need > 0 ? (
            <p className="mt-1 break-keep text-xs font-bold text-slate-600" data-testid="classroom-review-progress">
              {gate.resolved
                ? `✓ ${t("p11.classroom.wrongReviewed", { done: need, need })}`
                : `${t("p11.classroom.wrongForceSub", { n: need })} · ${t("p11.classroom.wrongReviewed", { done: Math.min(reviewedCount, need), need })}`}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isAuthenticated ? (
            done ? (
              <span
                data-testid="classroom-review-done"
                className="rounded-xl bg-slate-500 px-3 py-2 text-xs font-black text-white"
              >
                ✓ {t("p11.classroom.doneLabel")}
              </span>
            ) : (
              <button
                type="button"
                data-testid="classroom-review-done-btn"
                data-gate={gate.resolved ? "open" : "locked"}
                onClick={completeReview}
                disabled={busy || !gate.resolved}
                className={`rounded-xl px-3 py-2 text-xs font-black shadow transition ${
                  gate.resolved
                    ? "bg-amber-500 text-white hover:bg-amber-600 disabled:opacity-60"
                    : "cursor-not-allowed bg-slate-300 text-slate-500"
                }`}
              >
                {gate.resolved ? t("p11.classroom.reviewDoneBtn") : `🔒 ${t("p11.classroom.wrongLockedBtn").replace(/^🔒\s*/, "")}`}
              </button>
            )
          ) : null}
          <Link
            to="/my-learning"
            data-testid="classroom-review-back"
            className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-black text-amber-800 transition hover:bg-amber-50"
          >
            {t("p11.classroom.reviewBack")}
          </Link>
        </div>
      </div>

      {/* 오답 다시 풀기 — 실제로 풀어야(FSRS 복습 평가) 해결 수가 올라간다 */}
      {isAuthenticated && !done && !gate.resolved ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-white/80 px-3 py-2.5">
          {relevantItems.length > 0 ? (
            <>
              <button
                type="button"
                data-testid="classroom-review-start"
                onClick={() => setPracticeOpen(true)}
                className="rounded-xl bg-rose-500 px-3 py-2 text-xs font-black text-white shadow transition hover:bg-rose-600"
              >
                🔁 {t("p11.classroom.reviewPracticeBtn", { n: relevantItems.length })}
              </button>
              <span className="text-[11px] font-bold text-slate-500">
                {t("p11.classroom.reviewPracticeHint", { need })}
              </span>
            </>
          ) : (
            <>
              <span className="text-[11px] font-bold text-slate-600">{t("p11.classroom.reviewNoLocalItems")}</span>
              <button
                type="button"
                data-testid="classroom-review-manual-confirm"
                onClick={() => {
                  try {
                    const ev = saveClassroomReviewEvidence(clsDef.id, weekParam, { reviewed: need, need, cls: clsDef.id, week: weekParam, manual: true });
                    setEvidence(ev);
                  } catch (e) {
                    /* 무시 */
                  }
                  setManualConfirm(true);
                }}
                className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 transition hover:bg-rose-100"
              >
                ✓ {t("p11.classroom.reviewManualBtn", { n: need })}
              </button>
            </>
          )}
        </div>
      ) : null}

      {practiceOpen ? (
        <WrongAnswerPractice
          key={`classroom-review-${clsDef.id}-${weekParam}-${practiceOpen}`}
          records={practiceRecords}
          title={t("p11.classroom.reviewPracticeTitle", { n: relevantItems.length })}
          autoOpen
          hideTrigger
          showNotebook={false}
          onClose={handlePracticeClose}
        />
      ) : null}
    </div>
  );
}
