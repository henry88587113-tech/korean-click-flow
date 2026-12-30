/**
 * recruit2027.js — 🎓 코리언클릭 국제교육원 2027 학생 모집 (2026-12-17 ~ 2027-01-10)
 *
 * 화면(Recruit2027Page · HomeRecruit2027Banner · Recruit2027Section · ClassroomMilestoneCard)과
 * 따로 떼어 시험할 수 있는 순수 함수만 모아 둔다.
 *
 *  · 모집 기간·D-day 계산(한국시간 KST 기준)
 *  · 자기소개/변화 기록 영상 링크 안전 정규화 + YouTube·Drive·MP4 임베드 판별
 *  · 지원서 상태·반·수준 목록
 *  · 관리자 [📋 안내/앱설치 푸시 문구 복사] 문구
 *  · 3·6·12개월 변화 기록 점수 구간 계산
 */

/* ─────────────────────────── 설정 상수 ─────────────────────────── */

/**
 * ▶▶▶ 공식 2027 모집·수업 안내 영상 주소 (영어·미얀마어 2종, YouTube Unlisted) ◀◀◀
 *  · YouTube(비공개 Unlisted) 주소  예: "https://youtu.be/XXXXXXXXXXX"
 *  · Google Drive 미리보기 주소     예: "https://drive.google.com/file/d/FILE_ID/view"
 *  · 직접 MP4 주소                  예: "https://.../koreanclick-2027-recruit-guide-en.mp4"
 *  · 사이트에 함께 올린 영상 파일   예: "./videos/koreanclick-2027-recruit-guide-en.mp4"
 * 빈 문자열("")이면 모집 페이지에 “공식 안내 영상 준비 중” 카드가 보인다.
 */
export const RECRUIT_2027_VIDEO_URLS = {
  en: "https://youtu.be/6AqOvrW7dl4",
  my: "https://youtu.be/VnxPrl653PY",
};

/** 예전 이름 그대로 쓰는 기본(영어) 영상 주소 — 하위 호환용 */
export const RECRUIT_2027_VIDEO_URL = RECRUIT_2027_VIDEO_URLS.en || "";

/** 2탭 전환 순서: 🇬🇧 English | 🇲🇲 မြန်မာ (Myanmar) */
export const RECRUIT_2027_VIDEO_LANGS = ["en", "my"];

/** 사이트 언어가 my(미얀마어)면 미얀마어 영상, 그 밖의 모든 언어는 영어 영상이 기본 */
export function defaultRecruitVideoLang(siteLang) {
  return String(siteLang || "").toLowerCase() === "my" ? "my" : "en";
}

/** 고른 언어의 영상 주소 (없으면 다른 언어 → 예전 단일 주소 순서로 채움) */
export function getRecruitVideoUrl(videoLang) {
  const key = RECRUIT_2027_VIDEO_LANGS.includes(videoLang) ? videoLang : "en";
  const other = key === "en" ? "my" : "en";
  const urls = RECRUIT_2027_VIDEO_URLS || {};
  return urls[key] || urls[other] || RECRUIT_2027_VIDEO_URL || "";
}

/** 지원서가 저장되는 Firestore 컬렉션 (브리프 지정) */
export const RECRUIT_APPLICATIONS_COLLECTION = "recruit_applications_2027";
/** 지원서가 없을 때 3·6·12개월 변화 기록만 저장하는 컬렉션 */
export const RECRUIT_MILESTONES_COLLECTION = "classroom_milestones";

export const RECRUIT_2027_START_DATE = "2026-12-17";
/** 2026-12-30 성헌님 지시: 모집 마감을 2027-01-10 (23:59 KST)으로 연장 */
export const RECRUIT_2027_DEADLINE_DATE = "2027-01-10";
export const RECRUIT_2027_START_ISO = "2026-12-17T00:00:00+09:00";
export const RECRUIT_2027_DEADLINE_ISO = "2027-01-10T23:59:59+09:00";
export const RECRUIT_2027_SITE_URL = "https://henry88587113-tech.github.io/korean-click-flow/";
export const RECRUIT_2027_CAPACITY = 40; // 초급반 20명 + 중급반 20명

/** 관리자 접수판 상태 (필터 순서와 같다) */
export const RECRUIT_STATUSES = [
  { id: "received", label: "접수" },
  { id: "video_checked", label: "영상 확인" },
  { id: "level_tested", label: "레벨테스트" },
  { id: "assigned", label: "반 배정 완료" },
  { id: "on_hold", label: "보류" },
  { id: "rejected", label: "반려" },
];

export const RECRUIT_STATUS_IDS = RECRUIT_STATUSES.map((s) => s.id);

export const RECRUIT_STATUS_REJECTED = "rejected";

export function statusLabel(id) {
  return (RECRUIT_STATUSES.find((s) => s.id === id) || RECRUIT_STATUSES[0]).label;
}

/** 2026년도 수업 참여 질문 (필수 · 3개 선택지) */
export const RECRUIT_PARTICIPATION_QUESTION_KO = "2026년도 수업에 수업 참여를 성실하게 하셨나요?";
export const RECRUIT_PARTICIPATION_OPTIONS = [
  { id: "active", label: "숙제와 출석을 거의 했다" },
  { id: "inactive", label: "안 했다" },
  { id: "new_student", label: "신입생이다" },
];
export const RECRUIT_PARTICIPATION_IDS = RECRUIT_PARTICIPATION_OPTIONS.map((o) => o.id);
export const RECRUIT_PARTICIPATION_WARNING_KO = "⚠️ 출석을 안 하거나 숙제를 안 하면 신청이 반려될 수 있습니다.";

export function normalizeParticipation2026(value) {
  const v = String(value || "");
  return RECRUIT_PARTICIPATION_IDS.includes(v) ? v : "";
}

export function participationLabel(id) {
  const hit = RECRUIT_PARTICIPATION_OPTIONS.find((o) => o.id === id);
  return hit ? hit.label : "미응답";
}

/** 반려 사유 선택지 (관리자) */
export const RECRUIT_REJECT_REASONS = [
  { id: "homework_missing", label: "숙제 미제출", en: "Homework not submitted" },
  { id: "absences_2026", label: "2026년도 결석 누적", en: "Repeated absences in 2026" },
  { id: "custom", label: "직접 입력", en: "" },
];
export const RECRUIT_REJECT_REASON_IDS = RECRUIT_REJECT_REASONS.map((r) => r.id);

export function rejectReasonLabel(code, customText = "") {
  const hit = RECRUIT_REJECT_REASONS.find((r) => r.id === code);
  if (!hit) return String(customText || "").trim();
  if (hit.id === "custom") return String(customText || "").trim() || hit.label;
  return hit.label;
}

export function rejectReasonEn(code, customText = "") {
  const hit = RECRUIT_REJECT_REASONS.find((r) => r.id === code);
  if (!hit) return String(customText || "").trim() || "Application criteria not met";
  if (hit.id === "custom") return String(customText || "").trim() || "Custom reason";
  return hit.en;
}

/** 관리자 [반려 안내 문구 복사] — 한·영 2줄 */
export function buildRecruitRejectNotice(app = {}, reasonCode = "", customText = "") {
  const name = String(app.name || "").trim();
  const code = app.app_code || app.id || "";
  const koReason = rejectReasonLabel(reasonCode, customText) || "안내 기준에 해당";
  const enReason = rejectReasonEn(reasonCode, customText);
  const ko =
    `안녕하세요, ${name ? `${name}님` : "지원자님"}. 코리언클릭 국제교육원 2027 모집 신청이 반려되었습니다.` +
    `${code ? ` (접수번호: ${code})` : ""} 반려 사유: ${koReason}`;
  const en =
    `Hello${name ? ` ${name}` : ""}, your KoreanClick International Education Institute 2027 application has been rejected.` +
    `${code ? ` (ID: ${code})` : ""} Reason: ${enReason}`;
  return `${ko}\n${en}`;
}

/** 반 배정 값 — "" = 미배정 */
export const RECRUIT_CLASS_OPTIONS = [
  { id: "", label: "미배정" },
  { id: "beginner", label: "초급반" },
  { id: "intermediate", label: "중급반" },
];

export function classLabel(id) {
  return (RECRUIT_CLASS_OPTIONS.find((c) => c.id === id) || RECRUIT_CLASS_OPTIONS[0]).label;
}

export const RECRUIT_CLASS_FILTERS = [
  { id: "all", label: "전체 반" },
  { id: "beginner", label: "초급반" },
  { id: "intermediate", label: "중급반" },
  { id: "none", label: "미배정" },
];

/** 지원서 ‘지금 한국어 수준’ 선택지 키 (p12.recruit.level<X>) */
export const RECRUIT_LEVEL_KEYS = ["first", "greeting", "sentences", "conversation", "intermediate"];

export const RECRUIT_LEVEL_KEY_MAP = {
  first: "levelFirst",
  greeting: "levelGreeting",
  sentences: "levelSentences",
  conversation: "levelConversation",
  intermediate: "levelIntermediate",
};

/** 3·6·12개월 변화 기록 칸 (0개월 = 입학 자기소개 영상) */
export const RECRUIT_MILESTONES = [
  { id: "m0", months: 0, titleKey: "p11.classroom.msM0" },
  { id: "m3", months: 3, titleKey: "p11.classroom.msM3" },
  { id: "m6", months: 6, titleKey: "p11.classroom.msM6" },
  { id: "m12", months: 12, titleKey: "p11.classroom.msM12" },
];

/* ─────────────────────────── D-day · 카운트다운 ─────────────────────────── */

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 한국시간(KST) 달력 기준 날짜 번호 (일 단위) */
export function kstDayIndex(ms) {
  return Math.floor((Number(ms) + KST_OFFSET_MS) / DAY_MS);
}

/**
 * 모집 카운트다운.
 *  - daysLeft: 한국시간 달력 기준 남은 날 수 (2026-12-17 → 2027-01-10 = 24 → "D-24")
 *  - dLabel  : "D-12" | "D-DAY" | "CLOSED" (화면에서 t("p12.recruit.closed") 로 번역)
 *  - days/hours/minutes/seconds: 마감까지 실제 남은 시간
 */
export function computeRecruitCountdown(
  nowMs = Date.now(),
  { startMs = Date.parse(RECRUIT_2027_START_ISO), deadlineMs = Date.parse(RECRUIT_2027_DEADLINE_ISO) } = {}
) {
  const now = Number(nowMs) || 0;
  const remain = deadlineMs - now;
  const notStarted = now < startMs;
  const closed = remain <= 0;
  const clamped = Math.max(0, remain);
  const days = Math.floor(clamped / DAY_MS);
  const hours = Math.floor((clamped % DAY_MS) / 3600000);
  const minutes = Math.floor((clamped % 3600000) / 60000);
  const seconds = Math.floor((clamped % 60000) / 1000);
  const daysLeft = Math.max(0, kstDayIndex(deadlineMs) - kstDayIndex(now));
  const dLabel = closed ? "CLOSED" : daysLeft === 0 ? "D-DAY" : `D-${daysLeft}`;
  return { nowMs: now, startMs, deadlineMs, remainMs: remain, notStarted, closed, days, hours, minutes, seconds, daysLeft, dLabel };
}

export function pad2(n) {
  return String(Math.max(0, Number(n) || 0)).padStart(2, "0");
}

/* ─────────────────────────── 영상 링크 ─────────────────────────── */

/** 안전한 http(s) 영상 링크로 정규화. 비어 있거나 안전하지 않으면 "" */
export function normalizeVideoUrl(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) {
    // 스마트폰에서 복사한 짧은 주소(youtu.be/…, www.youtube.com/…)는 https:// 를 붙여 준다.
    if (/^(www\.|youtu\.be\/|youtube\.com\/|m\.youtube\.com\/|drive\.google\.com\/|loom\.com\/|vimeo\.com\/|tiktok\.com\/|vm\.tiktok\.com\/)/i.test(s)) {
      s = `https://${s}`;
    } else {
      return "";
    }
  }
  try {
    const u = new URL(s);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    return u.toString();
  } catch (e) {
    return "";
  }
}

export function isValidVideoUrl(raw) {
  return !!normalizeVideoUrl(raw);
}

export function isValidEmail(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(raw || "").trim());
}

const YT_ID_RE = /^[A-Za-z0-9_-]{6,}$/;

/** 영상 링크 → { kind: "youtube" | "gdrive" | "video" | "link", watchUrl, embedUrl } */
export function describeVideoLink(raw) {
  const watchUrl = normalizeVideoUrl(raw);
  if (!watchUrl) return { kind: "empty", watchUrl: "", embedUrl: "" };
  let u;
  try {
    u = new URL(watchUrl);
  } catch (e) {
    return { kind: "empty", watchUrl: "", embedUrl: "" };
  }
  const host = u.hostname.replace(/^www\./i, "").toLowerCase();

  if (host === "youtu.be") {
    const id = u.pathname.replace(/^\//, "").split("/")[0];
    if (YT_ID_RE.test(id)) return { kind: "youtube", watchUrl, embedUrl: `https://www.youtube.com/embed/${id}`, videoId: id };
  }
  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    let id = u.searchParams.get("v") || "";
    if (!id) {
      const m = u.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]+)/);
      if (m) id = m[1];
    }
    if (YT_ID_RE.test(id)) return { kind: "youtube", watchUrl, embedUrl: `https://www.youtube.com/embed/${id}`, videoId: id };
  }
  if (host === "drive.google.com") {
    const m = u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]+)/);
    if (m) {
      return {
        kind: "gdrive",
        watchUrl,
        embedUrl: `https://drive.google.com/file/d/${m[1]}/preview`,
      };
    }
  }
  if (/\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(u.pathname)) {
    return { kind: "video", watchUrl, embedUrl: watchUrl };
  }
  return { kind: "link", watchUrl, embedUrl: "" };
}

/* ─────────────────────────── 지원서 ─────────────────────────── */

export function cleanEmail(email) {
  return String(email || "").trim().toLowerCase();
}

/** 접수번호 예: KCF-2027-7K2M */
export function buildApplicationCode(rand = Math.random) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 4; i += 1) s += chars[Math.floor((Number(rand()) || 0) * chars.length) % chars.length];
  return `KCF-2027-${s}`;
}

/** 3·6·12개월 growth 기본 모양 */
export function normalizeGrowth(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const one = (g) => ({
    video_url: normalizeVideoUrl(g && g.video_url),
    note: String((g && g.note) || "").trim(),
    updated_at: String((g && g.updated_at) || ""),
  });
  return { m3: one(src.m3), m6: one(src.m6), m12: one(src.m12) };
}

/** 관리자 [📋 안내/앱설치 푸시 문구 복사] — 카톡·왓츠앱·이메일로 바로 보내는 한 통 */
export function buildRecruitGuideText(app = {}, siteUrl = RECRUIT_2027_SITE_URL) {
  const name = String(app.name || "").trim();
  const who = name ? `${name}님, 안녕하세요!` : "안녕하세요!";
  const cls = app.class_id ? classLabel(app.class_id) : "반은 레벨테스트 후 배정";
  const code = app.app_code || app.id || "";
  const base = String(siteUrl || RECRUIT_2027_SITE_URL).replace(/\/?$/, "/");
  return (
    `${who} 코리언클릭 국제교육원 2027 수업 안내입니다. 🎓\n` +
    `${code ? `접수번호: ${code}\n` : ""}` +
    `배정: ${cls}${app.level_test_score != null && app.level_test_score !== "" ? ` (레벨테스트 ${app.level_test_score}점)` : ""}\n\n` +
    `[1] 말문클릭 앱을 설치하고 알림(푸시)을 꼭 허용해 주세요! 📱\n` +
    `    → 앱을 설치해야 수업·시험·보강 알림 푸시가 휴대폰으로 옵니다.\n` +
    `[2] 말문클릭 가입: ${base}#/register\n` +
    `[3] 레벨테스트: ${base}#/kc2027-level-test (2027 입학 레벨테스트 · 30문항 · 약 15분)\n` +
    `[4] 수업 흐름: 월·수·금 웹진 교재 + 말문 월드 3D 게임 공부 → 목요일 선생님과 Zoom 카훗식 게임 시험!\n` +
    `[5] 3·6·12개월 변화 기록: 마이페이지에 변화 영상을 차례로 남겨 주세요.\n\n` +
    `모집 마감: 2027년 1월 10일! 궁금한 점은 언제든 편하게 물어보세요. 😊`
  );
}

/* ─────────────────────────── 3·6·12개월 점수 추이 ─────────────────────────── */

const AVG_MONTH_MS = 30.4375 * DAY_MS;

/** 두 시각 사이 개월 수(소수) */
export function monthsBetween(fromMs, toMs) {
  const a = Number(fromMs) || 0;
  const b = Number(toMs) || 0;
  if (!a || !b || b < a) return 0;
  return (b - a) / AVG_MONTH_MS;
}

function emptyBucket() {
  return { count: 0, avg: 0, best: 0, first: 0, last: 0 };
}

function finishBucket(scores) {
  if (!scores.length) return emptyBucket();
  const sum = scores.reduce((a, b) => a + b, 0);
  return {
    count: scores.length,
    avg: Math.round(sum / scores.length),
    best: Math.max(...scores),
    first: scores[0],
    last: scores[scores.length - 1],
  };
}

/**
 * 스탬프(시험 기록)를 입학 시점 기준 0/3/6/12개월 구간으로 나눠 점수 추이를 만든다.
 * @returns {{ m0:object, m3:object, m6:object, m12:object }}
 */
export function bucketScoresByMilestone(stamps = [], enrolledAtMs = 0) {
  const list = (Array.isArray(stamps) ? stamps : [])
    .map((s) => ({
      score: Number(s && s.score) || 0,
      at: Date.parse((s && (s.completed_at || s.created_date)) || "") || 0,
    }))
    .filter((s) => s.at > 0)
    .sort((a, b) => a.at - b.at);
  const buckets = { m0: [], m3: [], m6: [], m12: [] };
  for (const s of list) {
    const m = enrolledAtMs ? monthsBetween(enrolledAtMs, s.at) : 0;
    const key = m < 3 ? "m0" : m < 6 ? "m3" : m < 12 ? "m6" : "m12";
    buckets[key].push(s.score);
  }
  return { m0: finishBucket(buckets.m0), m3: finishBucket(buckets.m3), m6: finishBucket(buckets.m6), m12: finishBucket(buckets.m12) };
}

/** 전체 스탬프의 첫 점수 → 최고 점수 한 줄 */
export function scoreProgressionLine(stamps = []) {
  const list = (Array.isArray(stamps) ? stamps : [])
    .map((s) => ({ score: Number(s && s.score) || 0, at: Date.parse((s && (s.completed_at || s.created_date)) || "") || 0 }))
    .filter((s) => s.at > 0)
    .sort((a, b) => a.at - b.at);
  if (!list.length) return null;
  return { count: list.length, first: list[0].score, best: Math.max(...list.map((s) => s.score)), last: list[list.length - 1].score };
}

/** 🇲🇲 미얀마 트랙 판별 — #/recruit-mm 신청은 track:"myanmar_2027", 예전 신청은 country 값(Myanmar · 오타 Myany · မြန်မာ · Burma) */
export const RECRUIT_MYANMAR_TRACK = "myanmar_2027";

export function isMyanmarCountry(country) {
  return /myan|burma|မြန်မ/i.test(String(country || ""));
}

export function isMyanmarApplication(row) {
  const r = row || {};
  return r.track === RECRUIT_MYANMAR_TRACK || r.src === "mm" || r.lang === "my" || isMyanmarCountry(r.country);
}

/** 트랙 한 묶음 집계 — 전체 · 접수(received) · 반려(rejected) · 그 외 진행 중 */
function summarizeRecruitTrack(list = []) {
  const rejected = list.filter((r) => r.status === RECRUIT_STATUS_REJECTED).length;
  const received = list.filter((r) => (r.status || "received") === "received").length;
  return { total: list.length, received, rejected, inProgress: list.length - received - rejected };
}

/** 🇲🇲 미얀마 신청 별도 집계 — 전체 · 접수(received) · 반려(rejected) · 그 외 진행 중 */
export function summarizeMyanmarApplications(rows = []) {
  const list = (Array.isArray(rows) ? rows : []).filter(isMyanmarApplication);
  return summarizeRecruitTrack(list);
}

/** 🌍 글로벌 팀(미얀마 제외) 별도 집계 — 전체 · 접수(received) · 반려(rejected) · 그 외 진행 중 */
export function summarizeGlobalApplications(rows = []) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => !isMyanmarApplication(r));
  return summarizeRecruitTrack(list);
}

/** 🌍 글로벌 팀 · 🇲🇲 미얀마 팀 분리 집계 — global.total + myanmar.total === all.total */
export function summarizeRecruitTracks(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  return {
    all: summarizeRecruitTrack(list),
    global: summarizeRecruitTrack(list.filter((r) => !isMyanmarApplication(r))),
    myanmar: summarizeRecruitTrack(list.filter(isMyanmarApplication)),
  };
}

/** 지원서 상태·반·트랙 필터 (관리자 접수판) — trackFilter: "all" | "global" | "myanmar" ("main" = "global" 별칭) */
export function filterRecruitApplications(rows = [], { status = "all", classFilter = "all", trackFilter = "all" } = {}) {
  return (Array.isArray(rows) ? rows : []).filter((r) => {
    if (status !== "all" && (r.status || "received") !== status) return false;
    if (classFilter === "none") return !r.class_id;
    if (classFilter !== "all" && r.class_id !== classFilter) return false;
    if (trackFilter === "myanmar" && !isMyanmarApplication(r)) return false;
    if ((trackFilter === "global" || trackFilter === "main") && isMyanmarApplication(r)) return false;
    return true;
  });
}

/** 관리자 KPI 집계 */
export function summarizeRecruitApplications(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  return {
    total: list.length,
    videos: list.filter((r) => !!normalizeVideoUrl(r.intro_video_url)).length,
    levelTested: list.filter((r) => r.level_test_score != null && r.level_test_score !== "").length,
    assigned: list.filter((r) => r.class_id === "beginner" || r.class_id === "intermediate").length,
  };
}
