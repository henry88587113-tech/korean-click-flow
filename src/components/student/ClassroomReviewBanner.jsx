import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { getClassDef, isStepDone } from "@/lib/classroom";
import { loadMyClassroom, markClassroomStep } from "@/lib/classroomService";

/**
 * 🎓 오답노트에서 "교실 3단계 복습"으로 들어왔을 때 보여 주는 띠 배너.
 *   /wrong-notebook?from=classroom&cls=beginner&week=1
 * 복습을 마치면 [✅ 복습 완료! 불 켜기] → 마이페이지 불빛길 ③번이 켜진다.
 */
export default function ClassroomReviewBanner() {
  const [searchParams] = useSearchParams();
  const from = searchParams.get("from");
  const clsParam = searchParams.get("cls") || "beginner";
  const weekParam = Math.max(1, Number(searchParams.get("week")) || 1);
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);
  const [justDone, setJustDone] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!uid || from !== "classroom") return undefined;
    (async () => {
      try {
        const res = await loadMyClassroom(uid);
        if (alive) setProgress(res.progress);
      } catch (e) {
        /* 무시 */
      }
    })();
    return () => { alive = false; };
  }, [uid, from]);

  if (from !== "classroom") return null;
  const clsDef = getClassDef(clsParam);
  if (!clsDef) return null;

  const done = justDone || isStepDone(progress, clsDef.id, weekParam, 3);

  const complete = async () => {
    if (!uid || busy) return;
    setBusy(true);
    try {
      await markClassroomStep({ uid, cls: clsDef.id, week: weekParam, step: 3, extra: { auto: "wrong_notebook" } });
      setJustDone(true);
    } catch (e) {
      /* 무시 */
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="classroom-review-banner"
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 to-orange-50 px-4 py-3 shadow-sm"
    >
      <p className="text-sm font-black text-amber-900">
        {t("p11.classroom.reviewBanner", { week: weekParam })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {isAuthenticated ? (
          done ? (
            <span
              data-testid="classroom-review-done"
              className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-white"
            >
              ✓ {t("p11.classroom.doneLabel")}
            </span>
          ) : (
            <button
              type="button"
              data-testid="classroom-review-done-btn"
              onClick={complete}
              disabled={busy}
              className="rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-white shadow transition hover:bg-emerald-600 disabled:opacity-60"
            >
              {t("p11.classroom.reviewDoneBtn")}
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
  );
}
