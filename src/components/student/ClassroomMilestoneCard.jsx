import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { classroomSid } from "@/lib/classroom";
import { loadMyClassroom } from "@/lib/classroomService";
import { loadMyMilestones, saveRecruitMilestone } from "@/lib/recruit2027Service";
import {
  RECRUIT_MILESTONES,
  bucketScoresByMilestone,
  describeVideoLink,
  normalizeGrowth,
  scoreProgressionLine,
} from "@/lib/recruit2027";

const STATUS_LABEL_KEY = {
  received: "statusReceived",
  video_checked: "statusVideoChecked",
  level_tested: "statusLevelTested",
  assigned: "statusAssigned",
  on_hold: "statusOnHold",
  rejected: "statusRejected",
};

const REJECT_REASON_LABEL_KEY = {
  homework_missing: "rejectReasonHomework",
  absences_2026: "rejectReasonAbsences",
};

const PARTICIPATION_LABEL_KEY = {
  active: "participationActive",
  inactive: "participationInactive",
  new_student: "participationNew",
};

function VideoLinkButton({ url, testId, label }) {
  const info = describeVideoLink(url);
  if (!info.watchUrl) return null;
  return (
    <a
      href={info.watchUrl}
      target="_blank"
      rel="noopener noreferrer"
      data-testid={testId}
      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-black text-white shadow transition hover:bg-amber-600"
    >
      {label}
    </a>
  );
}

/**
 * 🌱 3·6·12개월 변화 기록 카드 — #/my-learning 불빛길 바로 아래
 *  0개월(입학 자기소개 영상) → 3개월 → 6개월 → 12개월
 *  · 입학 영상은 2027 모집 지원서(recruit_applications_2027)의 intro_video_url 을 그대로 보여 준다.
 *  · 3·6·12개월 칸은 영상 링크 + 한 줄 기록을 저장할 수 있다.
 *  · 각 기간의 말문 월드 시험 점수(스탬프)도 함께 보여 준다.
 */
export default function ClassroomMilestoneCard() {
  const { user, isAuthenticated } = useAuth();
  const { t } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";
  const email = user?.email || "";
  const sid = uid ? classroomSid(uid) : "";

  const [state, setState] = useState({
    loading: true,
    app: null,
    appId: "",
    introVideoUrl: "",
    growth: normalizeGrowth(null),
    stamps: [],
    enrolledMs: 0,
  });
  const [forms, setForms] = useState({ m3: { video_url: "", note: "" }, m6: { video_url: "", note: "" }, m12: { video_url: "", note: "" } });
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState("");

  const load = useCallback(async () => {
    if (!uid) {
      setState({ loading: false, app: null, appId: "", introVideoUrl: "", growth: normalizeGrowth(null), stamps: [], enrolledMs: 0 });
      return;
    }
    try {
      const [ms, clsRes] = await Promise.all([
        loadMyMilestones({ uid, email, sid }).catch(() => null),
        loadMyClassroom(uid).catch(() => null),
      ]);
      const growth = normalizeGrowth(ms?.growth);
      const app = ms?.app || null;
      const stamps = (clsRes && clsRes.stamps) || [];
      const enrolled = Date.parse((app && app.created_date) || (clsRes && clsRes.progress && clsRes.progress.created_date) || "") || 0;
      setState({
        loading: false,
        app,
        appId: ms?.appId || "",
        introVideoUrl: ms?.introVideoUrl || "",
        growth,
        stamps,
        enrolledMs: enrolled,
      });
      setForms({
        m3: { video_url: growth.m3.video_url || "", note: growth.m3.note || "" },
        m6: { video_url: growth.m6.video_url || "", note: growth.m6.note || "" },
        m12: { video_url: growth.m12.video_url || "", note: growth.m12.note || "" },
      });
    } catch (e) {
      setState((prev) => ({ ...prev, loading: false }));
    }
  }, [uid, email, sid]);

  useEffect(() => {
    load();
  }, [load]);

  if (!isAuthenticated || !uid) return null;

  const { loading, app, appId, introVideoUrl, growth, stamps, enrolledMs } = state;
  const buckets = bucketScoresByMilestone(stamps, enrolledMs);
  const progression = scoreProgressionLine(stamps);

  const bucketLine = (id) => {
    const b = buckets[id] || { count: 0 };
    if (!b.count) return null;
    return t("p11.classroom.msScores", { n: b.count, avg: b.avg, best: b.best });
  };

  const updateForm = (m, field, value) => {
    setForms((prev) => ({ ...prev, [m]: { ...prev[m], [field]: value } }));
    if (saved === m) setSaved("");
  };

  const saveMilestone = async (m) => {
    if (busy) return;
    setBusy(m);
    setSaved("");
    try {
      const f = forms[m] || { video_url: "", note: "" };
      const patch = await saveRecruitMilestone({
        uid,
        appId: appId || "",
        sid,
        milestone: m,
        videoUrl: f.video_url,
        note: f.note,
      });
      setState((prev) => ({
        ...prev,
        growth: { ...prev.growth, [m]: { ...(prev.growth[m] || {}), ...patch } },
      }));
      setForms((prev) => ({ ...prev, [m]: { video_url: patch.video_url || "", note: patch.note || "" } }));
      setSaved(m);
    } catch (e) {
      setSaved("");
    } finally {
      setBusy("");
    }
  };

  return (
    <section
      data-testid="milestone-card"
      data-loaded={loading ? "0" : "1"}
      className="overflow-hidden rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-5 shadow-sm md:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 md:text-xl">{t("p11.classroom.msTitle")}</h2>
          <p className="mt-1 max-w-2xl break-keep text-sm font-semibold text-slate-600">{t("p11.classroom.msSub")}</p>
        </div>
        {progression ? (
          <span
            data-testid="milestone-progression"
            className="rounded-full bg-white px-3 py-1.5 text-[11px] font-black text-emerald-700 ring-1 ring-emerald-200"
          >
            📈 {t("p11.classroom.msProgressLine", { first: progression.first, best: progression.best, n: progression.count })}
          </span>
        ) : null}
      </div>

      {/* 나의 2027 모집 지원 현황 — 반려 상태·사유도 부드럽고 명확하게 */}
      {app ? (
        <div
          data-testid="milestone-app-status"
          data-status={app.status || "received"}
          className="mt-4 rounded-2xl border-2 border-slate-200 bg-white px-3.5 py-3"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-black text-slate-700">{t("p12.recruit.appStatusLabel")}</span>
            <span
              data-testid="milestone-app-status-badge"
              className={
                app.status === "rejected"
                  ? "rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-black text-rose-700 ring-1 ring-rose-300"
                  : "rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-black text-blue-700 ring-1 ring-blue-200"
              }
            >
              {t(`p12.recruit.${STATUS_LABEL_KEY[app.status || "received"] || "statusReceived"}`)}
            </span>
            {app.app_code ? (
              <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">{app.app_code}</span>
            ) : null}
            {app.participation_2026 ? (
              <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-800 ring-1 ring-orange-200">
                {t(`p12.recruit.${PARTICIPATION_LABEL_KEY[app.participation_2026] || "participationActive"}`)}
              </span>
            ) : null}
          </div>
          {app.status === "rejected" ? (
            <div
              data-testid="milestone-rejected-notice"
              className="mt-2.5 rounded-xl border-2 border-rose-200 bg-rose-50 px-3 py-2.5"
            >
              <p className="text-xs font-black text-rose-800">⚠️ {t("p12.recruit.rejectedTitle")}</p>
              <p className="mt-1 break-keep text-[11.5px] font-semibold leading-relaxed text-rose-700">
                {t("p12.recruit.rejectedDesc")}
              </p>
              <p
                data-testid="milestone-rejected-reason"
                className="mt-2 rounded-lg bg-white px-2.5 py-1.5 text-[11.5px] font-black text-rose-800 ring-1 ring-rose-200"
              >
                {t("p12.recruit.rejectReasonLabel")}:{" "}
                {app.reject_reason === "custom" || !REJECT_REASON_LABEL_KEY[app.reject_reason]
                  ? app.reject_reason_text || t("p12.recruit.rejectReasonCustom")
                  : t(`p12.recruit.${REJECT_REASON_LABEL_KEY[app.reject_reason]}`)}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}

      <ol className="mt-4 grid gap-3 md:grid-cols-4">
        {RECRUIT_MILESTONES.map((m) => {
          const isIntro = m.id === "m0";
          const g = growth[m.id] || { video_url: "", note: "" };
          const form = forms[m.id] || { video_url: "", note: "" };
          const scoreLine = bucketLine(m.id);
          const hasRecord = isIntro ? !!introVideoUrl : !!(g.video_url || g.note);
          return (
            <li
              key={m.id}
              data-testid={`milestone-${m.id}`}
              data-recorded={hasRecord ? "1" : "0"}
              className={`relative flex flex-col rounded-2xl border-2 bg-white p-3.5 ${
                hasRecord ? "border-emerald-300" : "border-slate-200"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <h3 className="text-sm font-black text-slate-900">{t(m.titleKey)}</h3>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                    hasRecord ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {hasRecord ? t("p11.classroom.msRecorded") : t("p11.classroom.msUpcoming")}
                </span>
              </div>

              {isIntro ? (
                <div className="mt-2 flex flex-1 flex-col gap-2">
                  <p className="text-[11.5px] font-black text-slate-700">{t("p11.classroom.msIntroVideo")}</p>
                  {introVideoUrl ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <VideoLinkButton url={introVideoUrl} testId="milestone-m0-video" label={t("p11.classroom.msWatch")} />
                      <span className="break-all text-[10px] font-semibold text-slate-400">{describeVideoLink(introVideoUrl).watchUrl.slice(0, 42)}…</span>
                    </div>
                  ) : (
                    <>
                      <p className="break-keep text-[11.5px] font-semibold text-slate-500">{t("p11.classroom.msIntroMissing")}</p>
                      <Link
                        to="/recruit-2027"
                        data-testid="milestone-go-apply"
                        className="mt-auto rounded-xl bg-amber-500 px-3 py-2 text-center text-[11px] font-black text-white transition hover:bg-amber-600"
                      >
                        {t("p11.classroom.msGoApply")}
                      </Link>
                    </>
                  )}
                </div>
              ) : (
                <div className="mt-2 flex flex-1 flex-col gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-black text-slate-500">{t("p11.classroom.msVideoLink")}</span>
                    <input
                      type="url"
                      dir="auto"
                      data-testid={`milestone-${m.id}-url`}
                      value={form.video_url}
                      onChange={(e) => updateForm(m.id, "video_url", e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-xl border-2 border-slate-200 px-2.5 py-2 text-[12px] font-semibold outline-none focus:border-emerald-400"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-black text-slate-500">{t("p11.classroom.msNote")}</span>
                    <textarea
                      dir="auto"
                      rows={2}
                      data-testid={`milestone-${m.id}-note`}
                      value={form.note}
                      onChange={(e) => updateForm(m.id, "note", e.target.value)}
                      className="w-full resize-none rounded-xl border-2 border-slate-200 px-2.5 py-2 text-[12px] font-semibold outline-none focus:border-emerald-400"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`milestone-${m.id}-save`}
                      onClick={() => saveMilestone(m.id)}
                      disabled={busy === m.id}
                      className="rounded-xl bg-emerald-500 px-3 py-2 text-[11px] font-black text-white shadow transition hover:bg-emerald-600 disabled:opacity-60"
                    >
                      {t("p11.classroom.msSave")}
                    </button>
                    {g.video_url ? (
                      <VideoLinkButton url={g.video_url} testId={`milestone-${m.id}-view`} label={t("p11.classroom.msWatch")} />
                    ) : null}
                    {saved === m.id ? (
                      <span data-testid={`milestone-${m.id}-saved`} className="text-[11px] font-black text-emerald-700">
                        {t("p11.classroom.msSaved")}
                      </span>
                    ) : null}
                  </div>
                  {g.note ? (
                    <p className="break-keep rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] font-semibold text-slate-600" data-testid={`milestone-${m.id}-note-view`}>
                      📝 {g.note}
                    </p>
                  ) : null}
                </div>
              )}

              <div className="mt-3 border-t border-slate-100 pt-2" data-testid={`milestone-scores-${m.id}`}>
                {scoreLine ? (
                  <p className="text-[10.5px] font-black text-emerald-700">{scoreLine}</p>
                ) : (
                  <p className="text-[10.5px] font-semibold text-slate-400">{t("p11.classroom.msNoScores")}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
