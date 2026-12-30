import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import InstallAppButton from "@/components/pwa/InstallAppButton";
import RecruitLangBar from "@/components/recruit/RecruitLangBar";
import { FlagText } from "@/components/battle/FlagName";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import {
  RECRUIT_2027_VIDEO_LANGS,
  defaultRecruitVideoLang,
  getRecruitVideoUrl,
  RECRUIT_LEVEL_KEY_MAP,
  RECRUIT_LEVEL_KEYS,
  RECRUIT_PARTICIPATION_OPTIONS,
  computeRecruitCountdown,
  describeVideoLink,
  isValidEmail,
  isValidVideoUrl,
  pad2,
} from "@/lib/recruit2027";
import { loadMyRecruitApplication, submitRecruitApplication } from "@/lib/recruit2027Service";
import { syncResearchMirror } from "@/lib/kc2027ResearchService";

const DRAFT_KEY = "kcf.recruit2027.draft.v1";

const PARTICIPATION_LABEL_KEY = {
  active: "participationActive",
  inactive: "participationInactive",
  new_student: "participationNew",
};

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

function emptyForm(email = "") {
  return {
    name: "",
    email: email || "",
    contact: "",
    country: "",
    timezone: "",
    korean_level: "",
    goal: "",
    participation_2026: "",
    intro_video_url: "",
    start_confirm: false,
    push_ack: false,
  };
}

function readDraft() {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (e) {
    return null;
  }
}

function writeDraft(form) {
  try {
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(form));
  } catch (e) {
    /* ignore */
  }
}

function clearDraft() {
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch (e) {
    /* ignore */
  }
}

function RecruitVideoCard({ t, lang }) {
  // 사이트 언어가 my(미얀마어)면 미얀마어 영상, 그 밖의 언어는 영어 영상이 기본
  const [videoLang, setVideoLang] = useState(() => defaultRecruitVideoLang(lang));
  useEffect(() => {
    setVideoLang(defaultRecruitVideoLang(lang));
  }, [lang]);

  const tabs = RECRUIT_2027_VIDEO_LANGS.map((code) => {
    const url = getRecruitVideoUrl(code);
    return {
      code,
      url,
      label: code === "my" ? t("p12.recruit.videoTabMy") : t("p12.recruit.videoTabEn"),
      info: describeVideoLink(url),
    };
  });
  const active = tabs.find((tab) => tab.code === videoLang) || tabs[0];
  const info = active.info;
  const showTabs = tabs.every((tab) => !!tab.info.watchUrl);

  return (
    <section
      id="recruit-video"
      data-testid="recruit-video-slot"
      data-ready={info.watchUrl ? "1" : "0"}
      data-video-lang={active.code}
      className="mx-auto mt-8 max-w-5xl px-4"
    >
      <div className="overflow-hidden rounded-3xl border-2 border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3">
          <h2 className="text-base font-black text-slate-900 md:text-lg">{t("p12.recruit.videoTitle")}</h2>
          {!info.watchUrl ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-black text-amber-800">
              {t("p12.recruit.videoComingSoon")}
            </span>
          ) : null}
        </div>
        {showTabs ? (
          <div
            role="tablist"
            aria-label={t("p12.recruit.videoLangLabel")}
            data-testid="recruit-video-tabs"
            className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2"
          >
            {tabs.map((tab) => {
              const on = tab.code === active.code;
              return (
                <button
                  key={tab.code}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  data-testid={`recruit-video-tab-${tab.code}`}
                  data-active={on ? "1" : "0"}
                  lang={tab.code}
                  onClick={() => setVideoLang(tab.code)}
                  className={
                    on
                      ? "rounded-full bg-slate-900 px-3.5 py-1.5 text-xs font-black text-white shadow-sm transition-colors md:text-sm"
                      : "rounded-full bg-white px-3.5 py-1.5 text-xs font-black text-slate-600 ring-1 ring-slate-200 transition-colors hover:bg-slate-100 md:text-sm"
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        ) : null}
        {info.watchUrl && (info.kind === "youtube" || info.kind === "gdrive") ? (
          <div className="aspect-video w-full bg-black">
            <iframe
              key={`${active.code}-${info.embedUrl}`}
              data-testid="recruit-video-frame"
              data-video-id={info.videoId || ""}
              data-video-lang={active.code}
              src={info.embedUrl}
              title={t("p12.recruit.videoTitle")}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        ) : info.watchUrl && info.kind === "video" ? (
          <video key={active.code} data-testid="recruit-video-player" src={info.watchUrl} controls playsInline className="aspect-video w-full bg-black" />
        ) : info.watchUrl ? (
          <div className="flex flex-col items-start gap-2 p-5">
            <a
              href={info.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="recruit-video-link"
              className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-white shadow hover:bg-amber-600"
            >
              {t("p12.recruit.videoOpenLink")}
            </a>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-50 to-amber-50 px-5 py-10 text-center">
            <span className="text-4xl" aria-hidden="true">🎬</span>
            <p className="text-base font-black text-slate-800">{t("p12.recruit.videoPlaceholderTitle")}</p>
            <p className="max-w-xl break-keep text-sm font-semibold text-slate-500">{t("p12.recruit.videoPlaceholderDesc")}</p>
          </div>
        )}
        {info.watchUrl ? (
          <div className="flex justify-end border-t border-slate-100 px-4 py-1.5">
            <a
              href={active.url}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="recruit-video-youtube-link"
              className="text-[11px] font-semibold text-slate-400 underline-offset-2 transition-colors hover:text-slate-600 hover:underline"
            >
              {t("p12.recruit.videoOpenYouTube")}
            </a>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/**
 * 🎓 #/recruit-2027 — 2027년 코리언클릭 국제교육원 수업 진행 방식 변경 안내 & 학생 모집
 *  · 모집 기간 2026-12-17 ~ 2027-01-10 (KST) 실시간 카운트다운·D-day
 *  · 5단계 로드맵 + 주간 리듬 + 공식 영상 슬롯(설정 1줄 교체) + 앱 설치/푸시 안내 + 지원서
 */
export default function Recruit2027Page() {
  const { t, lang } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const uid = isAuthenticated ? user?.id || "" : "";
  const userEmail = user?.email || "";

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const cd = useMemo(() => computeRecruitCountdown(now), [now]);

  const [form, setForm] = useState(() => emptyForm(userEmail));
  const [restored, setRestored] = useState(false);
  const [gate, setGate] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(null);
  const [existing, setExisting] = useState(null);
  const [checking, setChecking] = useState(!!uid);
  const _draftLoaded = useRef(false);
  const confirmRef = useRef(null);
  const formRef = useRef(null);
  const installRef = useRef(null);

  /* 입력 내용 자동 보존 + 로그인 돌아왔을 때 복원 */
  useEffect(() => {
    if (_draftLoaded.current) return;
    _draftLoaded.current = true;
    const draft = readDraft();
    if (draft && (draft.name || draft.intro_video_url || draft.country || draft.goal || draft.contact || draft.email)) {
      setForm((prev) => ({ ...prev, ...draft, email: draft.email || prev.email }));
      setRestored(true);
    }
  }, []);

  useEffect(() => {
    if (userEmail) {
      setForm((prev) => (prev.email ? prev : { ...prev, email: userEmail }));
    }
  }, [userEmail]);

  useEffect(() => {
    if (confirmed || existing) return;
    if (form.name || form.intro_video_url || form.goal || form.contact || form.country) writeDraft(form);
  }, [form, confirmed, existing]);

  /* 이미 낸 지원서 확인 (로그인 uid 우선, 없으면 이메일) */
  useEffect(() => {
    let alive = true;
    if (!uid) {
      setChecking(false);
      return undefined;
    }
    (async () => {
      setChecking(true);
      try {
        const app = await loadMyRecruitApplication(uid, userEmail);
        if (alive) setExisting(app || null);
        // 2027 연구 미러 자가 보정 — 동의·레벨테스트를 먼저 했거나 미러가 빠졌으면 지금 한 번 맞춘다.
        if (app) syncResearchMirror({ uid, email: userEmail }).catch(() => {});
      } catch (e) {
        /* 무시 */
      } finally {
        if (alive) setChecking(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [uid, userEmail]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError("");
  };

  const scrollTo = (ref) => {
    try {
      ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      /* ignore */
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setGate(false);
    const name = form.name.trim();
    const email = form.email.trim();
    const country = form.country.trim();
    if (
      !name ||
      !email ||
      !country ||
      !form.participation_2026 ||
      !form.intro_video_url.trim() ||
      !form.start_confirm ||
      !form.push_ack
    ) {
      setError("errRequired");
      return;
    }
    if (!isValidEmail(email)) {
      setError("errEmail");
      return;
    }
    if (!isValidVideoUrl(form.intro_video_url)) {
      setError("errVideo");
      return;
    }
    setSubmitting(true);
    try {
      const app = await submitRecruitApplication({
        uid: uid || null,
        email: userEmail || email,
        form: { ...form, email },
        language: lang,
      });
      clearDraft();
      setConfirmed(app);
      // 지원서 제출 직후 — 제출 전에 저장해 둔 연구 동의·레벨테스트가 있으면 접수판에 한 번 맞춘다.
      if (uid) syncResearchMirror({ uid, email: userEmail }).catch(() => {});
      requestAnimationFrame(() => scrollTo(confirmRef));
    } catch (err) {
      const code = String((err && err.code) || "");
      if (!uid && /permission|denied/i.test(code)) {
        writeDraft(form);
        setGate(true);
      } else {
        setError("errSubmit");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const loginHref = `/login?returnTo=${encodeURIComponent("/recruit-2027")}`;
  const registerHref = `/register?returnTo=${encodeURIComponent("/recruit-2027")}`;

  const CountdownBox = ({ value, label, testId }) => (
    <span className="inline-flex min-w-[54px] flex-col items-center rounded-xl bg-white/15 px-2.5 py-1.5 backdrop-blur">
      <b className="text-lg font-black leading-none text-white md:text-xl" data-testid={testId}>{value}</b>
      <span className="mt-0.5 text-[10px] font-bold text-amber-50">{label}</span>
    </span>
  );

  const RoadmapStep = ({ n, titleKey, descKey, tagKey, children }) => (
    <li
      data-testid={`recruit-step-${n}`}
      className="relative flex gap-3 rounded-2xl border-2 border-amber-200 bg-white p-4 shadow-sm md:items-start"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-lg font-black text-white shadow">
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="break-keep text-base font-black leading-snug text-slate-900">{t(titleKey)}</h3>
        <p className="mt-1 break-keep text-sm font-semibold leading-relaxed text-slate-600">{t(descKey)}</p>
        <p className="mt-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">{t(tagKey)}</p>
        {children}
      </div>
    </li>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <main data-testid="recruit-2027-page" data-lang={lang}>
        {/* 히어로 */}
        <section className="bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 pb-10 pt-8 text-white md:pb-14 md:pt-12">
          <div className="mx-auto max-w-5xl px-4 text-center">
            {/* 🌐 언어 빠른 선택바 — 스크롤 없이 첫 화면에서 한국어 · English · မြန်မာ + 나머지 7개 언어 */}
            <RecruitLangBar />
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-[11px] font-black backdrop-blur">
              {t("p12.recruit.heroBadge")}
            </span>
            <h1 className="mx-auto mt-3 max-w-4xl break-keep text-2xl font-black leading-tight tracking-tight md:text-4xl md:leading-tight">
              {t("p12.recruit.title")}
            </h1>
            <p className="mx-auto mt-3 max-w-3xl break-keep text-sm font-semibold leading-relaxed text-amber-50 md:text-base">
              {t("p12.recruit.sub")}
            </p>

            {/* 모집 기간 + 실시간 카운트다운 */}
            <div
              data-testid="recruit-deadline-badge"
              data-closed={cd.closed ? "1" : "0"}
              className="mx-auto mt-5 flex max-w-2xl flex-col items-center gap-2 rounded-2xl bg-black/20 px-4 py-3 backdrop-blur"
            >
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-black">
                <span className="rounded-full bg-white px-3 py-1 text-orange-700">
                  ⏰ {t("p12.recruit.periodLabel")}: {t("p12.recruit.periodValue")}
                </span>
                <span
                  data-testid="recruit-dday"
                  className="rounded-full bg-rose-600 px-3 py-1 text-white shadow"
                >
                  {cd.closed ? t("p12.recruit.closed") : cd.dLabel === "D-DAY" ? t("p12.recruit.dDay") : cd.dLabel}
                </span>
              </div>
              {cd.closed ? (
                <p className="text-xs font-black text-amber-100" data-testid="recruit-countdown-closed">{t("p12.recruit.countdownClosed")}</p>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-1.5" data-testid="recruit-countdown">
                  <CountdownBox value={cd.days} label={t("p12.recruit.countdownDays")} testId="recruit-cd-days" />
                  <CountdownBox value={pad2(cd.hours)} label={t("p12.recruit.countdownHours")} testId="recruit-cd-hours" />
                  <CountdownBox value={pad2(cd.minutes)} label={t("p12.recruit.countdownMinutes")} testId="recruit-cd-minutes" />
                  <CountdownBox value={pad2(cd.seconds)} label={t("p12.recruit.countdownSeconds")} testId="recruit-cd-seconds" />
                </div>
              )}
              <p className="break-keep text-[11px] font-bold text-amber-50">{t("p12.recruit.capacityNote")}</p>
            </div>

            <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
              <button
                type="button"
                data-testid="recruit-hero-apply-cta"
                onClick={() => scrollTo(formRef)}
                className="rounded-2xl bg-white px-5 py-3 text-sm font-black text-orange-700 shadow-md transition hover:-translate-y-0.5"
              >
                {t("p12.recruit.ctaApply")}
              </button>
              <Link
                to="/kc2027-level-test"
                data-testid="recruit-hero-leveltest-cta"
                className="rounded-2xl border-2 border-white/70 px-5 py-3 text-sm font-black text-white transition hover:bg-white/10"
              >
                {t("p12.recruit.ctaLevelTest")}
              </Link>
            </div>
          </div>
        </section>

        {/* 🎤 프로그램 특징 하이라이트 — AI 0.75배속 따라 말하기 훈련 (₩0 무료 · 발음 정밀 채점 아님) */}
        <section
          id="recruit-feature-shadow"
          data-testid="recruit-feature-shadow"
          data-feature="shadow-speaking"
          className="mx-auto mt-6 max-w-5xl px-4"
        >
          <div className="rounded-3xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-white to-orange-50 p-4 shadow-sm md:p-5">
            <h2
              data-testid="recruit-feature-shadow-title"
              className="break-keep text-start text-base font-black leading-snug text-slate-900 md:text-lg"
            >
              {t("p12.recruit.featureShadowTitle")}
            </h2>
            <p
              data-testid="recruit-feature-shadow-desc"
              className="mt-1 break-keep text-start text-xs font-semibold leading-relaxed text-slate-600 md:text-sm"
            >
              {t("p12.recruit.featureShadowDesc")}
            </p>
            <p
              data-testid="recruit-feature-shadow-badge"
              className="mt-2 inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-full bg-white px-2.5 py-1 text-start text-[11px] font-black text-amber-800 ring-1 ring-amber-200"
            >
              {t("p12.recruit.featureShadowBadge")}
            </p>
          </div>
        </section>

        {/* 🏅 아무나 받지 못하는 자격증 — 희소 선별 발급 + 실력 향상 동기 부여 공지 카드 (2026-12-30 지시 · v1.1.81 · 10개 언어 p12.recruit.boost*) */}
        <section id="recruit-boost" data-testid="recruit-boost-card" className="mx-auto mt-6 max-w-5xl px-4">
          <div className="rounded-3xl border-2 border-amber-400 bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100 p-4 shadow-md md:p-5">
            <p data-testid="recruit-boost-title" className="break-keep text-start text-base font-black leading-snug text-amber-950 md:text-lg">
              {t("p12.recruit.boostTitle")}
            </p>
            <p data-testid="recruit-boost-body" className="mt-2 break-keep text-start text-xs font-semibold leading-relaxed text-amber-900 md:text-sm">
              {t("p12.recruit.boostBody")}
            </p>
            <p data-testid="recruit-boost-line" className="mt-2 break-keep rounded-2xl bg-amber-500 px-3 py-2 text-start text-xs font-black leading-relaxed text-white shadow-sm md:text-sm">
              <FlagText text={t("p12.recruit.boostLine")} />
            </p>
          </div>
        </section>

        {/* 공식 안내 영상 슬롯 */}
        <RecruitVideoCard t={t} lang={lang} />

        {/* 5단계 로드맵 */}
        <section id="recruit-roadmap" className="mx-auto mt-8 max-w-5xl px-4" data-testid="recruit-roadmap">
          <h2 className="text-xl font-black text-slate-900 md:text-2xl">{t("p12.recruit.roadmapTitle")}</h2>
          <p className="mt-1 text-sm font-semibold text-slate-600">{t("p12.recruit.roadmapSub")}</p>
          <ol className="mt-4 grid gap-3">
            <RoadmapStep n={1} titleKey="p12.recruit.step1Title" descKey="p12.recruit.step1Desc" tagKey="p12.recruit.step1Tag" />
            <RoadmapStep n={2} titleKey="p12.recruit.step2Title" descKey="p12.recruit.step2Desc" tagKey="p12.recruit.step2Tag">
              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-black">
                <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">🌱 {t("p11.classroom.classBeginner")} · Lv.1~5</span>
                <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-indigo-800">🚀 {t("p11.classroom.classIntermediate")} · Lv.6~10</span>
              </div>
            </RoadmapStep>
            <RoadmapStep n={3} titleKey="p12.recruit.step3Title" descKey="p12.recruit.step3Desc" tagKey="p12.recruit.step3Tag">
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <InstallAppButton variant="inline" label={t("p12.recruit.appInstallCta")} />
                <a href="#app-install" className="text-[11px] font-black text-amber-700 underline" onClick={(e) => { e.preventDefault(); scrollTo(installRef); }}>
                  {t("p12.recruit.confirmBtnInstall")} ↓
                </a>
              </div>
            </RoadmapStep>
            <RoadmapStep n={4} titleKey="p12.recruit.step4Title" descKey="p12.recruit.step4Desc" tagKey="p12.recruit.step4Tag">
              <div className="mt-2 grid gap-1.5 text-[11.5px] font-black sm:grid-cols-4" data-testid="recruit-weekly-strip">
                <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-amber-800 ring-1 ring-amber-200">{t("p12.recruit.weeklyMon")}</span>
                <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-amber-800 ring-1 ring-amber-200">{t("p12.recruit.weeklyWed")}</span>
                <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-amber-800 ring-1 ring-amber-200">{t("p12.recruit.weeklyFri")}</span>
                <span className="rounded-xl bg-indigo-50 px-2.5 py-1.5 text-indigo-800 ring-1 ring-indigo-200">{t("p12.recruit.weeklyThu")}</span>
              </div>
            </RoadmapStep>
            <RoadmapStep n={5} titleKey="p12.recruit.step5Title" descKey="p12.recruit.step5Desc" tagKey="p12.recruit.step5Tag" />
          </ol>

          {/* 한 주 수업 리듬 */}
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4" data-testid="recruit-weekly-rhythm">
            <h3 className="text-sm font-black text-slate-800">{t("p12.recruit.weeklyTitle")}</h3>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px] font-black">
              <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-amber-800 ring-1 ring-amber-200">{t("p12.recruit.weeklyMon")}</span>
              <span className="text-amber-500" aria-hidden="true">→</span>
              <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-amber-800 ring-1 ring-amber-200">{t("p12.recruit.weeklyWed")}</span>
              <span className="text-amber-500" aria-hidden="true">→</span>
              <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-amber-800 ring-1 ring-amber-200">{t("p12.recruit.weeklyFri")}</span>
              <span className="text-amber-500" aria-hidden="true">→</span>
              <span className="rounded-xl bg-indigo-50 px-2.5 py-1.5 text-indigo-800 ring-1 ring-indigo-200">{t("p12.recruit.weeklyThu")}</span>
            </div>
          </div>
        </section>

        {/* 📝 2027 입학 레벨테스트 (Pre · 30문항 · KC2027-STD-V1) — 같은 시험지로 4·8·12주 비교 · 결과는 나의 향상 그래프에 자동 저장 */}
        <section id="recruit-level-test-2027" className="mx-auto mt-8 max-w-5xl px-4" data-testid="recruit-leveltest-2027">
          <div className="rounded-3xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-5 md:p-6">
            <h2 className="text-lg font-black text-slate-900 md:text-xl">{t("p26.levelTest.recruitTitle")}</h2>
            <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{t("p26.levelTest.recruitDesc")}</p>
            <ul className="mt-3 space-y-1 text-xs font-bold text-indigo-800">
              <li>· {t("p26.levelTest.recruitPoint1")}</li>
              <li>· {t("p26.levelTest.recruitPoint2")}</li>
              <li>· {t("p26.levelTest.recruitPoint3")}</li>
            </ul>
            <Link
              to="/kc2027-level-test"
              data-testid="recruit-leveltest-2027-go"
              className="mt-3 inline-flex items-center justify-center rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-black text-white shadow-md transition hover:bg-indigo-700"
            >
              {t("p26.levelTest.recruitCta")}
            </Link>
            <p className="mt-2 break-keep text-[11px] font-bold text-slate-500">{t("p26.levelTest.recruitNote")}</p>
          </div>
        </section>

        {/* 앱 설치 · 푸시 알림 안내 */}
        <section id="app-install" ref={installRef} className="mx-auto mt-8 max-w-5xl px-4" data-testid="recruit-app-install">
          <div className="rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-5 md:p-6">
            <h2 className="text-lg font-black text-slate-900 md:text-xl">{t("p12.recruit.appInstallTitle")}</h2>
            <ol className="mt-3 space-y-2 text-sm font-semibold text-slate-700">
              <li className="flex gap-2"><span className="font-black text-emerald-600">1.</span><span className="break-keep">{t("p12.recruit.appInstall1")}</span></li>
              <li className="flex gap-2"><span className="font-black text-emerald-600">2.</span><span className="break-keep">{t("p12.recruit.appInstall2")}</span></li>
              <li className="flex gap-2"><span className="font-black text-emerald-600">3.</span><span className="break-keep">{t("p12.recruit.appInstall3")}</span></li>
            </ol>
            <div className="mt-4">
              <InstallAppButton variant="hero" label={t("p12.recruit.appInstallCta")} />
            </div>
          </div>
        </section>

        {/* 지원서 / 접수 완료 / 이미 접수 */}
        <section id="recruit-form" ref={formRef} className="mx-auto mt-8 max-w-5xl scroll-mt-24 px-4 pb-14" data-testid="recruit-form-section">
          <div ref={confirmRef} className="scroll-mt-24">
            {confirmed ? (
              <div
                data-testid="recruit-confirm"
                className="rounded-3xl border-2 border-emerald-300 bg-white p-6 shadow-md md:p-8"
              >
                <h2 className="text-xl font-black text-emerald-700 md:text-2xl">{t("p12.recruit.confirmTitle")}</h2>
                <p className="mt-1 text-sm font-semibold text-slate-600">{t("p12.recruit.confirmSub")}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
                  <span className="text-xs font-black text-emerald-800">{t("p12.recruit.confirmIdLabel")}</span>
                  <b data-testid="recruit-confirm-code" className="rounded-lg bg-white px-3 py-1 text-lg font-black tracking-wider text-emerald-700 ring-1 ring-emerald-300">
                    {confirmed.app_code}
                  </b>
                  <span className="text-[11px] font-bold text-slate-500">{confirmed.name} · {confirmed.country}</span>
                </div>
                <h3 className="mt-5 text-sm font-black text-slate-800">{t("p12.recruit.confirmNextTitle")}</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <Link
                    to="/kc2027-level-test"
                    data-testid="recruit-confirm-level"
                    className="rounded-xl bg-amber-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-amber-600"
                  >
                    {t("p12.recruit.confirmBtnLevel")}
                  </Link>
                  <Link
                    to="/register"
                    data-testid="recruit-confirm-join"
                    className="rounded-xl bg-indigo-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-indigo-600"
                  >
                    {t("p12.recruit.confirmBtnJoin")}
                  </Link>
                  <button
                    type="button"
                    data-testid="recruit-confirm-install"
                    onClick={() => scrollTo(installRef)}
                    className="rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2.5 text-center text-xs font-black text-emerald-800 hover:bg-emerald-100"
                  >
                    {t("p12.recruit.confirmBtnInstall")}
                  </button>
                </div>
                <p className="mt-3 break-keep text-xs font-semibold text-slate-500">{t("p12.recruit.confirmNote")}</p>
                <p className="mt-1 break-keep text-[11px] font-bold text-indigo-600">{t("p26.levelTest.recruitLinkNote")}</p>
                <div className="mt-4">
                  <Link to="/" className="text-xs font-black text-slate-500 hover:text-slate-700">{t("p12.recruit.confirmBtnHome")}</Link>
                </div>
              </div>
            ) : existing ? (
              <div
                data-testid="recruit-existing"
                className="rounded-3xl border-2 border-emerald-300 bg-white p-6 shadow-md md:p-8"
              >
                <h2 className="text-xl font-black text-emerald-700 md:text-2xl">{t("p12.recruit.alreadyTitle")}</h2>
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
                  <span className="text-xs font-black text-emerald-800">{t("p12.recruit.confirmIdLabel")}</span>
                  <b data-testid="recruit-existing-code" className="rounded-lg bg-white px-3 py-1 text-lg font-black tracking-wider text-emerald-700 ring-1 ring-emerald-300">
                    {existing.app_code || existing.id}
                  </b>
                  <span
                    data-testid="recruit-existing-status"
                    data-status={existing.status || "received"}
                    className={
                      existing.status === "rejected"
                        ? "rounded-full bg-rose-100 px-2.5 py-1 text-[11px] font-black text-rose-700 ring-1 ring-rose-300"
                        : "rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-blue-700 ring-1 ring-blue-200"
                    }
                  >
                    {t("p12.recruit.appStatusLabel")}: {t(`p12.recruit.${STATUS_LABEL_KEY[existing.status || "received"] || "statusReceived"}`)}
                  </span>
                  {existing.participation_2026 ? (
                    <span data-testid="recruit-existing-participation" className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">
                      {t(`p12.recruit.${PARTICIPATION_LABEL_KEY[existing.participation_2026] || "participationActive"}`)}
                    </span>
                  ) : null}
                </div>
                {existing.status === "rejected" ? (
                  <div
                    data-testid="recruit-existing-rejected"
                    className="mt-3 rounded-2xl border-2 border-rose-200 bg-rose-50 p-4"
                  >
                    <p className="text-sm font-black text-rose-800">⚠️ {t("p12.recruit.rejectedTitle")}</p>
                    <p className="mt-1 break-keep text-xs font-semibold text-rose-700">{t("p12.recruit.rejectedDesc")}</p>
                    <p data-testid="recruit-existing-reject-reason" className="mt-2 rounded-xl bg-white px-3 py-2 text-xs font-black text-rose-800 ring-1 ring-rose-200">
                      {t("p12.recruit.rejectReasonLabel")}:{" "}
                      {existing.reject_reason === "custom" || !REJECT_REASON_LABEL_KEY[existing.reject_reason]
                        ? existing.reject_reason_text || t("p12.recruit.rejectReasonCustom")
                        : t(`p12.recruit.${REJECT_REASON_LABEL_KEY[existing.reject_reason]}`)}
                    </p>
                  </div>
                ) : null}
                <p className="mt-3 text-sm font-semibold text-slate-600">{t("p12.recruit.alreadyNext")}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <Link to="/kc2027-level-test" data-testid="recruit-existing-level" className="rounded-xl bg-amber-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-amber-600">
                    {t("p12.recruit.confirmBtnLevel")}
                  </Link>
                  <Link to="/register" className="rounded-xl bg-indigo-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-indigo-600">
                    {t("p12.recruit.confirmBtnJoin")}
                  </Link>
                  <button type="button" onClick={() => scrollTo(installRef)} className="rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2.5 text-center text-xs font-black text-emerald-800 hover:bg-emerald-100">
                    {t("p12.recruit.confirmBtnInstall")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border-2 border-amber-300 bg-white p-6 shadow-md md:p-8">
                <h2 className="text-xl font-black text-slate-900 md:text-2xl">{t("p12.recruit.formTitle")}</h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">{t("p12.recruit.formSub")}</p>
                {restored ? (
                  <p data-testid="recruit-draft-restored" className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs font-black text-sky-800 ring-1 ring-sky-200">
                    {t("p12.recruit.draftRestored")}
                  </p>
                ) : null}
                {checking ? <p className="mt-2 text-xs font-semibold text-slate-400">…</p> : null}

                <form onSubmit={handleSubmit} className="mt-4 grid gap-3 md:grid-cols-2" data-testid="recruit-form" noValidate>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{t("p12.recruit.labelName")} *</span>
                    <input
                      type="text"
                      dir="auto"
                      data-testid="recruit-input-name"
                      value={form.name}
                      onChange={(e) => setField("name", e.target.value)}
                      placeholder={t("p12.recruit.phName")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{t("p12.recruit.labelEmail")} *</span>
                    <input
                      type="email"
                      dir="auto"
                      data-testid="recruit-input-email"
                      value={form.email}
                      onChange={(e) => setField("email", e.target.value)}
                      placeholder={t("p12.recruit.phEmail")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{t("p12.recruit.labelContact")}</span>
                    <input
                      type="text"
                      dir="auto"
                      data-testid="recruit-input-contact"
                      value={form.contact}
                      onChange={(e) => setField("contact", e.target.value)}
                      placeholder={t("p12.recruit.phContact")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-black text-slate-700">{t("p12.recruit.labelCountry")} *</span>
                      <input
                        type="text"
                        dir="auto"
                        data-testid="recruit-input-country"
                        value={form.country}
                        onChange={(e) => setField("country", e.target.value)}
                        placeholder={t("p12.recruit.phCountry")}
                        className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-black text-slate-700">{t("p12.recruit.labelTimezone")}</span>
                      <input
                        type="text"
                        dir="auto"
                        data-testid="recruit-input-timezone"
                        value={form.timezone}
                        onChange={(e) => setField("timezone", e.target.value)}
                        placeholder={t("p12.recruit.phTimezone")}
                        className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{t("p12.recruit.labelLevel")}</span>
                    <select
                      data-testid="recruit-input-level"
                      value={form.korean_level}
                      onChange={(e) => setField("korean_level", e.target.value)}
                      className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    >
                      <option value="">—</option>
                      {RECRUIT_LEVEL_KEYS.map((k) => (
                        <option key={k} value={k}>{t(`p12.recruit.${RECRUIT_LEVEL_KEY_MAP[k]}`)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{t("p12.recruit.labelGoal")}</span>
                    <input
                      type="text"
                      dir="auto"
                      data-testid="recruit-input-goal"
                      value={form.goal}
                      onChange={(e) => setField("goal", e.target.value)}
                      placeholder={t("p12.recruit.phGoal")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>

                  {/* 2026년도 수업 참여 질문 (필수 · 3개 선택지) + 주황 경고 박스 */}
                  <div data-testid="recruit-participation" className="md:col-span-2 rounded-2xl border-2 border-orange-200 bg-orange-50/60 p-3.5">
                    <p id="recruit-participation-label" className="text-xs font-black text-slate-800">
                      {t("p12.recruit.labelParticipation2026")} *
                    </p>
                    <div role="radiogroup" aria-labelledby="recruit-participation-label" className="mt-2 grid gap-2 sm:grid-cols-3">
                      {RECRUIT_PARTICIPATION_OPTIONS.map((option) => {
                        const active = form.participation_2026 === option.id;
                        return (
                          <label
                            key={option.id}
                            data-testid={`recruit-participation-${option.id}`}
                            data-active={active ? "1" : "0"}
                            className={
                              active
                                ? "flex cursor-pointer items-center gap-2 rounded-xl border-2 border-orange-500 bg-orange-100 px-3 py-2.5 text-xs font-black text-orange-900"
                                : "flex cursor-pointer items-center gap-2 rounded-xl border-2 border-orange-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 hover:border-orange-300 hover:bg-orange-50"
                            }
                          >
                            <input
                              type="radio"
                              name="participation_2026"
                              value={option.id}
                              checked={active}
                              onChange={() => setField("participation_2026", option.id)}
                              className="h-4 w-4 accent-orange-500"
                            />
                            <span className="break-keep">{t(`p12.recruit.${PARTICIPATION_LABEL_KEY[option.id]}`)}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p
                      data-testid="recruit-participation-warning"
                      className="mt-2 rounded-xl border-2 border-orange-300 bg-orange-100 px-3 py-2 text-xs font-black text-orange-800"
                    >
                      {t("p12.recruit.participationWarn")}
                    </p>
                  </div>

                  <div className="md:col-span-2 rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-3.5">
                    <label className="block">
                      <span className="mb-1 block text-xs font-black text-slate-800">🎬 {t("p12.recruit.labelVideo")} *</span>
                      <input
                        type="url"
                        dir="auto"
                        data-testid="recruit-input-video"
                        value={form.intro_video_url}
                        onChange={(e) => setField("intro_video_url", e.target.value)}
                        placeholder={t("p12.recruit.phVideo")}
                        className="w-full rounded-xl border-2 border-amber-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                      />
                    </label>
                    <p className="mt-1.5 text-xs font-black text-amber-900" data-testid="recruit-video-helper">{t("p12.recruit.videoHelper")}</p>
                    <p className="mt-0.5 break-keep text-[11px] font-semibold text-amber-800/90">{t("p12.recruit.videoWhy")}</p>
                  </div>

                  <label className="md:col-span-2 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                    <input
                      type="checkbox"
                      data-testid="recruit-check-start"
                      checked={!!form.start_confirm}
                      onChange={(e) => setField("start_confirm", e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-amber-500"
                    />
                    <span className="break-keep text-xs font-bold text-slate-700">{t("p12.recruit.checkStart")}</span>
                  </label>
                  <label className="md:col-span-2 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5">
                    <input
                      type="checkbox"
                      data-testid="recruit-check-push"
                      checked={!!form.push_ack}
                      onChange={(e) => setField("push_ack", e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-emerald-500"
                    />
                    <span className="break-keep text-xs font-bold text-emerald-900">🔔 {t("p12.recruit.checkPush")}</span>
                  </label>

                  {error ? (
                    <p data-testid="recruit-form-error" className="md:col-span-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 ring-1 ring-rose-200">
                      ⚠️ {t(`p12.recruit.${error}`)}
                    </p>
                  ) : null}

                  {gate ? (
                    <div
                      data-testid="recruit-login-gate"
                      className="md:col-span-2 rounded-2xl border-2 border-sky-300 bg-sky-50 p-4"
                    >
                      <p className="text-sm font-black text-sky-900">🔑 {t("p12.recruit.loginGateTitle")}</p>
                      <p className="mt-1 break-keep text-xs font-semibold text-sky-800">{t("p12.recruit.loginGateDesc")}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Link
                          to={loginHref}
                          data-testid="recruit-login-btn"
                          className="rounded-xl bg-sky-600 px-3 py-2 text-xs font-black text-white shadow hover:bg-sky-700"
                        >
                          {t("p12.recruit.loginGateBtn")}
                        </Link>
                        <Link
                          to={registerHref}
                          data-testid="recruit-register-btn"
                          className="rounded-xl border-2 border-sky-300 bg-white px-3 py-2 text-xs font-black text-sky-800 hover:bg-sky-100"
                        >
                          {t("p12.recruit.loginGateRegister")}
                        </Link>
                      </div>
                    </div>
                  ) : null}

                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      data-testid="recruit-submit"
                      disabled={submitting}
                      className="w-full rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3.5 text-sm font-black text-white shadow-md transition hover:brightness-105 disabled:opacity-60"
                    >
                      {submitting ? t("p12.recruit.submitting") : t("p12.recruit.submit")}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>

        <div className="pb-10 text-center text-[11px] font-bold text-slate-400" data-testid="recruit-footer-note">
          {t("p12.recruit.footerNote")}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
