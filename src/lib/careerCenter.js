/**
 * careerCenter.js — 💼 말문클릭 취업센터 (가칭) 순수 로직 · 브라우저/노드 공용
 *
 * 안전장치 (반드시 코드로 강제)
 *   · 인재 카드는 [본인 공개 동의] 스위치를 켠 학생만, 그리고
 *     시험 통과(60점+) + 성실 학습(자동 코스 완주율 70% · 완주 6일 이상) + 2027 정식 승인 학생만 노출.
 *   · 전화번호·이메일·실제 주소는 절대 공개하지 않는다.
 *     → 저장 전 sanitizeCareerProfile 로 허용 필드만 남기고, 연락처 패턴(이메일·전화번호)은 지운다.
 *     → 공개 카드(buildPublicTalentCard)도 허용 필드만 다시 조립한다.
 *   · 기업은 [면접 문의 요청]으로 career_inquiries 에 문의를 등록 → 관리자 화면에서만 확인·연결.
 *   · 구인구직 공고는 관리자가 직접 등록/수정/삭제(외부 자동 크롤링 금지).
 */
import { cleanEmail, normalizeVideoUrl } from "./recruit2027.js";
import { gradeForScore } from "./levelExam.js";
import { summarizeExams } from "./studentIdCard.js";
import { computeAttendance } from "./certificate2027.js";
import { aggregateLog } from "./autoStudy.js";

export const CAREER_CATEGORIES = [
  { id: "guide", emoji: "🧭", key: "p18.career.catGuide" },
  { id: "online", emoji: "💻", key: "p18.career.catOnline" },
  { id: "office", emoji: "🏢", key: "p18.career.catOffice" },
  { id: "teaching", emoji: "👩‍🏫", key: "p18.career.catTeaching" },
  { id: "service", emoji: "☕", key: "p18.career.catService" },
  { id: "other", emoji: "✨", key: "p18.career.catOther" },
];

export const CAREER_CONDITIONS = {
  passScore: 60,
  attendanceRatePct: 70,
  minCompletedCourses: 6,
};

export const CAREER_FORBIDDEN_KEYS = [
  "email", "email_address", "owner_email", "phone", "phone_number", "mobile", "tel",
  "contact", "contact_email", "contact_phone", "whatsapp", "telegram", "kakao", "kakaotalk",
  "address", "home_address", "street", "postal", "zipcode", "zip_code", "resident_number", "password",
];

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const PHONE_TOKEN_RE = /^\+?\(?\d[\d().-]{6,}\d$/;
const COUNTRY_CODE_RE = /^\+\d{1,3}$/;

/** 전화번호 토큰인지 — 숫자·(),.- 만으로 이루어졌고 숫자가 9~15자리여야 한다.
 *  URL·영상 ID(예: youtu.be/QA000000001)·ISO 날짜(2026-12-24)는 전화번호가 아니다. */
function isPhoneToken(tok) {
  const t = String(tok || "").replace(/^[,;:]+|[,;:.!?]+$/g, "");
  if (!PHONE_TOKEN_RE.test(t)) return false;
  if (/^\d{4}-\d{2}-\d{2}/.test(t)) return false;
  const digits = t.replace(/\D/g, "");
  return digits.length >= 9 && digits.length <= 15;
}

export function looksLikePhone(text) {
  const s = String(text == null ? "" : text).trim();
  if (!s || ISO_DATE_RE.test(s)) return false;
  return s.split(/\s+/).some(isPhoneToken);
}

/** 연락처 패턴(이메일·전화번호)을 지우고 길이를 자른다 */
export function stripContactText(text, maxLen = 120) {
  const noEmail = String(text == null ? "" : text).replace(EMAIL_RE, " ");
  const tokens = noEmail.split(/\s+/).filter(Boolean);
  const kept = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (isPhoneToken(t)) { i -= 0; continue; }
    if (COUNTRY_CODE_RE.test(t) && i + 1 < tokens.length && isPhoneToken(tokens[i + 1])) { i += 1; continue; }
    kept.push(t);
  }
  return kept.join(" ").trim().slice(0, maxLen);
}

/** 저장 전 허용 필드만 남긴다 — 연락처·주소 필드는 아예 통과하지 못한다 */
export function sanitizeCareerProfile(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const fields = Array.isArray(src.fields)
    ? [...new Set(src.fields.map(String).filter((f) => CAREER_CATEGORIES.some((c) => c.id === f)))].slice(0, CAREER_CATEGORIES.length)
    : [];
  return {
    display_name: stripContactText(src.display_name, 24),
    nationality: stripContactText(src.nationality, 24),
    fields,
    intro_video_url: normalizeVideoUrl(src.intro_video_url),
    public_consent: src.public_consent === true,
  };
}

/** 객체 안에 연락처 키/값(이메일·전화)이 숨어 있는지 검사 — 테스트·안전 점검용 */
export function findContactLeaks(value, path = "") {
  const leaks = [];
  if (value == null) return leaks;
  if (typeof value === "string") {
    EMAIL_RE.lastIndex = 0;
    if (EMAIL_RE.test(value)) { leaks.push(path); EMAIL_RE.lastIndex = 0; }
    else if (looksLikePhone(value)) leaks.push(path);
    return leaks;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => leaks.push(...findContactLeaks(v, `${path}[${i}]`)));
    return leaks;
  }
  if (typeof value === "object") {
    Object.entries(value).forEach(([k, v]) => {
      const p = path ? `${path}.${k}` : k;
      if (CAREER_FORBIDDEN_KEYS.includes(String(k).toLowerCase())) leaks.push(p);
      else leaks.push(...findContactLeaks(v, p));
    });
  }
  return leaks;
}

function parseTopikGrade(g) {
  const m = /([1-6])/.exec(String(g || ""));
  return m ? Number(m[1]) : null;
}

/**
 * TOPIK 예상 급수 — 최근 TOPIK 모의시험 결과가 있으면 그 급수, 없으면 K등급에서 추정.
 * @returns {{grade:number|null, estimated:boolean, source:'mock'|'level'|'none'}}
 */
export function topikEstimateOf({ examScore = null, mockResults = [] } = {}) {
  const list = (Array.isArray(mockResults) ? mockResults : [])
    .filter((r) => r && r.grade)
    .sort((a, b) => String(b.finishedAt || b.finished_at || b.created_at || "").localeCompare(String(a.finishedAt || a.finished_at || a.created_at || "")));
  if (list.length) {
    const g = parseTopikGrade(list[0].grade);
    if (g) return { grade: g, estimated: false, source: "mock" };
  }
  if (examScore != null && Number.isFinite(Number(examScore))) {
    const band = gradeForScore(examScore).id; // K1~K6
    const map = { K1: 1, K2: 1, K3: 2, K4: 3, K5: 4, K6: 5 };
    return { grade: map[band] || 1, estimated: true, source: "level" };
  }
  return { grade: null, estimated: true, source: "none" };
}

/** 인재 풀 자격 판정 — 2027 승인 + 시험 60점+ + 성실 학습(완주율 70% · 완주 6일 이상) */
export function evaluateTalent({ approved = false, examResults = [], log = null, schedule = null, nowMs = Date.now() } = {}) {
  const exam = summarizeExams(examResults);
  const attendance = computeAttendance({ schedule, log, nowMs });
  const entries = Array.isArray(log) ? log : (Array.isArray(log?.entries) ? log.entries : []);
  const agg = log && log.days ? log : aggregateLog(entries, (schedule && schedule.start_date) || "");
  const completedCourses = Number(agg?.totals?.courses) || 0;
  const studyDays = Number(agg?.totals?.studyDays) || 0;
  const examPassed = exam.passed;
  const attendanceMet = attendance.met;
  const coursesMet = completedCourses >= CAREER_CONDITIONS.minCompletedCourses;
  const reasons = [];
  if (approved !== true) reasons.push("not_approved");
  if (!examPassed) reasons.push("exam");
  if (!attendanceMet) reasons.push("attendance");
  if (!coursesMet) reasons.push("courses");
  const eligible = reasons.length === 0;
  const grade = gradeForScore(exam.hasAttempt ? exam.bestScore : 0);
  return {
    eligible,
    approved: approved === true,
    examPassed,
    bestScore: exam.bestScore,
    hasAttempt: exam.hasAttempt,
    grade,
    attendance,
    completedCourses,
    studyDays,
    coursesMet,
    reasons,
    level: (schedule && schedule.level) || "beginner",
  };
}

/**
 * 공개 인재 카드 — 안전한 허용 필드만 조립한다(연락처는 절대 들어가지 않는다).
 * 자격 미충족·동의 OFF·프로필 없음이면 null.
 */
export function buildPublicTalentCard({
  uid = "",
  profile = null,
  eligibility = null,
  examResults = [],
  mockResults = [],
  displayNameFallback = "",
} = {}) {
  const clean = sanitizeCareerProfile(profile || {});
  if (!uid || !eligibility || !eligibility.eligible) return null;
  if (clean.public_consent !== true) return null;
  const name = clean.display_name || stripContactText(displayNameFallback, 24) || "Student";
  const est = topikEstimateOf({ examScore: eligibility.bestScore, mockResults });
  return {
    uid: String(uid),
    display_name: name,
    nationality: clean.nationality,
    fields: clean.fields,
    grade: eligibility.grade.id,
    grade_label: eligibility.grade.label,
    topik_estimate: est,
    badges: {
      study_days: eligibility.studyDays,
      completed_courses: eligibility.completedCourses,
      attendance_rate_pct: eligibility.attendance.ratePct,
      exam_score: eligibility.bestScore,
    },
    intro_video_url: clean.intro_video_url,
  };
}

/* ───────────── 구인구직 공고 보드 ───────────── */

export const JOB_CATEGORY_IDS = CAREER_CATEGORIES.map((c) => c.id);

/* ── 3개 큰 알약 필터 (한국어 레벨 · 지역 · 비자) — 한 줄에 하나만 고르고, 줄끼리는 AND ── */
export const KOREAN_LEVEL_VALUES = ["any", "beginner", "intermediate", "topik3", "unknown"];

export const KOREAN_LEVELS = [
  { id: "all", labelKey: "p18.career.filterAll" },
  { id: "any", labelKey: "p18.career.levelAny" },
  { id: "beginner", labelKey: "p18.career.levelBeginner" },
  { id: "intermediate", labelKey: "p18.career.levelIntermediate" },
  { id: "topik3", labelKey: "p18.career.levelTopik3" },
];

export const REGION_GROUPS = [
  { id: "all", labelKey: "p18.career.filterAll" },
  { id: "seoul", labelKey: "p18.career.regionSeoul" },
  { id: "gyeonggi", labelKey: "p18.career.regionGyeonggi" },
  { id: "busan_daegu", labelKey: "p18.career.regionBusanDaegu" },
  { id: "other", labelKey: "p18.career.regionOther" },
];

export const VISA_GROUPS = [
  { id: "all", labelKey: "p18.career.filterAll" },
  { id: "e7", labelKey: "p18.career.visaE7" },
  { id: "d10", labelKey: "p18.career.visaD10" },
  { id: "f", labelKey: "p18.career.visaF" },
  { id: "h2", labelKey: "p18.career.visaH2" },
  { id: "none", labelKey: "p18.career.visaNone" },
];

/** 공식 외국인 채용 포털 5곳 — 직접 연결(outbound)만. 2026-12-29 HTTP 200 확인된 주소만. */
export const CAREER_PORTALS = [
  {
    id: "mybusan",
    url: "https://mybusan.kr/jobs/job_list.php",
    nameKey: "p18.career.portalMyBusanName",
    descKey: "p18.career.portalMyBusanDesc",
  },
  {
    id: "kwork",
    url: "https://k-work.or.kr/empmnInfo/empmn/list.do",
    nameKey: "p18.career.portalKWorkName",
    descKey: "p18.career.portalKWorkDesc",
  },
  {
    id: "gg",
    url: "https://job.gg.go.kr/global/empmn/list.do",
    nameKey: "p18.career.portalGgName",
    descKey: "p18.career.portalGgDesc",
  },
  {
    id: "seoul",
    url: "https://global.seoul.go.kr/hmpg/finf/empl/recr/bordContListPage.do",
    nameKey: "p18.career.portalSeoulName",
    descKey: "p18.career.portalSeoulDesc",
  },
  {
    id: "studyinkorea",
    url: "https://www.studyinkorea.go.kr/ko/work/workInfo.do",
    nameKey: "p18.career.portalStudyName",
    descKey: "p18.career.portalStudyDesc",
  },
];

/** 「🎤 면접 한국어 연습」 바로가기 — 무료 듣고 따라 말하기(스피킹) */
export const CAREER_PRACTICE_PATH = "/listen-and-repeat";
/** 자격증 안내 정적 페이지 (/cert/) */
export const CAREER_CERT_HREF = "./cert/";

/** 자동 수집 공고 JSON 주소 (정적 파일 · ₩0) */
export const CAREER_AUTO_JOBS_PATH = "content/career-jobs/auto.json";
/** 자동 수집 지원정책·비자·교원 JSON 주소 (정적 파일 · ₩0) */
export const CAREER_SUPPORT_PATH = "content/career-jobs/support.json";
/** 외국인·다문화 센터 JSON 주소 (정적 파일 · ₩0 · 대표자/센터장 실명 없음) */
export const CAREER_CENTERS_PATH = "content/career-jobs/centers.json";

/** 해외·원격 공식 무료 링크 4곳 (공식 사이트만 · 취업 알선/약속 아님 · 2026-12-30 HTTP 200 확인) */
export const CAREER_GLOBAL_LINKS = [
  {
    id: "worldjob",
    url: "https://www.worldjob.or.kr",
    nameKey: "p18.career.globalWorldjobName",
    descKey: "p18.career.globalWorldjobDesc",
  },
  {
    id: "kotra",
    url: "https://www.kotra.or.kr/subList/41000069001",
    nameKey: "p18.career.globalKotraName",
    descKey: "p18.career.globalKotraDesc",
  },
  {
    id: "hrdkorea",
    url: "https://www.hrdkorea.or.kr/1/4/1",
    nameKey: "p18.career.globalHrdName",
    descKey: "p18.career.globalHrdDesc",
  },
  {
    id: "work24",
    url: "https://www.work24.go.kr",
    nameKey: "p18.career.globalWork24Name",
    descKey: "p18.career.globalWork24Desc",
  },
];

/** 지원정책·비자·교원 공고 1건 정리 (support.json items) */
export function normalizeSupportItem(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title || "").trim().slice(0, 120);
  if (!title) return null;
  const url = normalizeVideoUrl(raw.url);
  if (!url) return null;
  return {
    id: String(id || raw.id || ""),
    kind: raw.kind === "policy" ? "policy" : "public",
    title,
    org: String(raw.org || "").trim().slice(0, 60),
    region: String(raw.region || "").trim().slice(0, 20),
    start: String(raw.start || "").trim().slice(0, 20),
    deadline: String(raw.deadline || "").trim().slice(0, 20),
    url,
  };
}

/** 외국인·다문화 센터 1곳 정리 (centers.json centers — 기관명·시군·주소·전화만) */
export function normalizeCenter(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name || "").trim().slice(0, 60);
  if (!name) return null;
  const phoneRaw = String(raw.phone || "").trim().slice(0, 30);
  const phone = phoneRaw.replace(/[^\d()+\-]/g, "");
  return {
    id: String(id || raw.id || ""),
    kind: raw.kind === "foreigner" ? "foreigner" : "family",
    name,
    sigungu: String(raw.sigungu || "").trim().slice(0, 20),
    address: String(raw.address || "").trim().slice(0, 120),
    phone,
    phoneDisplay: phoneRaw,
  };
}

/** "경기 화성시" / "경기 남양주시,의정부시" → "화성시" / "남양주시" (시군 필터용) */
export function sigunguOf(region) {
  const s = String(region || "").trim().replace(/^경기도?\s*/, "");
  if (!s) return "";
  return s.split(/[,\s]+/)[0].trim();
}

export function normalizeVisaTag(tag) {
  const s = String(tag == null ? "" : tag).trim();
  if (!s) return "";
  if (s === "무관") return "무관";
  const up = s.toUpperCase().replace(/\s+/g, "").replace(/^([A-Z])-?(\d)/, "$1-$2");
  if (/^[A-Z]-?\d{1,2}(?:-\d)?$/.test(up)) return up;
  return "";
}

export function normalizeJob(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  const title = String(raw.title || "").trim().slice(0, 120);
  if (!title) return null;
  const category = JOB_CATEGORY_IDS.includes(String(raw.category || "")) ? String(raw.category) : "other";
  const rawLevel = String(raw.korean_level || "").trim().toLowerCase();
  const korean_level = KOREAN_LEVEL_VALUES.includes(rawLevel) ? rawLevel : "unknown";
  const visaTags = Array.isArray(raw.visa_tags)
    ? [...new Set(raw.visa_tags.map(normalizeVisaTag).filter(Boolean))].slice(0, 12)
    : [];
  return {
    id: String(id || raw.id || ""),
    title,
    company: String(raw.company || "").trim().slice(0, 80),
    country: String(raw.country || "").trim().slice(0, 40),
    category,
    region: String(raw.region || "").trim().slice(0, 60),
    description: String(raw.description || "").trim().slice(0, 600),
    apply_url: normalizeVideoUrl(raw.apply_url), // http(s) URL 만 히용(같은 안전 검사)
    deadline: String(raw.deadline || "").trim().slice(0, 20),
    source: String(raw.source || "").trim().slice(0, 60),
    active: raw.active !== false,
    manualClosed: raw.manualClosed === true,
    posted_at: String(raw.posted_at || raw.created_at || ""),
    updated_at: String(raw.updated_at || ""),
    // ── 자동 수집 확장 필드 (기존 수동 공고는 기본값으로 안전하게 무시) ──
    visa_tags: visaTags,
    korean_level,
    salary_summary: String(raw.salary_summary || "").trim().slice(0, 60),
    source_url: normalizeVideoUrl(raw.source_url),
    source_job_id: String(raw.source_job_id || "").trim().slice(0, 60),
    auto: raw.auto === true,
    collected_at: String(raw.collected_at || "").slice(0, 40),
    last_seen_at: String(raw.last_seen_at || "").slice(0, 40),
    dedupe_key: String(raw.dedupe_key || "").slice(0, 120),
  };
}

/** 지역 → 알약 그룹 (서울 / 경기 / 부산·대구 / 전국·기타) */
export function regionGroupOf(region) {
  const r = String(region || "").trim();
  if (!r) return "other";
  const first = r.split(/\s+/)[0] || "";
  if (first.includes("서울")) return "seoul";
  if (first.includes("경기")) return "gyeonggi";
  if (first.includes("부산") || first.includes("대구")) return "busan_daegu";
  return "other";
}

/** 한국어 레벨 매칭 — "표기 없음(unknown)"은 전체에서만 보이고 구체 선택 시 제외 */
export function koreanLevelMatches(level, selected) {
  if (!selected || selected === "all") return true;
  const lv = KOREAN_LEVEL_VALUES.includes(String(level || "")) ? String(level) : "unknown";
  return lv === selected;
}

/** 비자 그룹 매칭 — E-7 / D-10 / F비자(F-2·F-4·F-5·F-6) / H-2 / 무관 */
export function visaGroupMatches(tags, group) {
  if (!group || group === "all") return true;
  const list = (Array.isArray(tags) ? tags : []).map((t) => String(t || "").trim().toUpperCase());
  if (!list.length) return false;
  if (group === "none") return list.some((t) => t.includes("무관"));
  if (group === "e7") return list.some((t) => /^E-?7/.test(t));
  if (group === "d10") return list.some((t) => /^D-?10/.test(t));
  if (group === "f") return list.some((t) => /^F-?(?:2|4|5|6)/.test(t));
  if (group === "h2") return list.some((t) => /^H-?2/.test(t));
  return true;
}

/** 급여·한국어·비자 배지에 쓸 라벨 키 (i18n) */
export const KOREAN_LEVEL_LABEL_KEYS = {
  any: "p18.career.koreanAnyLabel",
  beginner: "p18.career.koreanBeginnerLabel",
  intermediate: "p18.career.koreanIntermediateLabel",
  topik3: "p18.career.koreanTopik3Label",
};

/** 공고 마감까지 남은 일수 (KST 오늘 기준). 마감일 없으면 null */
export function jobDDay(job, todayKst = kstTodayString()) {
  const dl = String(job?.deadline || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dl)) return null;
  const a = Date.parse(`${dl}T00:00:00Z`);
  const b = Date.parse(`${String(todayKst || "")}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.round((a - b) / 86400000);
}

/** 소스 간 중복 판정 키 — 회사명 + 제목 (공백·문장부호·(주)·㈜ 제거) */
export function jobCrossKey(job) {
  const norm = (s) => String(s || "").toLowerCase().replace(/\(주\)|㈜|주식회사/g, "").replace(/[^0-9a-z가-힣]/g, "");
  const c = norm(job?.company);
  const t = norm(job?.title);
  if (!c && !t) return "";
  return `${c}|${t}`;
}

/** 자동 수집 공고 + 관리자 수동 공고 통합 — 같은 공고는 수동(관리자) 공고가 이긴다 */
export function mergeJobs(autoJobs = [], manualJobs = []) {
  const out = [];
  const seenIds = new Set();
  const seenCross = new Set();
  [...(Array.isArray(manualJobs) ? manualJobs : []), ...(Array.isArray(autoJobs) ? autoJobs : [])].forEach((j) => {
    if (!j) return;
    const id = String(j.id || "");
    const ck = jobCrossKey(j);
    if (id && seenIds.has(id)) return;
    if (ck && seenCross.has(ck)) return;
    if (id) seenIds.add(id);
    if (ck) seenCross.add(ck);
    out.push(j);
  });
  return out;
}

/* ── 모집 중 / 모집 완료 자동 판정 (KST 오늘 날짜 기준 · 외부 cron 불필요 · ₩0) ──
 *   · manualClosed === true → 조기 마감(모집 완료)
 *   · deadline 이 YYYY-MM-DD 이고 deadline < todayKST → 마감일 경과로 모집 완료
 *   · deadline 이 오늘이거나 미래이거나 없음 → 모집 중
 *   · 잘못된 마감일 형식은 무시(마감 없음으로 간주)
 */
export function kstTodayString(nowMs = Date.now()) {
  const kst = new Date(Number(nowMs) + 9 * 3600 * 1000);
  return kst.toISOString().slice(0, 10);
}

export function isJobClosed(job, todayKst = kstTodayString()) {
  if (!job) return true;
  if (job.manualClosed === true) return true;
  const dl = String(job.deadline || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dl) && dl < String(todayKst || "")) return true;
  return false;
}

export function jobStatusOf(job, todayKst = kstTodayString()) {
  return isJobClosed(job, todayKst) ? "closed" : "open";
}

/** 모집 중 공고를 위로, 모집 완료 공고를 아래로 정렬(각각 올린 순) */
export function sortJobsForBoard(jobs = [], todayKst = kstTodayString()) {
  const arr = (Array.isArray(jobs) ? jobs : []).map((j, i) => ({
    j,
    closed: isJobClosed(j, todayKst),
    at: String(j?.posted_at || j?.updated_at || ""),
    i,
  }));
  arr.sort((a, b) => {
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    const byDate = b.at.localeCompare(a.at);
    return byDate || a.i - b.i;
  });
  return arr.map((x) => x.j);
}

export function filterJobs(jobs = [], {
  category = "all",
  country = "all",
  koreanLevel = "all",
  region = "all",
  visa = "all",
  includeClosed = true,
  todayKst = "",
} = {}) {
  const today = todayKst || kstTodayString();
  const list = (Array.isArray(jobs) ? jobs : []).filter((j) => {
    if (!j || j.active === false) return false;
    if (category !== "all" && j.category !== category) return false;
    if (country !== "all" && j.country !== country) return false;
    if (koreanLevel !== "all" && !koreanLevelMatches(j.korean_level, koreanLevel)) return false;
    if (region !== "all" && regionGroupOf(j.region) !== region) return false;
    if (visa !== "all" && !visaGroupMatches(j.visa_tags, visa)) return false;
    if (includeClosed === false && isJobClosed(j, today)) return false;
    return true;
  });
  return sortJobsForBoard(list, today);
}

export function countryOptions(jobs = []) {
  const set = new Set();
  (Array.isArray(jobs) ? jobs : []).forEach((j) => {
    if (j && j.active !== false && j.country) set.add(j.country);
  });
  return [...set].sort((a, b) => a.localeCompare(b));
}

/* ───────────── 기업 면접 문의 ───────────── */

export const INQUIRY_STATUSES = [
  { id: "new", label: "새 문의" },
  { id: "contacted", label: "연결 완료" },
  { id: "closed", label: "종료" },
];

export function normalizeInquiry(raw, id = "") {
  if (!raw || typeof raw !== "object") return null;
  const status = INQUIRY_STATUSES.some((s) => s.id === raw.status) ? raw.status : "new";
  return {
    id: String(id || raw.id || ""),
    owner_user_id: String(raw.owner_user_id || ""),
    talent_uid: String(raw.talent_uid || ""),
    talent_name: String(raw.talent_name || "").slice(0, 40),
    company_name: String(raw.company_name || "").trim().slice(0, 80),
    contact_name: String(raw.contact_name || "").trim().slice(0, 60),
    contact_email: cleanEmail(raw.contact_email || ""),
    contact_phone: String(raw.contact_phone || "").trim().slice(0, 30),
    message: String(raw.message || "").trim().slice(0, 600),
    status,
    created_at: String(raw.created_at || ""),
    updated_at: String(raw.updated_at || ""),
  };
}

export function validateInquiry(form = {}) {
  const errors = [];
  if (!String(form.company_name || "").trim()) errors.push("company_name");
  if (!String(form.contact_name || "").trim()) errors.push("contact_name");
  const email = cleanEmail(form.contact_email || "");
  const phone = String(form.contact_phone || "").trim();
  if (!email && !phone) errors.push("contact");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.push("contact_email");
  return { ok: errors.length === 0, errors };
}

/** 공개 인재 카드에 연락처가 전혀 없는지 확인(테스트·QA) */
export function hasNoContactLeak(card) {
  return findContactLeaks(card).length === 0;
}

/** 저장된 career_profiles 문서 정규화 — 허용 필드만 남기고 파생 스냅샷을 읽는다 */
export function normalizeCareerProfile(raw, uid = "") {
  if (!raw || typeof raw !== "object") return null;
  const clean = sanitizeCareerProfile(raw);
  const te = raw.topik_estimate && typeof raw.topik_estimate === "object" ? raw.topik_estimate : {};
  return {
    uid: String(raw.owner_user_id || uid || ""),
    ...clean,
    k_grade: String(raw.k_grade || ""),
    grade_label: String(raw.grade_label || ""),
    topik_estimate: {
      grade: Number.isFinite(Number(te.grade)) && te.grade !== null && te.grade !== "" ? Number(te.grade) : null,
      estimated: te.estimated !== false,
      source: String(te.source || "none"),
    },
    exam_score: Number(raw.exam_score) || 0,
    attendance_rate_pct: Number(raw.attendance_rate_pct) || 0,
    completed_courses: Number(raw.completed_courses) || 0,
    study_days: Number(raw.study_days) || 0,
    verified: raw.verified === true,
    updated_at: String(raw.updated_at || ""),
  };
}

/** 저장된 프로필 → 공개 인재 카드(동의 ON + 검증 완료만, 허용 필드만) */
export function storedProfileToCard(raw, uid = "") {
  const p = normalizeCareerProfile(raw, uid);
  if (!p || !p.public_consent || !p.verified) return null;
  const card = {
    uid: p.uid,
    display_name: p.display_name || "Student",
    nationality: p.nationality,
    fields: p.fields,
    grade: p.k_grade || "K1",
    grade_label: p.grade_label || "",
    topik_estimate: p.topik_estimate,
    badges: {
      study_days: p.study_days,
      completed_courses: p.completed_courses,
      attendance_rate_pct: p.attendance_rate_pct,
      exam_score: p.exam_score,
    },
    intro_video_url: p.intro_video_url,
  };
  return hasNoContactLeak(card) ? card : null;
}
