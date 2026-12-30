import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import SiteHeader from "@/components/SiteHeader";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { GRADE_BANDS } from "@/lib/levelExam";
import {
  CAREER_CATEGORIES,
  CAREER_CERT_HREF,
  CAREER_CONDITIONS,
  CAREER_GLOBAL_LINKS,
  CAREER_PORTALS,
  CAREER_PRACTICE_PATH,
  KOREAN_LEVELS,
  KOREAN_LEVEL_LABEL_KEYS,
  REGION_GROUPS,
  VISA_GROUPS,
  countryOptions,
  filterJobs,
  isJobClosed,
  jobDDay,
  kstTodayString,
  mergeJobs,
  regionGroupOf,
  sigunguOf,
} from "@/lib/careerCenter";
import {
  computeMyCareerSnapshot,
  loadAutoJobs,
  loadCareerCenters,
  loadCareerSupport,
  loadJobs,
  loadMyCareerProfile,
  loadPublicTalentPool,
  saveMyCareerProfile,
  submitCareerInquiry,
} from "@/lib/careerCenterService";
import { describeVideoLink } from "@/lib/recruit2027";

const EMPTY_FORM = { company_name: "", contact_name: "", contact_email: "", contact_phone: "", message: "" };
const EMPTY_PROFILE = { display_name: "", nationality: "", fields: [], intro_video_url: "", public_consent: false };

/**
 * 💼 말문클릭 취업센터 (가칭) — #/career-center
 *   ① 검증된 2027 인재 풀: 시험 60점+ + 성실 학습 + 2027 승인 + 본인 공개 동의(ON) 학생만 카드 노출.
 *      카드에는 별명·국적·가능 분야·K등급·TOPIK 예상·출석/완주 배지·30초 영상 링크만 — 전화번호·이메일·주소 절대 비공개.
 *   ② 기업 [면접 문의 요청] → career_inquiries 등록 → 관리자 #/admin?section=career 에서만 확인·연결.
 *   ③ 한국기업·외국인 구인구직 공고 보드(관리자 직접 등록) — 카테고리·나라 필터 + 원본 지원 링크.
 *   ④ 로그인한 학생: 내 인재 카드 설정(공개 동의 기본 OFF).
 */
export default function CareerCenterPage() {
  const { user, isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const uid = isAuthenticated ? user?.id || "" : "";

  const [pool, setPool] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState("all");
  const [countryFilter, setCountryFilter] = useState("all");
  // 3개 큰 알약 필터 (한국어 레벨 · 지역 · 비자) — 한 줄에 하나만, 줄끼리는 AND
  const [levelFilter, setLevelFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [visaFilter, setVisaFilter] = useState("all");
  // 마감된 공고는 기본 숨김 — 체크하면 다시 보임
  const [includeClosed, setIncludeClosed] = useState(false);
  // 🔎 상단 4탭 — ①외국인 채용 ②지원정책·비자·교원 ③외국인·다문화 센터 ④해외·원격 공식 링크
  const [tab, setTab] = useState("jobs");
  const [supportItems, setSupportItems] = useState([]);
  const [centers, setCenters] = useState([]);
  const [sigunguFilter, setSigunguFilter] = useState("all");
  const [centerSigungu, setCenterSigungu] = useState("all");

  const [inquiryTalent, setInquiryTalent] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [snapshot, setSnapshot] = useState(null);
  const [profileDraft, setProfileDraft] = useState(EMPTY_PROFILE);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState("");

  const loadPublic = useCallback(async () => {
    setLoading(true);
    try {
      const [talent, manualJobs, autoJobs, support, centerList] = await Promise.all([
        loadPublicTalentPool(),
        loadJobs(),
        loadAutoJobs(),
        loadCareerSupport(),
        loadCareerCenters(),
      ]);
      setPool(talent || []);
      // 자동 수집(auto.json) + 관리자 수동 공고 통합 — 같은 공고는 수동 공고가 이긴다
      setJobs(mergeJobs(autoJobs || [], manualJobs || []));
      setSupportItems(support || []);
      setCenters(centerList || []);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMine = useCallback(async () => {
    if (!uid) { setSnapshot(null); setProfileDraft(EMPTY_PROFILE); return; }
    try {
      const snap = await computeMyCareerSnapshot(uid, { email: user?.email || "" });
      setSnapshot(snap);
      const p = snap.profile || null;
      setProfileDraft(p ? {
        display_name: p.display_name || "",
        nationality: p.nationality || "",
        fields: p.fields || [],
        intro_video_url: p.intro_video_url || "",
        public_consent: p.public_consent === true,
      } : { ...EMPTY_PROFILE, display_name: (snap.talent && snap.talent.hasAttempt ? "" : "") });
    } catch (e) {
      setSnapshot(null);
    }
  }, [uid, user?.email]);

  useEffect(() => { loadPublic(); }, [loadPublic]);
  useEffect(() => { loadMine(); }, [loadMine]);

  const gradeLabelOf = (gradeId, fallback = "") => {
    const band = GRADE_BANDS.find((b) => b.id === gradeId);
    return band ? t(band.nameKey) : fallback || gradeId;
  };
  const topikLabelOf = (est) => {
    if (!est || !est.grade) return "—";
    return est.estimated ? t("p18.career.topikGrade", { n: est.grade }) : t("p18.career.topikExact", { n: est.grade });
  };

  const countries = useMemo(() => countryOptions(jobs), [jobs]);
  const todayKst = kstTodayString();
  const baseVisibleJobs = useMemo(
    () => filterJobs(jobs, {
      category: catFilter,
      country: countryFilter,
      koreanLevel: levelFilter,
      region: regionFilter,
      visa: visaFilter,
      includeClosed,
      todayKst,
    }),
    [jobs, catFilter, countryFilter, levelFilter, regionFilter, visaFilter, includeClosed, todayKst]
  );
  // 🏙️ 시군 필터 ("경기 화성시" → "화성시") — 지역 알약(경기/서울…)과 별개로 한 시군만 고를 수 있다.
  const sigunguOptions = useMemo(() => {
    const m = new Map();
    jobs.forEach((j) => { const sg = sigunguOf(j.region); if (sg) m.set(sg, (m.get(sg) || 0) + 1); });
    return [...m.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], "ko"));
  }, [jobs]);
  const visibleJobs = useMemo(
    () => (sigunguFilter === "all" ? baseVisibleJobs : baseVisibleJobs.filter((j) => sigunguOf(j.region) === sigunguFilter)),
    [baseVisibleJobs, sigunguFilter]
  );

  // 🛂 지원정책·비자·교원 / 🏠 외국인·다문화 센터
  const policyItems = useMemo(() => supportItems.filter((x) => x.kind === "policy"), [supportItems]);
  const publicItems = useMemo(() => supportItems.filter((x) => x.kind === "public"), [supportItems]);
  const centerSigunguOptions = useMemo(() => {
    const m = new Map();
    centers.forEach((c) => { if (c.sigungu) m.set(c.sigungu, (m.get(c.sigungu) || 0) + 1); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "ko"));
  }, [centers]);
  const visibleCenters = useMemo(
    () => (centerSigungu === "all" ? centers : centers.filter((c) => c.sigungu === centerSigungu)),
    [centers, centerSigungu]
  );

  const activePillCount = [levelFilter, regionFilter, visaFilter].filter((v) => v !== "all").length + (sigunguFilter !== "all" ? 1 : 0);
  const resetPills = () => {
    setLevelFilter("all");
    setRegionFilter("all");
    setVisaFilter("all");
    setSigunguFilter("all");
  };
  // 🔎 상단 4탭 — 초1·70대도 3초에 고르는 큰 버튼 (건수 배지는 탭 안에서 바로 보인다)
  const TABS = [
    { id: "jobs", emoji: "💼", labelKey: "p18.career.tabJobs", count: jobs.length },
    { id: "support", emoji: "🛂", labelKey: "p18.career.tabSupport", count: supportItems.length },
    { id: "centers", emoji: "🏠", labelKey: "p18.career.tabCenters", count: centers.length },
    { id: "global", emoji: "🌍", labelKey: "p18.career.tabGlobal", count: null },
  ];
  const renderPillRow = (rowId, emoji, titleKey, options, value, onChange) => (
    <div data-testid={`career-pill-row-${rowId}`} className="mt-3">
      <p className="text-xs font-black text-slate-600">{emoji} {t(titleKey)}</p>
      <div role="group" aria-label={t(titleKey)} className="mt-1 flex flex-wrap gap-2">
        {options.map((opt) => {
          const on = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              data-testid={`career-pill-${rowId}-${opt.id}`}
              aria-pressed={on ? "true" : "false"}
              data-selected={on ? "1" : "0"}
              onClick={() => onChange(opt.id)}
              className={`min-h-[48px] shrink-0 whitespace-nowrap rounded-full border-2 px-5 text-sm font-black transition ${on ? "border-violet-600 bg-violet-600 text-white shadow" : "border-slate-200 bg-white text-slate-700 hover:border-violet-300"}`}
            >
              {on ? `✓ ${t(opt.labelKey)}` : t(opt.labelKey)}
            </button>
          );
        })}
      </div>
    </div>
  );

  const openInquiry = (card) => {
    setInquiryTalent(card);
    setForm({ ...EMPTY_FORM, contact_email: user?.email || "" });
    setFormError("");
    setSubmitted(false);
  };
  const closeInquiry = () => { setInquiryTalent(null); setSubmitted(false); setFormError(""); };

  const handleSubmitInquiry = async () => {
    if (submitting) return;
    setFormError("");
    if (!uid) { setFormError(t("p18.career.inquiryLoginNeeded")); return; }
    setSubmitting(true);
    try {
      const res = await submitCareerInquiry(uid, {
        talentUid: inquiryTalent?.uid || "",
        talentName: inquiryTalent?.display_name || "",
        form,
        email: user?.email || "",
      });
      if (!res.ok) {
        const f = res.fields || [];
        if (f.includes("contact_email")) setFormError(t("p18.career.inquiryErrorEmail"));
        else if (res.error === "invalid") setFormError(t("p18.career.inquiryErrorRequired"));
        else setFormError(t("p18.career.inquiryErrorFail"));
        return;
      }
      setSubmitted(true);
    } catch (e) {
      setFormError(t("p18.career.inquiryErrorFail"));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleField = (id) => {
    setProfileDraft((prev) => {
      const cur = Array.isArray(prev.fields) ? prev.fields : [];
      return { ...prev, fields: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
    });
    setProfileNotice("");
  };

  const handleSaveProfile = async () => {
    if (savingProfile || !uid) return;
    setSavingProfile(true);
    setProfileNotice("");
    try {
      const res = await saveMyCareerProfile(uid, profileDraft, snapshot);
      if (!res.ok) {
        setProfileNotice(t("p18.career.myCardSaveError"));
        return;
      }
      setProfileNotice(t("p18.career.myCardSaved"));
      await Promise.all([loadPublic(), loadMine()]);
      setProfileNotice(t("p18.career.myCardSaved"));
    } finally {
      setSavingProfile(false);
    }
  };

  const talent = snapshot?.talent || null;
  const req = talent || { bestScore: 0, attendance: { ratePct: 0 }, completedCourses: 0, approved: false };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50">
      <SiteHeader />
      {/* 📱 오른쪽 플로팅 버튼(채팅·전화)이 포털 카드 글씨를 가리지 않도록 작은 화면에서만 오른쪽 안전 여백(68px = 버튼 56 + 여백 10 + 2)을 둔다.
          (1280px 이상에서는 내용이 가운데 정렬되어 버튼과 겹치지 않으므로 원래 여백으로 돌린다.) */}
      <div data-testid="career-center" data-loaded={loading ? "0" : "1"} data-talent-count={pool.length} className="mx-auto max-w-5xl pl-4 pr-[68px] py-8 md:py-12 xl:pr-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link to="/my-learning" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-black text-slate-600 hover:border-violet-300 hover:text-violet-700">
            ← {t("p18.certificate.goMyLearning")}
          </Link>
          <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800">{t("p18.career.verifiedBadge")}</span>
        </div>

        <div className="mt-4 text-center">
          <h1 className="text-2xl font-black tracking-tight text-slate-900 md:text-3xl">{t("p18.career.title")}</h1>
          <p className="mx-auto mt-2 max-w-3xl break-keep text-sm font-semibold text-slate-600">{t("p18.career.subtitle")}</p>
        </div>

        {/* 고정 법적 고지 (한·영) — 채용·알선 주체 아님 · 무료 정보 서비스 */}
        <div data-testid="career-disclaimer" className="mx-auto mt-4 max-w-3xl rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-center text-xs font-bold leading-relaxed text-amber-900">
          <span>⚖️ {t("p18.career.disclaimer")}</span>
          <a href={CAREER_CERT_HREF} target="_blank" rel="noreferrer" data-testid="career-cert-link" className="ml-1 inline-block break-keep font-black text-indigo-700 underline">{t("p18.career.certGuideLink")}</a>
        </div>

        {/* 🔎 상단 4탭 — 초1·70대도 3초에 고르는 큰 버튼 */}
        <section data-testid="career-explore" className="mt-6">
          <p className="text-center text-sm font-black text-slate-800">{t("p18.career.tabsTitle")}</p>
          <div role="tablist" aria-label={t("p18.career.tabsTitle")} className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-4">
            {TABS.map((tb) => {
              const on = tab === tb.id;
              return (
                <button
                  key={tb.id}
                  type="button"
                  role="tab"
                  aria-selected={on ? "true" : "false"}
                  data-testid={`career-tab-${tb.id}`}
                  data-active={on ? "1" : "0"}
                  onClick={() => setTab(tb.id)}
                  className={`flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-2 py-2 text-center transition ${on ? "border-violet-600 bg-violet-600 text-white shadow" : "border-slate-200 bg-white text-slate-700 hover:border-violet-300"}`}
                >
                  <span className="text-xl leading-none">{tb.emoji}</span>
                  <span className="break-keep text-[13px] font-black leading-tight">{t(tb.labelKey)}</span>
                  {tb.count !== null ? (
                    <span data-testid={`career-tab-count-${tb.id}`} className={`rounded-full px-2 text-[11px] font-black ${on ? "bg-white/25 text-white" : "bg-violet-50 text-violet-700"}`}>{t("p18.career.tabCountUnit", { n: tb.count })}</span>
                  ) : null}
                </button>
              );
            })}
          </div>

          {tab === "jobs" ? (
        <section data-testid="career-jobs" className="mt-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-slate-900">📢 {t("p18.career.jobsTitle")}</h2>
              <p className="mt-0.5 break-keep text-xs font-bold text-slate-500">{t("p18.career.jobsDesc")}</p>
            </div>
            <span data-testid="career-jobs-count" className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800">{t("p18.career.tabCountUnit", { n: visibleJobs.length })}</span>
          </div>

          {/* 🗣️📍🛂 3개 큰 알약 필터 (초1도 1탭) — 한 줄에 하나만, 줄끼리는 AND */}
          <div data-testid="career-pill-filters" className="mt-3 rounded-2xl border-2 border-violet-200 bg-white p-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <p className="text-sm font-black text-slate-800">{t("p18.career.filterTitle")}</p>
              <p className="text-[11px] font-bold text-slate-500">{t("p18.career.filterHint")}</p>
            </div>
            {renderPillRow("level", "🗣️", "p18.career.levelTitle", KOREAN_LEVELS, levelFilter, setLevelFilter)}
            {renderPillRow("region", "📍", "p18.career.regionTitle", REGION_GROUPS, regionFilter, setRegionFilter)}
            {renderPillRow("visa", "🛂", "p18.career.visaTitle", VISA_GROUPS, visaFilter, setVisaFilter)}
            {/* 🏙️ 시군 고르기 — 경기 31개 시군 중 한 곳만 골라 보기 */}
            <div data-testid="career-sigungu-row" className="mt-3">
              <label htmlFor="career-sigungu" className="text-xs font-black text-slate-600">🏙️ {t("p18.career.sigunguTitle")}</label>
              <select
                id="career-sigungu"
                data-testid="career-sigungu-filter"
                value={sigunguFilter}
                onChange={(e) => setSigunguFilter(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-black text-slate-800 md:max-w-sm"
              >
                <option value="all">{t("p18.career.sigunguAll")} ({jobs.length})</option>
                {sigunguOptions.map(([sg, n]) => <option key={sg} value={sg}>{sg} ({n})</option>)}
              </select>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              {activePillCount > 0 ? (
                <button
                  type="button"
                  data-testid="career-filter-reset"
                  onClick={resetPills}
                  className="inline-flex min-h-[44px] items-center rounded-full border-2 border-slate-300 bg-slate-50 px-4 text-xs font-black text-slate-700 hover:border-violet-300 hover:text-violet-700"
                >
                  ↺ {t("p18.career.filterReset")}
                </button>
              ) : null}
              <span data-testid="career-visible-count" className="ml-auto text-xs font-black text-violet-700">{t("p18.career.filterCount", { n: visibleJobs.length })}</span>
            </div>
          </div>

          {/* 기존 상세 필터(분야·나라·마감 포함) — 알약 아래에 그대로 유지 */}
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3">
            <p className="w-full text-[11px] font-black text-slate-500">{t("p18.career.moreFilters")}</p>
            <label className="text-[11px] font-black text-slate-500" htmlFor="career-cat">{t("p18.career.filterCategory")}</label>
            <select id="career-cat" data-testid="career-filter-category" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-2 text-xs font-black text-slate-700">
              <option value="all">{t("p18.career.filterAll")}</option>
              {CAREER_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.emoji} {t(c.key)}</option>)}
            </select>
            <label className="ml-2 text-[11px] font-black text-slate-500" htmlFor="career-country">{t("p18.career.filterCountry")}</label>
            <select id="career-country" data-testid="career-filter-country" value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-2 text-xs font-black text-slate-700">
              <option value="all">{t("p18.career.filterAll")}</option>
              {countries.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <span className="ml-auto text-xs font-black text-slate-500">{visibleJobs.length}</span>
            <label data-testid="career-job-include-closed-label" className="flex w-full cursor-pointer items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11.5px] font-black text-slate-600 ring-1 ring-slate-200 sm:w-auto">
              <input
                type="checkbox"
                data-testid="career-job-include-closed"
                checked={includeClosed}
                onChange={(e) => setIncludeClosed(e.target.checked)}
                className="h-4 w-4 accent-violet-600"
              />
              {t("p18.career.jobIncludeClosed")}
            </label>
          </div>

          {loading ? (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-400">…</div>
          ) : visibleJobs.length === 0 ? (
            <div data-testid="career-jobs-empty" className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm font-bold text-slate-500">{t("p18.career.jobsEmpty")}</div>
          ) : (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {visibleJobs.map((job) => {
                const c = CAREER_CATEGORIES.find((x) => x.id === job.category);
                const closed = isJobClosed(job, todayKst);
                const dd = jobDDay(job, todayKst);
                const levelKey = KOREAN_LEVEL_LABEL_KEYS[job.korean_level];
                const levelText = levelKey ? t(levelKey) : "";
                const visaText = (job.visa_tags || [])
                  .map((tag) => (tag === "무관" ? t("p18.career.visaNoneLabel") : tag))
                  .join(" / ");
                return (
                  <article key={job.id} data-testid="career-job-card" data-id={job.id} data-category={job.category} data-country={job.country} data-closed={closed ? "1" : "0"} data-status={closed ? "closed" : "open"} data-auto={job.auto ? "1" : "0"} data-level={job.korean_level || "unknown"} data-visa={(job.visa_tags || []).join(",")} data-region-group={regionGroupOf(job.region)} className={`flex flex-col rounded-2xl border p-4 shadow-sm ${closed ? "border-slate-200 bg-slate-100/70" : "border-slate-200 bg-white"}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        data-testid="career-job-status"
                        data-status={closed ? "closed" : "open"}
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-black ${closed ? "bg-slate-200 text-slate-600" : "bg-emerald-100 text-emerald-700"}`}
                      >
                        {closed ? `⛔ ${t("p18.career.jobStatusClosed")}` : `🟢 ${t("p18.career.jobStatusOpen")}`}
                      </span>
                      {!closed && dd !== null ? (
                        <span data-testid="career-job-dday" className="rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-black text-rose-600">
                          {t("p18.career.jobDday", { n: Math.max(dd, 0) })}
                        </span>
                      ) : null}
                      <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-black ${closed ? "bg-slate-200 text-slate-500" : "bg-sky-100 text-sky-700"}`}>{c ? `${c.emoji} ${t(c.key)}` : job.category}</span>
                      {job.country ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-black text-slate-600">🌍 {job.country}</span> : null}
                      {job.auto ? <span data-testid="career-job-auto-badge" className="rounded-full bg-violet-100 px-2 py-0.5 text-[10.5px] font-black text-violet-700">🤖 {t("p18.career.autoBadge")}</span> : null}
                    </div>
                    <h3 className={`mt-2 break-keep text-base font-black ${closed ? "text-slate-500" : "text-slate-900"}`}>{job.title}</h3>
                    <p className="mt-0.5 text-xs font-bold text-slate-500">{job.company}{job.region ? ` · ${job.region}` : ""}</p>
                    {(levelText || visaText || job.salary_summary) ? (
                      <div data-testid="career-job-tags" className="mt-2 flex flex-wrap gap-1.5">
                        {levelText ? <span data-level={job.korean_level} className="rounded-full bg-fuchsia-50 px-2 py-0.5 text-[11px] font-black text-fuchsia-700">🗣️ {levelText}</span> : null}
                        {visaText ? <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-black text-sky-700">🛂 {visaText}</span> : null}
                        {job.salary_summary ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-700">💰 {t("p18.career.salaryLabel")}: {job.salary_summary}</span> : null}
                      </div>
                    ) : null}
                    {job.description ? <p className="mt-2 break-keep text-xs font-semibold text-slate-600">{job.description}</p> : null}
                    <div className="mt-auto pt-3">
                      {job.deadline ? <p className={`text-[11px] font-black ${closed ? "text-slate-400" : "text-rose-600"}`}>{t("p18.career.jobDeadline", { date: job.deadline })}</p> : null}
                      {job.source ? <p className="text-[10.5px] font-bold text-slate-400">{t("p18.career.jobSource", { source: job.source })}{job.auto ? ` · ${t("p18.career.sourceNote")}` : ""}</p> : null}
                      {closed ? (
                        <span data-testid="career-job-closed-note" className="mt-1 inline-block rounded-lg bg-slate-200 px-2 py-1 text-xs font-black text-slate-600">
                          ⛔ {t("p18.career.jobClosedNote")}
                        </span>
                      ) : (job.apply_url || job.source_url) ? (
                        <a href={job.apply_url || job.source_url} target="_blank" rel="noreferrer" data-testid="career-job-apply" className="mt-1 inline-block text-xs font-black text-indigo-600 underline">{t("p18.career.jobApply")}</a>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
          ) : null}

          {tab === "support" ? (
            <div data-testid="career-panel-support" data-count={supportItems.length} className="mt-4 rounded-3xl border-2 border-violet-200 bg-white p-4 shadow-sm md:p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black text-slate-900">{t("p18.career.supportTitle")}</h2>
                  <p className="mt-0.5 break-keep text-xs font-bold text-slate-500">{t("p18.career.supportDesc")}</p>
                </div>
                <span data-testid="career-support-count" className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800">{t("p18.career.supportCount", { n: supportItems.length })}</span>
              </div>
              {loading ? (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-400">…</div>
              ) : supportItems.length === 0 ? (
                <div data-testid="career-support-empty" className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm font-bold text-slate-500">{t("p18.career.supportEmpty")}</div>
              ) : (
                <div className="mt-3 space-y-4">
                  {[
                    { key: "policy", titleKey: "p18.career.supportPolicyTitle", items: policyItems },
                    { key: "public", titleKey: "p18.career.supportPublicTitle", items: publicItems },
                  ].map((group) => (group.items.length === 0 ? null : (
                    <div key={group.key} data-testid={`career-support-group-${group.key}`} data-count={group.items.length}>
                      <h3 className="text-sm font-black text-slate-800">{t(group.titleKey)} <span className="text-violet-700">({group.items.length})</span></h3>
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        {group.items.map((it) => (
                          <article key={it.id} data-testid="career-support-card" data-kind={it.kind} className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50 p-3">
                            <h4 className="break-keep text-sm font-black text-slate-900">{it.title}</h4>
                            <p className="mt-1 break-keep text-[11px] font-bold text-slate-500">{it.org}{it.region ? ` · 📍 ${it.region}` : ""}</p>
                            <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                              {it.deadline ? (
                                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-black text-rose-600">{t("p18.career.jobDeadline", { date: it.deadline })}</span>
                              ) : (
                                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-700">{t("p18.career.supportAlways")}</span>
                              )}
                              <a href={it.url} target="_blank" rel="noreferrer" data-testid="career-support-link" className="inline-flex min-h-[40px] items-center text-xs font-black text-indigo-600 underline">{t("p18.career.jobApply")}</a>
                            </div>
                          </article>
                        ))}
                      </div>
                    </div>
                  )))}
                </div>
              )}
            </div>
          ) : null}

          {tab === "centers" ? (
            <div data-testid="career-panel-centers" data-count={visibleCenters.length} className="mt-4 rounded-3xl border-2 border-violet-200 bg-white p-4 shadow-sm md:p-5">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-lg font-black text-slate-900">{t("p18.career.centersTitle")}</h2>
                  <p className="mt-0.5 break-keep text-xs font-bold text-slate-500">{t("p18.career.centersDesc")}</p>
                </div>
                <span data-testid="career-centers-count" className="rounded-full bg-violet-100 px-3 py-1 text-xs font-black text-violet-800">{t("p18.career.centersCount", { n: centers.length })}</span>
              </div>
              <label htmlFor="career-center-sigungu" className="mt-3 block text-xs font-black text-slate-600">📍 {t("p18.career.sigunguTitle")}</label>
              <select
                id="career-center-sigungu"
                data-testid="career-center-sigungu-filter"
                value={centerSigungu}
                onChange={(e) => setCenterSigungu(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-black text-slate-800 md:max-w-sm"
              >
                <option value="all">{t("p18.career.sigunguAll")} ({centers.length})</option>
                {centerSigunguOptions.map(([sg, n]) => <option key={sg} value={sg}>{sg} ({n})</option>)}
              </select>
              {loading ? (
                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-400">…</div>
              ) : visibleCenters.length === 0 ? (
                <div data-testid="career-centers-empty" className="mt-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm font-bold text-slate-500">{t("p18.career.centerEmpty")}</div>
              ) : (
                <div className="mt-3 grid gap-2 md:grid-cols-2">
                  {visibleCenters.map((c) => (
                    <article key={c.id} data-testid="career-center-card" data-kind={c.kind} data-sigungu={c.sigungu} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-black ${c.kind === "foreigner" ? "bg-sky-100 text-sky-700" : "bg-emerald-100 text-emerald-700"}`}>
                          {c.kind === "foreigner" ? `🏠 ${t("p18.career.centerKindForeigner")}` : `👪 ${t("p18.career.centerKindFamily")}`}
                        </span>
                        {c.sigungu ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-black text-slate-600">📍 {c.sigungu}</span> : null}
                      </div>
                      <h3 className="mt-2 break-keep text-base font-black text-slate-900">{c.name}</h3>
                      <p className="mt-1 break-keep text-xs font-semibold text-slate-600">{c.address}</p>
                      {c.phone ? (
                        <a href={`tel:${c.phone}`} data-testid="career-center-phone" className="mt-2 inline-flex min-h-[44px] w-fit items-center rounded-xl bg-violet-600 px-3 text-sm font-black text-white hover:bg-violet-700">
                          📞 {c.phoneDisplay} · {t("p18.career.centerCall")}
                        </a>
                      ) : null}
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {tab === "global" ? (
            <div data-testid="career-panel-global" className="mt-4 rounded-3xl border-2 border-violet-200 bg-white p-4 shadow-sm md:p-5">
              <h2 className="text-lg font-black text-slate-900">{t("p18.career.globalTitle")}</h2>
              <p className="mt-0.5 break-keep text-xs font-bold text-slate-500">{t("p18.career.globalDesc")}</p>
              <div data-testid="career-global-notice" className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold leading-relaxed text-amber-900">
                {t("p18.career.globalNotice")}
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {CAREER_GLOBAL_LINKS.map((g) => (
                  <article key={g.id} data-testid={`career-global-card-${g.id}`} className="flex flex-col rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm">
                    <h3 className="break-keep text-base font-black text-slate-900">{t(g.nameKey)}</h3>
                    <p className="mt-1 break-keep text-xs font-semibold text-slate-600">{t(g.descKey)}</p>
                    <div className="mt-auto pt-3">
                      <a
                        href={g.url}
                        target="_blank"
                        rel="noreferrer"
                        data-testid={`career-global-link-${g.id}`}
                        data-url={g.url}
                        className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-4 text-xs font-black text-white hover:bg-slate-700"
                      >
                        {t("p18.career.globalGo")}
                      </a>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </section>

        {/* ② 공식 외국인 채용 포털 5곳 바로가기 (outbound link · ₩0 · 2026-12-29 HTTP 200 확인) */}
        <section data-testid="career-portals" className="mt-8">
          <h2 className="text-lg font-black text-slate-900">🌐 {t("p18.career.portalsTitle")}</h2>
          <p className="mt-0.5 break-keep text-xs font-bold text-slate-500">{t("p18.career.portalsDesc")}</p>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {CAREER_PORTALS.map((portal) => (
              <article key={portal.id} data-testid={`career-portal-${portal.id}`} className="flex flex-col rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="break-keep text-base font-black text-slate-900">{t(portal.nameKey)}</h3>
                <p className="mt-1 break-keep text-xs font-semibold text-slate-600">{t(portal.descKey)}</p>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  <a
                    href={portal.url}
                    target="_blank"
                    rel="noreferrer"
                    data-testid={`career-portal-link-${portal.id}`}
                    data-url={portal.url}
                    className="inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-4 text-xs font-black text-white hover:bg-slate-700"
                  >
                    {t("p18.career.portalGo")}
                  </a>
                  <Link
                    to={CAREER_PRACTICE_PATH}
                    data-testid={`career-portal-practice-${portal.id}`}
                    className="inline-flex min-h-[44px] items-center rounded-xl border-2 border-violet-300 bg-violet-50 px-4 text-xs font-black text-violet-800 hover:bg-violet-100"
                  >
                    🎤 {t("p18.career.portalPractice")}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* ① 검증된 2027 인재 */}
        <section data-testid="career-talents" className="mt-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black text-slate-900">🏅 {t("p18.career.talentTitle")}</h2>
            <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-violet-700 ring-1 ring-violet-200">{t("p18.career.talentCount", { n: pool.length })}</span>
          </div>
          {loading ? (
            <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-6 text-sm font-bold text-slate-400">…</div>
          ) : pool.length === 0 ? (
            <div data-testid="career-talent-empty" className="mt-3 rounded-2xl border border-dashed border-violet-200 bg-white p-6 text-center text-sm font-bold text-slate-500">{t("p18.career.talentEmpty")}</div>
          ) : (
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              {pool.map((card) => (
                <article key={card.uid} data-testid="career-talent-card" data-uid={card.uid} className="flex flex-col rounded-2xl border-2 border-violet-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-black text-slate-900">{card.display_name}</h3>
                      <p className="mt-0.5 text-xs font-bold text-slate-500">{t("p18.career.nationalityLabel")}: {card.nationality || "—"}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-violet-100 px-2.5 py-0.5 text-[10.5px] font-black text-violet-700">{card.grade} {gradeLabelOf(card.grade, card.grade_label)}</span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(card.fields || []).map((f) => {
                      const c = CAREER_CATEGORIES.find((x) => x.id === f);
                      return <span key={f} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-black text-slate-600">{c ? `${c.emoji} ${t(c.key)}` : f}</span>;
                    })}
                  </div>

                  <div className="mt-2 text-xs font-bold text-slate-600">
                    {t("p18.career.topikLabel")}: <span className="font-black text-violet-700">{topikLabelOf(card.topik_estimate)}</span>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1.5" data-testid="career-talent-badges">
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-black text-emerald-700">{t("p18.career.studyDaysBadge", { n: card.badges.study_days })}</span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-black text-emerald-700">{t("p18.career.coursesBadge", { n: card.badges.completed_courses })}</span>
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-black text-amber-800">{t("p18.career.attendanceBadge", { n: card.badges.attendance_rate_pct })}</span>
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-black text-sky-700">{t("p18.career.examBadge", { n: card.badges.exam_score })}</span>
                  </div>

                  <div className="mt-3">
                    {card.intro_video_url && describeVideoLink(card.intro_video_url).kind !== "empty" ? (
                      <a href={card.intro_video_url} target="_blank" rel="noreferrer" data-testid="career-talent-video" className="text-xs font-black text-indigo-600 underline">🎬 {t("p18.career.introVideo")} ↗</a>
                    ) : (
                      <span className="text-xs font-bold text-slate-400">🎬 {t("p18.career.noVideo")}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="career-inquiry-open"
                    onClick={() => openInquiry(card)}
                    className="mt-3 min-h-[48px] w-full rounded-2xl bg-violet-600 px-4 text-sm font-black text-white shadow hover:bg-violet-700"
                  >
                    📨 {t("p18.career.inquiryBtn")}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* ④ 내 인재 카드 설정 (로그인한 학생) */}
        <section data-testid="career-my-card" className="mt-8 rounded-3xl border-2 border-violet-200 bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-slate-900">🪪 {t("p18.career.myCardTitle")}</h2>
              <p className="mt-0.5 max-w-2xl break-keep text-xs font-bold text-slate-500">{t("p18.career.myCardDesc")}</p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-black text-emerald-700">🔒 {t("p18.career.myCardPrivacy")}</span>
          </div>

          {!uid ? (
            <div data-testid="career-login-needed" className="mt-4 rounded-2xl bg-slate-50 p-4 text-center">
              <p className="text-sm font-bold text-slate-600">{t("p18.career.myCardLoginNeeded")}</p>
              <Link to="/login?returnTo=/career-center" className="mt-2 inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-4 text-sm font-black text-white">{t("p18.career.myCardGoLogin")} →</Link>
            </div>
          ) : (
            <>
              {/* 자격 현황 */}
              <div data-testid="career-eligibility" data-eligible={talent && talent.eligible ? "1" : "0"} className={`mt-4 rounded-2xl border-2 p-3 ${talent && talent.eligible ? "border-emerald-300 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
                <p className={`text-sm font-black ${talent && talent.eligible ? "text-emerald-800" : "text-amber-800"}`}>
                  {talent && talent.eligible ? t("p18.career.myCardEligible") : t("p18.career.myCardNotEligible")}
                </p>
                <div className="mt-2 grid gap-2 text-xs font-black sm:grid-cols-2 lg:grid-cols-4">
                  <span data-testid="career-req-exam" data-met={req.bestScore >= CAREER_CONDITIONS.passScore ? "1" : "0"} className="rounded-xl bg-white px-3 py-2 text-slate-700 ring-1 ring-slate-200">
                    📝 {t("p18.career.myCardReqExam", { score: req.bestScore || 0 })}
                  </span>
                  <span data-testid="career-req-attendance" data-met={req.attendance && req.attendance.ratePct >= CAREER_CONDITIONS.attendanceRatePct ? "1" : "0"} className="rounded-xl bg-white px-3 py-2 text-slate-700 ring-1 ring-slate-200">
                    🔥 {t("p18.career.myCardReqAttendance", { rate: (req.attendance && req.attendance.ratePct) || 0 })}
                  </span>
                  <span data-testid="career-req-courses" data-met={req.completedCourses >= CAREER_CONDITIONS.minCompletedCourses ? "1" : "0"} className="rounded-xl bg-white px-3 py-2 text-slate-700 ring-1 ring-slate-200">
                    🎯 {t("p18.career.myCardReqCourses", { done: req.completedCourses || 0 })}
                  </span>
                  <span data-testid="career-req-approval" data-met={req.approved ? "1" : "0"} className="rounded-xl bg-white px-3 py-2 text-slate-700 ring-1 ring-slate-200">
                    🎓 {t("p18.career.myCardReqApproval")}
                  </span>
                </div>
                {snapshot && snapshot.approval && snapshot.approval.approved === false ? (
                  <p className="mt-2 text-xs font-black text-amber-800">🔒 {t("p18.career.myCardNotApproved")}</p>
                ) : null}
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div>
                  <label className="text-[11px] font-black text-slate-500" htmlFor="career-display-name">{t("p18.career.myCardDisplayName")}</label>
                  <input
                    id="career-display-name"
                    data-testid="career-display-name"
                    value={profileDraft.display_name}
                    maxLength={24}
                    onChange={(e) => { setProfileDraft((p) => ({ ...p, display_name: e.target.value })); setProfileNotice(""); }}
                    placeholder={t("p18.career.myCardDisplayNamePh")}
                    className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-violet-400"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-500" htmlFor="career-nationality">{t("p18.career.myCardNationality")}</label>
                  <input
                    id="career-nationality"
                    data-testid="career-nationality"
                    value={profileDraft.nationality}
                    maxLength={24}
                    onChange={(e) => { setProfileDraft((p) => ({ ...p, nationality: e.target.value })); setProfileNotice(""); }}
                    placeholder={t("p18.career.myCardNationalityPh")}
                    className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-violet-400"
                  />
                </div>
              </div>

              <div className="mt-3">
                <p className="text-[11px] font-black text-slate-500">{t("p18.career.myCardFields")}</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {CAREER_CATEGORIES.map((c) => {
                    const on = (profileDraft.fields || []).includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        data-testid={`career-field-${c.id}`}
                        data-on={on ? "1" : "0"}
                        onClick={() => toggleField(c.id)}
                        className={`min-h-[44px] rounded-2xl border-2 px-3 text-xs font-black transition ${on ? "border-violet-500 bg-violet-50 text-violet-800" : "border-slate-200 bg-white text-slate-600 hover:border-violet-300"}`}
                      >
                        {c.emoji} {t(c.key)}
                      </button>
                    );
                  })}
                </div>
                {(profileDraft.fields || []).length === 0 ? <p className="mt-1 text-[11px] font-bold text-slate-400">{t("p18.career.myCardFieldsNone")}</p> : null}
              </div>

              <div className="mt-3">
                <label className="text-[11px] font-black text-slate-500" htmlFor="career-video-url">{t("p18.career.myCardVideo")}</label>
                <input
                  id="career-video-url"
                  data-testid="career-video-url"
                  value={profileDraft.intro_video_url}
                  onChange={(e) => { setProfileDraft((p) => ({ ...p, intro_video_url: e.target.value })); setProfileNotice(""); }}
                  placeholder={t("p18.career.myCardVideoPh")}
                  className="mt-1 min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-white px-3 text-sm font-bold text-slate-900 outline-none focus:border-violet-400"
                />
                <p className="mt-1 text-[11px] font-bold text-slate-400">{t("p18.career.myCardVideoNote")}</p>
              </div>

              {/* 본인 공개 동의 스위치 (기본 OFF) */}
              <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 p-3 ${profileDraft.public_consent ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
                <div>
                  <p className="text-sm font-black text-slate-900">{t("p18.career.myCardConsent")}</p>
                  <p data-testid="career-consent-state" data-consent={profileDraft.public_consent ? "on" : "off"} className={`mt-0.5 text-xs font-black ${profileDraft.public_consent ? "text-emerald-700" : "text-slate-500"}`}>
                    {profileDraft.public_consent ? t("p18.career.myCardConsentOn") : t("p18.career.myCardConsentOff")}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profileDraft.public_consent}
                  data-testid="career-consent-toggle"
                  data-on={profileDraft.public_consent ? "1" : "0"}
                  onClick={() => { setProfileDraft((p) => ({ ...p, public_consent: !p.public_consent })); setProfileNotice(""); }}
                  className={`relative h-10 w-[76px] shrink-0 rounded-full transition ${profileDraft.public_consent ? "bg-emerald-500" : "bg-slate-300"}`}
                >
                  <span className={`absolute top-1 h-8 w-8 rounded-full bg-white shadow transition-all ${profileDraft.public_consent ? "left-[40px]" : "left-1"}`} />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="career-save"
                  onClick={handleSaveProfile}
                  disabled={savingProfile}
                  className="min-h-[48px] rounded-2xl bg-violet-600 px-5 text-sm font-black text-white shadow hover:bg-violet-700 disabled:opacity-50"
                >
                  {savingProfile ? t("p18.career.myCardSaving") : `💾 ${t("p18.career.myCardSave")}`}
                </button>
                {profileNotice ? <span data-testid="career-saved" className="text-xs font-black text-emerald-700">{profileNotice}</span> : null}
              </div>
            </>
          )}
        </section>
      </div>

      {/* 기업 면접 문의 모달 */}
      {inquiryTalent ? (
        <div data-testid="career-inquiry-modal" role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-black text-slate-900">📨 {t("p18.career.inquiryTitle")}</h3>
                <p className="mt-1 break-keep text-xs font-bold text-slate-500">{t("p18.career.inquiryDesc")}</p>
              </div>
              <button type="button" data-testid="career-inquiry-close" onClick={closeInquiry} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-600">{t("p18.career.inquiryClose")}</button>
            </div>

            <div className="mt-3 rounded-2xl bg-violet-50 px-3 py-2 text-xs font-black text-violet-800">
              {t("p18.career.inquiryTalent")}: {inquiryTalent.display_name} ({inquiryTalent.grade})
            </div>

            {submitted ? (
              <div data-testid="career-inquiry-done" className="mt-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-4 py-4 text-center">
                <p className="text-sm font-black text-emerald-800">✅ {t("p18.career.inquiryDone")}</p>
                <button type="button" onClick={closeInquiry} className="mt-3 min-h-[44px] rounded-xl bg-emerald-600 px-4 text-sm font-black text-white">{t("p18.career.inquiryClose")}</button>
              </div>
            ) : !uid ? (
              <div data-testid="career-inquiry-login" className="mt-4 rounded-2xl bg-amber-50 p-4 text-center">
                <p className="text-sm font-bold text-amber-800">{t("p18.career.inquiryLoginNeeded")}</p>
                <Link to="/login?returnTo=/career-center" className="mt-2 inline-flex min-h-[44px] items-center rounded-xl bg-slate-900 px-4 text-sm font-black text-white">{t("p18.career.inquiryLoginBtn")} →</Link>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <input data-testid="career-inquiry-company" value={form.company_name} onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))} placeholder={`${t("p18.career.inquiryCompany")} — ${t("p18.career.inquiryCompanyPh")}`} className="min-h-[48px] w-full rounded-xl border-2 border-slate-200 px-3 text-sm font-bold outline-none focus:border-violet-400" />
                <input data-testid="career-inquiry-contact" value={form.contact_name} onChange={(e) => setForm((f) => ({ ...f, contact_name: e.target.value }))} placeholder={`${t("p18.career.inquiryContactName")} — ${t("p18.career.inquiryContactNamePh")}`} className="min-h-[48px] w-full rounded-xl border-2 border-slate-200 px-3 text-sm font-bold outline-none focus:border-violet-400" />
                <input data-testid="career-inquiry-email" type="email" value={form.contact_email} onChange={(e) => setForm((f) => ({ ...f, contact_email: e.target.value }))} placeholder={`${t("p18.career.inquiryEmail")} — ${t("p18.career.inquiryEmailPh")}`} className="min-h-[48px] w-full rounded-xl border-2 border-slate-200 px-3 text-sm font-bold outline-none focus:border-violet-400" />
                <input data-testid="career-inquiry-phone" value={form.contact_phone} onChange={(e) => setForm((f) => ({ ...f, contact_phone: e.target.value }))} placeholder={`${t("p18.career.inquiryPhone")} — ${t("p18.career.inquiryPhonePh")}`} className="min-h-[48px] w-full rounded-xl border-2 border-slate-200 px-3 text-sm font-bold outline-none focus:border-violet-400" />
                <textarea data-testid="career-inquiry-message" value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder={t("p18.career.inquiryMessagePh")} rows={3} className="w-full rounded-xl border-2 border-slate-200 px-3 py-2 text-sm font-bold outline-none focus:border-violet-400" />
                {formError ? <p data-testid="career-inquiry-error" className="text-xs font-black text-rose-600">{formError}</p> : null}
                <button type="button" data-testid="career-inquiry-submit" onClick={handleSubmitInquiry} disabled={submitting} className="min-h-[52px] w-full rounded-2xl bg-violet-600 text-sm font-black text-white shadow hover:bg-violet-700 disabled:opacity-50">
                  {submitting ? t("p18.career.inquirySubmitting") : `📨 ${t("p18.career.inquirySubmit")}`}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
