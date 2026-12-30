import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { FlagText } from "@/components/battle/FlagName";
import { useAuth } from "@/lib/AuthContext";
import locales from "@/i18n/locales";
import {
  RECRUIT_LEVEL_KEY_MAP,
  RECRUIT_LEVEL_KEYS,
  RECRUIT_PARTICIPATION_OPTIONS,
  computeRecruitCountdown,
  describeVideoLink,
  getRecruitVideoUrl,
  isValidEmail,
  isValidVideoUrl,
  pad2,
} from "@/lib/recruit2027";
import { loadMyRecruitApplication, loadMyanmarRecruitCounts, submitRecruitApplication } from "@/lib/recruit2027Service";
import { syncResearchMirror } from "@/lib/kc2027ResearchService";

/**
 * 🇲🇲 #/recruit-mm — 코리언클릭 미얀마 2027 · 말하기·자격증·취업 도전반
 *   · 미얀마어(မြန်မာ) 기본 표시 + 한국어/English 토글 (p31.mm.* 3개 언어) — 페이지 전용 로컬 상태 pageLang 만 사용
 *   · ⚠️ 전역 앱 언어(I18nContext · localStorage 언어 키 · documentElement.lang)는 절대 바꾸지 않는다 (v1.1.80 긴급 수리)
 *   · 신청서는 기존 recruit_applications_2027 컬렉션에 track:"myanmar_2027" · src:"mm" · lang:"my" 태그로 저장
 *   · 기존 /recruit-2027 페이지·서비스는 그대로 (이 페이지가 넘겨준 값이 있을 때만 태그 필드가 붙는다)
 *   · 법적 경계: 등록민간자격(2022-005474) · 국가가 인정한 공인자격 아님 · 취업 약속 아님을 투명하게 표기
 */

const MM_LANGS = ["my", "ko", "en"];
const DRAFT_KEY = "kcf.recruitmm.draft.v1";
const RECRUIT_MM_TRACK = "myanmar_2027";
const RECRUIT_MM_SRC = "mm";
const RECRUIT_MM_LANG = "my";
const DEFAULT_COUNTRY = "Myanmar";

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

/** 무료 학습·말하기 도구 5종 — 문구는 p31.mm.card* 키, 링크는 여기서만 관리한다 */
const LEARNING_CARDS = [
  { id: "readclick", titleKey: "cardRTitle", descKey: "cardRDesc", tagKey: "cardRTag", href: "https://henry88587113-tech.github.io/read-click/" },
  { id: "malmoonclick", titleKey: "cardMTitle", descKey: "cardMDesc", tagKey: "cardMTag", href: "https://malmoonclick.com/" },
  { id: "ipt", titleKey: "cardITitle", descKey: "cardIDesc", tagKey: "cardITag", href: "https://henry88587113-tech.github.io/drive-tikitaka/" },
  { id: "talk", titleKey: "cardKTitle", descKey: "cardKDesc", tagKey: "cardKTag", href: "https://henry88587113-tech.github.io/koreanclick-talk/" },
  { id: "voice", titleKey: "cardVTitle", descKey: "cardVDesc", tagKey: "cardVTag", href: "https://henry88587113-tech.github.io/koreanclick-talk/" },
];

function emptyForm(email = "") {
  return {
    name: "",
    email: email || "",
    contact: "",
    country: DEFAULT_COUNTRY,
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

/* 🇲🇲 이 페이지 전용 번역(로컬) — 전역 I18nContext(localStorage 언어 키)는 읽지도 쓰지도 않는다.
   p31.mm.*(my·ko·en) 와 신청서 라벨 p12.recruit.* 를 pageLang 사전에서 직접 조회한다.
   (예전엔 전역 언어 설정 함수로 전역 언어를 'my' 로 덮어써서 대문까지 미얀마어로 바뀌는 버그가 있었다 — 2026-12-30 긴급 수리 · v1.1.80) */
function pageDeepGet(obj, key) {
  const parts = String(key).split(".");
  let cur = obj;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = cur[p];
  }
  return cur;
}

function pageInterpolate(str, vars) {
  if (typeof str !== "string" || !vars) return str;
  return str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
}

function translateForPage(lang, key, vars) {
  for (const code of [lang, "en", "ko"]) {
    const val = pageDeepGet(locales[code] || {}, key);
    if (typeof val === "string" && val) return pageInterpolate(val, vars);
  }
  return key;
}

export default function RecruitMyanmarPage() {
  const { user, isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const uid = isAuthenticated ? user?.id || "" : "";
  const userEmail = user?.email || "";

  /* 이 페이지 언어는 pageLang 로컬 상태만 사용한다 — 전역 I18nContext·localStorage 언어 키는 절대 건드리지 않음!
     기본은 미얀마어(my), ?lang=ko|en|my 쿼리로 시작 언어를 고를 수 있다. */
  const queryLang = String(searchParams.get("lang") || "").toLowerCase();
  const [pageLang, setPageLang] = useState(() => (MM_LANGS.includes(queryLang) ? queryLang : RECRUIT_MM_LANG));
  useEffect(() => {
    if (MM_LANGS.includes(queryLang)) setPageLang(queryLang);
  }, [queryLang]);
  const pt = useCallback((key, vars) => translateForPage(pageLang, key, vars), [pageLang]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const cd = useMemo(() => computeRecruitCountdown(now), [now]);

  /* 🇲🇲 현재 미얀마 신청 인원 — 서버 집계 숫자만(개인명·이메일 0 노출), 읽기 실패 시 조용히 숨김 */
  const [applicantCount, setApplicantCount] = useState(null);
  useEffect(() => {
    let alive = true;
    loadMyanmarRecruitCounts()
      .then((c) => {
        if (alive && c && Number.isFinite(Number(c.active))) setApplicantCount(Number(c.active));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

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
  const videoRef = useRef(null);

  /* 입력 내용 자동 보존 + 로그인 돌아왔을 때 복원 */
  useEffect(() => {
    if (_draftLoaded.current) return;
    _draftLoaded.current = true;
    const draft = readDraft();
    if (draft && (draft.name || draft.intro_video_url || draft.goal || draft.contact || draft.email)) {
      setForm((prev) => ({ ...prev, ...draft, email: draft.email || prev.email, country: draft.country || DEFAULT_COUNTRY }));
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
    if (form.name || form.intro_video_url || form.goal || form.contact || form.country !== DEFAULT_COUNTRY) writeDraft(form);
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
    const country = form.country.trim() || DEFAULT_COUNTRY;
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
        form: { ...form, email, country },
        language: RECRUIT_MM_LANG,
        track: RECRUIT_MM_TRACK,
        src: RECRUIT_MM_SRC,
        lang: RECRUIT_MM_LANG,
      });
      clearDraft();
      setConfirmed(app);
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

  const loginHref = `/login?returnTo=${encodeURIComponent("/recruit-mm")}`;
  const registerHref = `/register?returnTo=${encodeURIComponent("/recruit-mm")}`;

  const videoInfo = useMemo(() => describeVideoLink(getRecruitVideoUrl("my")), []);

  const CountdownBox = ({ value, label, testId }) => (
    <span className="inline-flex min-w-[54px] flex-col items-center rounded-xl bg-white/15 px-2.5 py-1.5 backdrop-blur">
      <b className="text-lg font-black leading-none text-white md:text-xl" data-testid={testId}>{value}</b>
      <span className="mt-0.5 text-[10px] font-bold text-amber-50">{label}</span>
    </span>
  );

  const StepCard = ({ n, titleKey, descKey, id }) => (
    <li data-testid={`recruit-mm-zoom-step-${n}`} className="rounded-2xl border-2 border-emerald-200 bg-white p-4 shadow-sm">
      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-base font-black text-white shadow">
        {n}
      </span>
      <h3 className="mt-2 break-keep text-sm font-black leading-snug text-slate-900">{pt(`p31.mm.${titleKey}`)}</h3>
      <p className="mt-1 break-keep text-xs font-semibold leading-relaxed text-slate-600">{pt(`p31.mm.${descKey}`)}</p>
      {id ? <span className="sr-only">{id}</span> : null}
    </li>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      <main data-testid="recruit-mm-page" data-lang={pageLang} lang={pageLang} data-track={RECRUIT_MM_TRACK}>
        {/* ── 히어로 ─────────────────────────────────────────────── */}
        <section className="bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 pb-10 pt-8 text-white md:pb-14 md:pt-12">
          <div className="mx-auto max-w-5xl px-4 text-center">
            {/* 미얀마어 기본 · 한·영 토글 3개 */}
            <div
              data-testid="recruit-mm-lang-toggle"
              role="group"
              aria-label={pt("p31.mm.langLabel")}
              className="mb-3 inline-flex max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl bg-white/95 p-1.5 shadow-lg ring-2 ring-white/90 backdrop-blur"
            >
              {[
                { code: "my", label: "မြန်မာ" },
                { code: "ko", label: "한국어" },
                { code: "en", label: "English" },
              ].map((item) => {
                const on = pageLang === item.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    lang={item.code}
                    data-testid={`recruit-mm-lang-${item.code}`}
                    data-active={on ? "1" : "0"}
                    aria-pressed={on}
                    onClick={() => setPageLang(item.code)}
                    className={
                      on
                        ? "min-h-[36px] rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-black text-white shadow md:text-sm"
                        : "min-h-[36px] rounded-xl bg-white px-3.5 py-1.5 text-xs font-black text-slate-800 hover:bg-amber-100 md:text-sm"
                    }
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <span
              data-testid="recruit-mm-badge"
              className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1 text-[11px] font-black backdrop-blur"
            >
              <FlagText text={pt("p31.mm.heroBadge")} />
            </span>
            <h1
              data-testid="recruit-mm-title"
              className="mx-auto mt-3 max-w-4xl break-keep text-2xl font-black leading-tight tracking-tight md:text-4xl md:leading-tight"
            >
              {pt("p31.mm.title")}
            </h1>
            <p
              data-testid="recruit-mm-sub"
              className="mx-auto mt-3 max-w-3xl break-keep text-sm font-semibold leading-relaxed text-amber-50 md:text-base"
            >
              {pt("p31.mm.sub")}
            </p>

            {/* 모집 기간 + 실시간 카운트다운 (기존 recruit-2027 과 같은 키 p12.recruit.countdown*) */}
            <div
              data-testid="recruit-deadline-badge"
              data-closed={cd.closed ? "1" : "0"}
              className="mx-auto mt-5 flex max-w-2xl flex-col items-center gap-2 rounded-2xl bg-black/20 px-4 py-3 backdrop-blur"
            >
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-black">
                <span className="rounded-full bg-white px-3 py-1 text-orange-700">
                  ⏰ {pt("p12.recruit.periodLabel")}: {pt("p31.mm.periodValue")}
                </span>
                <span data-testid="recruit-dday" className="rounded-full bg-rose-600 px-3 py-1 text-white shadow">
                  {cd.closed ? pt("p12.recruit.closed") : cd.dLabel === "D-DAY" ? pt("p12.recruit.dDay") : cd.dLabel}
                </span>
              </div>
              {cd.closed ? (
                <p className="text-xs font-black text-amber-100" data-testid="recruit-countdown-closed">{pt("p12.recruit.countdownClosed")}</p>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-1.5" data-testid="recruit-countdown">
                  <CountdownBox value={cd.days} label={pt("p12.recruit.countdownDays")} testId="recruit-cd-days" />
                  <CountdownBox value={pad2(cd.hours)} label={pt("p12.recruit.countdownHours")} testId="recruit-cd-hours" />
                  <CountdownBox value={pad2(cd.minutes)} label={pt("p12.recruit.countdownMinutes")} testId="recruit-cd-minutes" />
                  <CountdownBox value={pad2(cd.seconds)} label={pt("p12.recruit.countdownSeconds")} testId="recruit-cd-seconds" />
                </div>
              )}
              <p data-testid="recruit-mm-capacity" className="break-keep text-[11px] font-bold text-amber-50">{pt("p31.mm.capacityNote")}</p>
              {applicantCount != null ? (
                <p
                  data-testid="recruit-mm-live-count"
                  data-count={applicantCount}
                  className="break-keep rounded-full bg-emerald-400 px-3 py-1 text-[11px] font-black text-emerald-950 shadow"
                >
                  {pt("p31.mm.liveCount", { n: applicantCount })}
                </p>
              ) : null}
            </div>

            <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
              <button
                type="button"
                data-testid="recruit-hero-apply-cta"
                onClick={() => scrollTo(formRef)}
                className="rounded-2xl bg-white px-5 py-3 text-sm font-black text-orange-700 shadow-md transition hover:-translate-y-0.5"
              >
                {pt("p31.mm.ctaApply")}
              </button>
              <button
                type="button"
                data-testid="recruit-mm-hero-video-cta"
                onClick={() => scrollTo(videoRef)}
                className="rounded-2xl border-2 border-white/70 px-5 py-3 text-sm font-black text-white transition hover:bg-white/10"
              >
                {pt("p31.mm.ctaVideo")}
              </button>
            </div>
          </div>
        </section>

        {/* ── 1) 무료 AI 맞춤형 학습 + 말하기 5종 ─────────────────── */}
        <section id="recruit-mm-learn" className="mx-auto mt-8 max-w-5xl px-4" data-testid="recruit-mm-learn">
          <h2 className="break-keep text-xl font-black text-slate-900 md:text-2xl">{pt("p31.mm.learnTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{pt("p31.mm.learnSub")}</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {LEARNING_CARDS.map((card) => (
              <li key={card.id} data-testid={`recruit-mm-card-${card.id}`} className="flex flex-col rounded-2xl border-2 border-amber-200 bg-white p-4 shadow-sm">
                <h3 className="break-keep text-base font-black leading-snug text-slate-900">
              {pt(`p31.mm.${card.titleKey}`)}
            </h3>
                <p className="mt-1 flex-1 break-keep text-xs font-semibold leading-relaxed text-slate-600">{pt(`p31.mm.${card.descKey}`)}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">{pt(`p31.mm.${card.tagKey}`)}</span>
                  <a
                    href={card.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`recruit-mm-card-link-${card.id}`}
                    className="text-xs font-black text-amber-700 underline underline-offset-2 hover:text-amber-900"
                  >
                    {pt("p31.mm.openLink")}
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ── 2) Zoom 수업 · 미얀마어로 편하게 에듀스포츠 게임 ─────── */}
        <section id="recruit-mm-zoom" className="mx-auto mt-8 max-w-5xl px-4" data-testid="recruit-mm-zoom">
          <div className="rounded-3xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-5 md:p-6">
            <h2 className="break-keep text-lg font-black leading-snug text-slate-900 md:text-xl">{pt("p31.mm.zoomTitle")}</h2>
            <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{pt("p31.mm.zoomSub")}</p>
            <ol className="mt-4 grid gap-3 md:grid-cols-3">
              <StepCard n={1} titleKey="zoomStep1Title" descKey="zoomStep1Desc" />
              <StepCard n={2} titleKey="zoomStep2Title" descKey="zoomStep2Desc" />
              <StepCard n={3} titleKey="zoomStep3Title" descKey="zoomStep3Desc" />
            </ol>
            <p data-testid="recruit-mm-zoom-note" className="mt-3 break-keep rounded-xl bg-white px-3 py-2 text-xs font-bold text-emerald-900 ring-1 ring-emerald-200">
              {pt("p31.mm.zoomNote")}
            </p>
          </div>
        </section>

        {/* ── 공식 안내 영상(미얀마어) ─────────────────────────────── */}
        <section id="recruit-mm-video" ref={videoRef} className="mx-auto mt-8 max-w-5xl scroll-mt-24 px-4" data-testid="recruit-mm-video">
          <div className="overflow-hidden rounded-3xl border-2 border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-3">
              <h2 className="text-base font-black text-slate-900 md:text-lg">{pt("p31.mm.videoTitle")}</h2>
              <p className="mt-0.5 break-keep text-xs font-semibold text-slate-500">{pt("p31.mm.videoSub")}</p>
            </div>
            {videoInfo.watchUrl && videoInfo.kind === "youtube" ? (
              <div className="aspect-video w-full bg-black">
                <iframe
                  data-testid="recruit-mm-video-frame"
                  data-video-id={videoInfo.videoId || ""}
                  src={videoInfo.embedUrl}
                  title={pt("p31.mm.videoTitle")}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              </div>
            ) : null}
            {videoInfo.watchUrl ? (
              <div className="flex justify-end px-4 py-2">
                <a
                  href={getRecruitVideoUrl("my")}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="recruit-mm-video-link"
                  className="text-[11px] font-bold text-slate-400 underline-offset-2 hover:text-slate-600 hover:underline"
                >
                  {pt("p31.mm.videoOpen")}
                </a>
              </div>
            ) : null}
          </div>
        </section>

        {/* ── 3) 수료증 & 등록민간자격 ─────────────────────────────── */}
        <section id="recruit-mm-cert" className="mx-auto mt-8 max-w-5xl px-4" data-testid="recruit-mm-cert">
          <h2 className="break-keep text-xl font-black text-slate-900 md:text-2xl">{pt("p31.mm.certTitle")}</h2>
          <p className="mt-1 break-keep text-sm font-semibold text-slate-600">{pt("p31.mm.certSub")}</p>

          {/* 🏅 아무나 받지 못하는 자격증 — 희소 선별 발급 + 실력 향상 동기 부여 공지 카드 (2026-12-30 지시 · v1.1.81) */}
          <div
            data-testid="recruit-mm-boost-card"
            className="mt-4 rounded-3xl border-2 border-amber-400 bg-gradient-to-br from-amber-100 via-yellow-50 to-orange-100 p-4 shadow-md md:p-5"
          >
            <p data-testid="recruit-mm-boost-title" className="break-keep text-base font-black leading-snug text-amber-950 md:text-lg">
              {pt("p31.mm.boostTitle")}
            </p>
            <p data-testid="recruit-mm-boost-body" className="mt-2 break-keep text-xs font-semibold leading-relaxed text-amber-900 md:text-sm">
              {pt("p31.mm.boostBody")}
            </p>
            <p data-testid="recruit-mm-boost-line" className="mt-2 break-keep rounded-2xl bg-amber-500 px-3 py-2 text-xs font-black leading-relaxed text-white shadow-sm md:text-sm">
              <FlagText text={pt("p31.mm.boostLine")} />
            </p>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {/* 1년 수료증 */}
            <div data-testid="recruit-mm-cert-completion" className="rounded-2xl border-2 border-rose-200 bg-white p-4 shadow-sm md:p-5">
              <h3 className="break-keep text-base font-black leading-snug text-rose-800">{pt("p31.mm.cert1Title")}</h3>
              <p className="mt-1 break-keep text-xs font-semibold leading-relaxed text-slate-600">{pt("p31.mm.cert1Desc")}</p>
              <ul className="mt-2 space-y-1 text-xs font-bold text-slate-700">
                <li className="break-keep">{pt("p31.mm.cert1Line1")}</li>
                <li className="break-keep">{pt("p31.mm.cert1Line2")}</li>
                <li className="break-keep">{pt("p31.mm.cert1Line3")}</li>
              </ul>
              <p className="mt-2 break-keep rounded-xl bg-rose-50 px-3 py-2 text-[11px] font-bold text-rose-800 ring-1 ring-rose-200">
                {pt("p31.mm.cert1Note")}
              </p>
            </div>

            {/* 등록민간자격 한국어활용전문가 */}
            <div data-testid="recruit-mm-cert-qualification" className="rounded-2xl border-2 border-indigo-200 bg-white p-4 shadow-sm md:p-5">
              <h3 className="break-keep text-base font-black leading-snug text-indigo-800">{pt("p31.mm.cert2Title")}</h3>
              <p className="mt-1 break-keep text-xs font-semibold leading-relaxed text-slate-600">{pt("p31.mm.cert2Desc")}</p>
              <dl className="mt-2 space-y-1.5 text-xs">
                <div className="flex flex-wrap gap-x-2">
                  <dt className="font-black text-slate-700">{pt("p31.mm.cert2NoLabel")}</dt>
                  <dd data-testid="recruit-mm-qual-no" className="font-black text-indigo-800">{pt("p31.mm.cert2NoValue")}</dd>
                </div>
                <div className="break-keep font-semibold text-slate-600">{pt("p31.mm.cert2Issuer")}</div>
                <div>
                  <dt className="inline font-black text-slate-700">{pt("p31.mm.cert2LookupLabel")}:</dt>{" "}
                  <dd className="inline break-keep font-semibold text-slate-600">{pt("p31.mm.cert2LookupValue")}</dd>
                </div>
              </dl>
              <p className="mt-2 break-keep rounded-xl bg-indigo-50 px-3 py-2 text-[11px] font-bold text-indigo-800 ring-1 ring-indigo-200">
                {pt("p31.mm.cert2Free")}
              </p>
            </div>
          </div>

          {/* 수료증 vs 자격증 */}
          <div data-testid="recruit-mm-cert-diff" className="mt-3 rounded-2xl bg-sky-50 px-4 py-3 ring-1 ring-sky-200">
            <p className="text-sm font-black text-sky-900">{pt("p31.mm.certDiffTitle")}</p>
            <p className="mt-1 break-keep text-xs font-semibold leading-relaxed text-sky-800">{pt("p31.mm.certDiffDesc")}</p>
          </div>

          {/* 법적 안내 (과대 표기 금지 — 등록민간자격 · 공인 아님 · 취업 약속 아님) */}
          <div data-testid="recruit-mm-legal" className="mt-3 rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3">
            <p className="text-sm font-black text-amber-900">{pt("p31.mm.certLegalTitle")}</p>
            <ul className="mt-1 space-y-1 text-[11.5px] font-bold leading-relaxed text-amber-900">
              <li className="break-keep">{pt("p31.mm.certLegal1")}</li>
              <li className="break-keep">{pt("p31.mm.certLegal2")}</li>
              <li className="break-keep">{pt("p31.mm.certLegal3")}</li>
            </ul>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <a
              href="./cert/"
              data-testid="recruit-mm-cert-link"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow hover:bg-indigo-700"
            >
              {pt("p31.mm.certDetailBtn")}
            </a>
            <Link
              to="/career-center"
              data-testid="recruit-mm-career-link"
              className="rounded-xl border-2 border-indigo-300 bg-white px-4 py-2.5 text-xs font-black text-indigo-800 hover:bg-indigo-50"
            >
              {pt("p31.mm.careerBtn")}
            </Link>
          </div>
        </section>

        {/* ── 4) 🇳🇬 vs 🇲🇲 미니 에듀스포츠 대항전 예고 ──────────────── */}
        <section id="recruit-mm-match" className="mx-auto mt-8 max-w-5xl px-4" data-testid="recruit-mm-match">
          <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-md md:p-6">
            <span data-testid="recruit-mm-match-badge" className="inline-flex rounded-full bg-emerald-400/20 px-3 py-1 text-[11px] font-black text-emerald-200 ring-1 ring-emerald-300/40">
              {pt("p31.mm.matchBadge")}
            </span>
            <h2 data-testid="recruit-mm-match-title" className="mt-2 break-keep text-lg font-black leading-snug md:text-2xl">
              <FlagText text={pt("p31.mm.matchTitle")} />
            </h2>
            <p className="mt-1 break-keep text-sm font-semibold text-indigo-100">{pt("p31.mm.matchSub")}</p>

            <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-black">
              <span className="rounded-full bg-white/10 px-3 py-1 text-white ring-1 ring-white/20">{pt("p31.mm.matchTeams")}</span>
            </div>

            <p className="mt-4 text-xs font-black text-amber-200">{pt("p31.mm.matchTime")}</p>
            <div data-testid="recruit-mm-match-times" className="mt-2 grid gap-2 sm:grid-cols-3">
              <span data-testid="recruit-mm-time-kst" className="rounded-xl bg-white/10 px-3 py-2 text-center text-sm font-black text-white ring-1 ring-white/20"><span className="kcf-flag" aria-hidden="true">🇰🇷</span> {pt("p31.mm.matchKst")}</span>
              <span data-testid="recruit-mm-time-mmt" className="rounded-xl bg-amber-400 px-3 py-2 text-center text-sm font-black text-slate-900 shadow"><span className="kcf-flag" aria-hidden="true">🇲🇲</span> {pt("p31.mm.matchMmt")}</span>
              <span data-testid="recruit-mm-time-wat" className="rounded-xl bg-emerald-400/90 px-3 py-2 text-center text-sm font-black text-slate-900"><span className="kcf-flag" aria-hidden="true">🇳🇬</span> {pt("p31.mm.matchWat")}</span>
            </div>

            <ul className="mt-4 space-y-1 text-xs font-bold text-indigo-100">
              <li className="break-keep">{pt("p31.mm.matchRule1")}</li>
              <li className="break-keep">{pt("p31.mm.matchRule2")}</li>
              <li className="break-keep">{pt("p31.mm.matchRule3")}</li>
            </ul>
            <p data-testid="recruit-mm-match-soon" className="mt-3 break-keep rounded-xl bg-white/10 px-3 py-2 text-[11px] font-bold text-amber-100 ring-1 ring-white/15">
              {pt("p31.mm.matchSoon")}
            </p>
          </div>
        </section>

        {/* ── 5) 신청서 (기존 recruit_applications_2027 + 미얀마 태그) ── */}
        <section id="recruit-form" ref={formRef} className="mx-auto mt-8 max-w-5xl scroll-mt-24 px-4 pb-14" data-testid="recruit-form-section">
          <div ref={confirmRef} className="scroll-mt-24">
            {confirmed ? (
              <div data-testid="recruit-confirm" className="rounded-3xl border-2 border-emerald-300 bg-white p-6 shadow-md md:p-8">
                <h2 className="text-xl font-black text-emerald-700 md:text-2xl">{pt("p12.recruit.confirmTitle")}</h2>
                <p className="mt-1 text-sm font-semibold text-slate-600">{pt("p12.recruit.confirmSub")}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
                  <span className="text-xs font-black text-emerald-800">{pt("p12.recruit.confirmIdLabel")}</span>
                  <b data-testid="recruit-confirm-code" className="rounded-lg bg-white px-3 py-1 text-lg font-black tracking-wider text-emerald-700 ring-1 ring-emerald-300">
                    {confirmed.app_code}
                  </b>
                  <span className="text-[11px] font-bold text-slate-500">{confirmed.name} · {confirmed.country}</span>
                  <span data-testid="recruit-mm-confirm-track" className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">
                    <span className="kcf-flag" aria-hidden="true">🇲🇲</span> {confirmed.track || RECRUIT_MM_TRACK} · {confirmed.src || RECRUIT_MM_SRC} · {confirmed.lang || RECRUIT_MM_LANG}
                  </span>
                </div>
                <h3 className="mt-5 text-sm font-black text-slate-800">{pt("p12.recruit.confirmNextTitle")}</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <Link
                    to="/kc2027-level-test"
                    data-testid="recruit-confirm-level"
                    className="rounded-xl bg-amber-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-amber-600"
                  >
                    {pt("p12.recruit.confirmBtnLevel")}
                  </Link>
                  <Link
                    to="/register"
                    data-testid="recruit-confirm-join"
                    className="rounded-xl bg-indigo-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-indigo-600"
                  >
                    {pt("p12.recruit.confirmBtnJoin")}
                  </Link>
                  <Link
                    to="/career-center"
                    className="rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2.5 text-center text-xs font-black text-emerald-800 hover:bg-emerald-100"
                  >
                    {pt("p31.mm.careerBtn")}
                  </Link>
                </div>
                <p className="mt-3 break-keep text-xs font-semibold text-slate-500">{pt("p12.recruit.confirmNote")}</p>
                <div className="mt-4">
                  <Link to="/" className="text-xs font-black text-slate-500 hover:text-slate-700">{pt("p12.recruit.confirmBtnHome")}</Link>
                </div>
              </div>
            ) : existing ? (
              <div data-testid="recruit-existing" className="rounded-3xl border-2 border-emerald-300 bg-white p-6 shadow-md md:p-8">
                <h2 className="text-xl font-black text-emerald-700 md:text-2xl">{pt("p12.recruit.alreadyTitle")}</h2>
                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 ring-1 ring-emerald-200">
                  <span className="text-xs font-black text-emerald-800">{pt("p12.recruit.confirmIdLabel")}</span>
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
                    {pt("p12.recruit.appStatusLabel")}: {pt(`p12.recruit.${STATUS_LABEL_KEY[existing.status || "received"] || "statusReceived"}`)}
                  </span>
                  {existing.participation_2026 ? (
                    <span data-testid="recruit-existing-participation" className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-black text-amber-800">
                      {pt(`p12.recruit.${PARTICIPATION_LABEL_KEY[existing.participation_2026] || "participationActive"}`)}
                    </span>
                  ) : null}
                </div>
                {existing.status === "rejected" ? (
                  <div data-testid="recruit-existing-rejected" className="mt-3 rounded-2xl border-2 border-rose-200 bg-rose-50 p-4">
                    <p className="text-sm font-black text-rose-800">⚠️ {pt("p12.recruit.rejectedTitle")}</p>
                    <p className="mt-1 break-keep text-xs font-semibold text-rose-700">{pt("p12.recruit.rejectedDesc")}</p>
                    <p data-testid="recruit-existing-reject-reason" className="mt-2 rounded-xl bg-white px-3 py-2 text-xs font-black text-rose-800 ring-1 ring-rose-200">
                      {pt("p12.recruit.rejectReasonLabel")}:{" "}
                      {existing.reject_reason === "custom" || !REJECT_REASON_LABEL_KEY[existing.reject_reason]
                        ? existing.reject_reason_text || pt("p12.recruit.rejectReasonCustom")
                        : pt(`p12.recruit.${REJECT_REASON_LABEL_KEY[existing.reject_reason]}`)}
                    </p>
                  </div>
                ) : null}
                <p className="mt-3 text-sm font-semibold text-slate-600">{pt("p12.recruit.alreadyNext")}</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  <Link to="/kc2027-level-test" data-testid="recruit-existing-level" className="rounded-xl bg-amber-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-amber-600">
                    {pt("p12.recruit.confirmBtnLevel")}
                  </Link>
                  <Link to="/register" className="rounded-xl bg-indigo-500 px-3 py-2.5 text-center text-xs font-black text-white shadow hover:bg-indigo-600">
                    {pt("p12.recruit.confirmBtnJoin")}
                  </Link>
                  <Link to="/career-center" className="rounded-xl border-2 border-emerald-300 bg-emerald-50 px-3 py-2.5 text-center text-xs font-black text-emerald-800 hover:bg-emerald-100">
                    {pt("p31.mm.careerBtn")}
                  </Link>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl border-2 border-amber-300 bg-white p-6 shadow-md md:p-8">
                <h2 data-testid="recruit-mm-form-heading" className="text-xl font-black text-slate-900 md:text-2xl">{pt("p31.mm.formHeading")}</h2>
                <p className="mt-1 break-keep text-sm font-semibold text-slate-500">{pt("p31.mm.formIntro")}</p>
                {restored ? (
                  <p data-testid="recruit-draft-restored" className="mt-3 rounded-xl bg-sky-50 px-3 py-2 text-xs font-black text-sky-800 ring-1 ring-sky-200">
                    {pt("p12.recruit.draftRestored")}
                  </p>
                ) : null}
                {checking ? <p className="mt-2 text-xs font-semibold text-slate-400">…</p> : null}

                <form onSubmit={handleSubmit} className="mt-4 grid gap-3 md:grid-cols-2" data-testid="recruit-form" noValidate>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{pt("p12.recruit.labelName")} *</span>
                    <input
                      type="text"
                      dir="auto"
                      data-testid="recruit-input-name"
                      value={form.name}
                      onChange={(e) => setField("name", e.target.value)}
                      placeholder={pt("p12.recruit.phName")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{pt("p12.recruit.labelEmail")} *</span>
                    <input
                      type="email"
                      dir="auto"
                      data-testid="recruit-input-email"
                      value={form.email}
                      onChange={(e) => setField("email", e.target.value)}
                      placeholder={pt("p12.recruit.phEmail")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{pt("p12.recruit.labelContact")}</span>
                    <input
                      type="text"
                      dir="auto"
                      data-testid="recruit-input-contact"
                      value={form.contact}
                      onChange={(e) => setField("contact", e.target.value)}
                      placeholder={pt("p12.recruit.phContact")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-black text-slate-700">{pt("p12.recruit.labelCountry")} *</span>
                      <input
                        type="text"
                        dir="auto"
                        data-testid="recruit-input-country"
                        value={form.country}
                        onChange={(e) => setField("country", e.target.value)}
                        placeholder={DEFAULT_COUNTRY}
                        className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-xs font-black text-slate-700">{pt("p12.recruit.labelTimezone")}</span>
                      <input
                        type="text"
                        dir="auto"
                        data-testid="recruit-input-timezone"
                        value={form.timezone}
                        onChange={(e) => setField("timezone", e.target.value)}
                        placeholder="GMT+6:30 (Myanmar)"
                        className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{pt("p12.recruit.labelLevel")}</span>
                    <select
                      data-testid="recruit-input-level"
                      value={form.korean_level}
                      onChange={(e) => setField("korean_level", e.target.value)}
                      className="w-full rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    >
                      <option value="">—</option>
                      {RECRUIT_LEVEL_KEYS.map((k) => (
                        <option key={k} value={k}>{pt(`p12.recruit.${RECRUIT_LEVEL_KEY_MAP[k]}`)}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-700">{pt("p12.recruit.labelGoal")}</span>
                    <input
                      type="text"
                      dir="auto"
                      data-testid="recruit-input-goal"
                      value={form.goal}
                      onChange={(e) => setField("goal", e.target.value)}
                      placeholder={pt("p12.recruit.phGoal")}
                      className="w-full rounded-xl border-2 border-slate-200 px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                    />
                  </label>

                  {/* 2026년도 수업 참여 질문 (필수 · 3개 선택지) + 주황 경고 박스 */}
                  <div data-testid="recruit-participation" className="rounded-2xl border-2 border-orange-200 bg-orange-50/60 p-3.5 md:col-span-2">
                    <p id="recruit-participation-label" className="break-keep text-xs font-black text-slate-800">
                      {pt("p12.recruit.labelParticipation2026")} *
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
                            <span className="break-keep">{pt(`p12.recruit.${PARTICIPATION_LABEL_KEY[option.id]}`)}</span>
                          </label>
                        );
                      })}
                    </div>
                    <p data-testid="recruit-participation-warning" className="mt-2 break-keep rounded-xl border-2 border-orange-300 bg-orange-100 px-3 py-2 text-xs font-black text-orange-800">
                      {pt("p12.recruit.participationWarn")}
                    </p>
                  </div>

                  <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/60 p-3.5 md:col-span-2">
                    <label className="block">
                      <span className="mb-1 block text-xs font-black text-slate-800">🎬 {pt("p12.recruit.labelVideo")} *</span>
                      <input
                        type="url"
                        dir="auto"
                        data-testid="recruit-input-video"
                        value={form.intro_video_url}
                        onChange={(e) => setField("intro_video_url", e.target.value)}
                        placeholder={pt("p12.recruit.phVideo")}
                        className="w-full rounded-xl border-2 border-amber-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-amber-400"
                      />
                    </label>
                    <p className="mt-1.5 break-keep text-xs font-black text-amber-900" data-testid="recruit-video-helper">{pt("p12.recruit.videoHelper")}</p>
                    <p className="mt-0.5 break-keep text-[11px] font-semibold text-amber-800/90">{pt("p12.recruit.videoWhy")}</p>
                  </div>

                  <label className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 md:col-span-2">
                    <input
                      type="checkbox"
                      data-testid="recruit-check-start"
                      checked={!!form.start_confirm}
                      onChange={(e) => setField("start_confirm", e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-amber-500"
                    />
                    <span className="break-keep text-xs font-bold text-slate-700">{pt("p12.recruit.checkStart")}</span>
                  </label>
                  <label className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 md:col-span-2">
                    <input
                      type="checkbox"
                      data-testid="recruit-check-push"
                      checked={!!form.push_ack}
                      onChange={(e) => setField("push_ack", e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-emerald-500"
                    />
                    <span className="break-keep text-xs font-bold text-emerald-900">🔔 {pt("p12.recruit.checkPush")}</span>
                  </label>

                  {error ? (
                    <p data-testid="recruit-form-error" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-black text-rose-700 ring-1 ring-rose-200 md:col-span-2">
                      ⚠️ {pt(`p12.recruit.${error}`)}
                    </p>
                  ) : null}

                  {gate ? (
                    <div data-testid="recruit-login-gate" className="rounded-2xl border-2 border-sky-300 bg-sky-50 p-4 md:col-span-2">
                      <p className="text-sm font-black text-sky-900">🔑 {pt("p12.recruit.loginGateTitle")}</p>
                      <p className="mt-1 break-keep text-xs font-semibold text-sky-800">{pt("p12.recruit.loginGateDesc")}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Link to={loginHref} data-testid="recruit-login-btn" className="rounded-xl bg-sky-600 px-3 py-2 text-xs font-black text-white shadow hover:bg-sky-700">
                          {pt("p12.recruit.loginGateBtn")}
                        </Link>
                        <Link to={registerHref} data-testid="recruit-register-btn" className="rounded-xl border-2 border-sky-300 bg-white px-3 py-2 text-xs font-black text-sky-800 hover:bg-sky-100">
                          {pt("p12.recruit.loginGateRegister")}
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
                      {submitting ? pt("p12.recruit.submitting") : pt("p12.recruit.submit")}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </section>

        <div className="pb-10 text-center text-[11px] font-bold text-slate-400" data-testid="recruit-mm-footer-note">
          {pt("p31.mm.footerNote")}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
