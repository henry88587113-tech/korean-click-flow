/**
 * 방문자 분석 순수 집계 유틸 — 가짜 데이터 없이 VisitorSession / VisitorPresence / LearningSession 레코드만 사용.
 * 모든 시간 계산은 Asia/Seoul 기준.
 */

export const DEFAULT_TIMEZONE = "Asia/Seoul";

export const PAGE_NAMES = {
  "/": "홈",
  "/games": "게임 학습",
  "/games/typing": "타이핑 게임",
  "/games/sentence-order": "문장배열 게임",
  "/games/fill-blank": "빈칸채우기",
  "/games/tikitaka": "티키타카",
  "/games/listening": "듣기 게임",
  "/games/listening-dictation": "받아쓰기",
  "/games/image-word-typing": "이미지 단어",
  "/games/word-rush": "단어 폭주",
  "/games/wrong-sentence/intermediate": "오답 복습",
  "/games/verb-typing": "동사 타자",
  "/my-learning": "나의 학습",
  "/admin": "관리자",
  "/support": "고객지원",
  "/practice": "릴레이",
  "/rankings": "랭킹",
  "/notices": "공지사항",
  "/notifications": "알림함",
  "/level-test": "레벨평가",
  "/login": "로그인",
  "/register": "회원가입",
  "/forgot-password": "비밀번호 찾기",
};

export function getPageName(path) {
  if (!path) return "알 수 없음";
  if (PAGE_NAMES[path]) return PAGE_NAMES[path];
  if (path.startsWith("/games/start/")) return "게임 시작";
  if (path.startsWith("/games/")) return "게임 학습";
  if (path.startsWith("/admin/")) return "관리자";
  if (path.startsWith("/notices/")) return "공지 상세";
  return path;
}

export const COUNTRY_NAMES = {
  KR: "한국", US: "미국", JP: "일본", CN: "중국", VN: "베트남",
  TH: "태국", ID: "인도네시아", PH: "필리핀", MY: "말레이시아",
  SG: "싱가포르", AU: "호주", CA: "캐나다", GB: "영국", DE: "독일",
  FR: "프랑스", RU: "러시아", IN: "인도", BR: "브라질", MX: "멕시코",
  TW: "대만", HK: "홍콩", MN: "몽골", KZ: "카자흐스탄",
  UZ: "우즈베키스탄",
};

export function getCountryName(code) {
  if (!code) return "국가 미확인";
  return COUNTRY_NAMES[code] || code;
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function toLocalDate(iso, tz) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(iso));
}

function toLocalHour(iso, tz) {
  return parseInt(
    new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", hour12: false }).format(new Date(iso)),
    10
  );
}

function getWeekdayIdx(iso, tz) {
  const day = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(new Date(iso));
  return { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[day] ?? 0;
}

export function computePeriodRange(preset, from, to, tz) {
  const now = new Date();
  const todayStr = toLocalDate(now.toISOString(), tz);
  const todayStart = new Date(`${todayStr}T00:00:00+09:00`);
  let start, end;
  if (preset === "custom" && from && to) {
    start = new Date(`${from}T00:00:00+09:00`);
    end = new Date(`${to}T23:59:59+09:00`);
  } else {
    const days = parseInt(preset, 10) || 30;
    end = new Date(now.getTime() + 24 * 3600 * 1000);
    start = new Date(todayStart.getTime() - (days - 1) * 24 * 3600 * 1000);
  }
  return { startMs: start.getTime(), endMs: end.getTime(), startISO: start.toISOString(), endISO: end.toISOString() };
}

/** 실시간 방문자 중복 제거 (user_id 또는 visitor_key 기준, 가장 최근 last_seen_at) */
export function dedupLiveVisitors(presence, cutoffMs = Date.now() - 120000) {
  const live = (presence || []).filter(
    (p) => new Date(p.last_seen_at).getTime() >= cutoffMs
  );
  const map = new Map();
  for (const p of live) {
    const key = p.user_id || p.visitor_key;
    if (!key) continue;
    const existing = map.get(key);
    if (!existing || new Date(p.last_seen_at).getTime() > new Date(existing.last_seen_at).getTime()) {
      map.set(key, p);
    }
  }
  return [...map.values()];
}

export function computeLiveStats(liveList) {
  const total = liveList.length;
  const authenticated = liveList.filter((v) => v.is_authenticated).length;
  const guest = total - authenticated;
  const devices = { mobile: 0, tablet: 0, desktop: 0, unknown: 0 };
  liveList.forEach((v) => { devices[v.device_type] = (devices[v.device_type] || 0) + 1; });
  const roles = { admin: 0, user: 0, guest: 0 };
  liveList.forEach((v) => {
    if (v.user_role === "admin") roles.admin++;
    else if (v.is_authenticated) roles.user++;
    else roles.guest++;
  });
  return { total, authenticated, guest, devices, roles };
}

export function computeCoreMetrics(sessions, periodRange, tz) {
  const inRange = sessions.filter((s) => {
    const t = new Date(s.started_at).getTime();
    return t >= periodRange.startMs && t < periodRange.endMs;
  });
  const totalSessions = inRange.length;
  const uniqueKeys = new Set();
  const authKeys = new Set();
  const guestKeys = new Set();
  const allKeys = new Set();
  let totalPageViews = 0;
  let totalDuration = 0;
  let bounceCount = 0;
  const completedSessions = inRange.filter(
    (s) => s.status === "ended" || (Date.now() - new Date(s.last_seen_at).getTime() > 300000)
  );

  inRange.forEach((s) => {
    const key = s.user_id || s.visitor_key;
    uniqueKeys.add(key);
    allKeys.add(s.visitor_key);
    if (s.is_authenticated) authKeys.add(key);
    else guestKeys.add(key);
    totalPageViews += s.page_view_count || 1;
    totalDuration += s.duration_seconds || 0;
    if ((s.page_view_count || 1) === 1 && (s.duration_seconds || 0) < 30) bounceCount++;
  });

  const firstSeenMap = new Map();
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    const prev = firstSeenMap.get(s.visitor_key);
    if (!prev || t < prev) firstSeenMap.set(s.visitor_key, t);
  });
  let newVisitors = 0, returningVisitors = 0;
  allKeys.forEach((key) => {
    const firstTs = firstSeenMap.get(key);
    if (firstTs !== undefined && firstTs >= periodRange.startMs && firstTs < periodRange.endMs) newVisitors++;
    else returningVisitors++;
  });

  const avgPageViews = totalSessions > 0 ? totalPageViews / totalSessions : 0;
  const avgDuration = totalSessions > 0 ? totalDuration / totalSessions : 0;
  const avgSessionTime = completedSessions.length > 0
    ? completedSessions.reduce((a, s) => a + (s.duration_seconds || 0), 0) / completedSessions.length
    : 0;
  const bounceRate = completedSessions.length > 0 ? (bounceCount / completedSessions.length) * 100 : 0;

  return {
    totalSessions, uniqueVisitors: uniqueKeys.size,
    loginVisitors: authKeys.size, guestVisitors: guestKeys.size,
    newVisitors, returningVisitors,
    totalPageViews, avgPageViews: Math.round(avgPageViews * 10) / 10,
    avgDuration: Math.round(avgDuration), avgSessionTime: Math.round(avgSessionTime),
    bounceCount, bounceRate: Math.round(bounceRate * 10) / 10,
  };
}

export function computeDailyTrend(sessions, periodRange, tz) {
  const map = new Map();
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    if (t < periodRange.startMs || t >= periodRange.endMs) return;
    const day = toLocalDate(s.started_at, tz);
    if (!map.has(day)) map.set(day, { date: day, uniqueKeys: new Set(), sessions: 0, pageViews: 0 });
    const row = map.get(day);
    row.uniqueKeys.add(s.user_id || s.visitor_key);
    row.sessions++;
    row.pageViews += s.page_view_count || 1;
  });
  return [...map.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({
      date: r.date, uniqueVisitors: r.uniqueKeys.size,
      sessions: r.sessions, pageViews: r.pageViews,
    }));
}

export function computeHourlyTrend(sessions, periodRange, tz) {
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: h, label: `${h}시`, visitors: 0, sessions: 0 }));
  const keySet = Array.from({ length: 24 }, () => new Set());
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    if (t < periodRange.startMs || t >= periodRange.endMs) return;
    const h = toLocalHour(s.started_at, tz);
    if (h >= 0 && h < 24) {
      keySet[h].add(s.user_id || s.visitor_key);
      hours[h].sessions++;
    }
  });
  hours.forEach((h, i) => { h.visitors = keySet[i].size; });
  const maxVisitors = Math.max(...hours.map((h) => h.visitors));
  return { hours, peakHour: maxVisitors > 0 ? hours.find((h) => h.visitors === maxVisitors).hour : null };
}

export function computeWeekdayTrend(sessions, periodRange, tz) {
  const days = WEEKDAYS.map((d) => ({ day: d, visitors: 0, sessions: 0, totalDuration: 0, keySet: new Set() }));
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    if (t < periodRange.startMs || t >= periodRange.endMs) return;
    const idx = getWeekdayIdx(s.started_at, tz);
    days[idx].keySet.add(s.user_id || s.visitor_key);
    days[idx].sessions++;
    days[idx].totalDuration += s.duration_seconds || 0;
  });
  return days.map((d) => ({
    day: d.day, visitors: d.keySet.size, sessions: d.sessions,
    avgDuration: d.sessions > 0 ? Math.round(d.totalDuration / d.sessions) : 0,
  }));
}

export function computeNewReturningTrend(sessions, periodRange, tz) {
  const firstSeen = new Map();
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    const prev = firstSeen.get(s.visitor_key);
    if (!prev || t < prev) firstSeen.set(s.visitor_key, t);
  });
  const dailyMap = new Map();
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    if (t < periodRange.startMs || t >= periodRange.endMs) return;
    const day = toLocalDate(s.started_at, tz);
    if (!dailyMap.has(day)) dailyMap.set(day, { date: day, newKeys: new Set(), returningKeys: new Set() });
    const row = dailyMap.get(day);
    const firstTs = firstSeen.get(s.visitor_key);
    if (firstTs !== undefined && firstTs === t) row.newKeys.add(s.visitor_key);
    else row.returningKeys.add(s.visitor_key);
  });
  return [...dailyMap.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({ date: r.date, new: r.newKeys.size, returning: r.returningKeys.size }));
}

export function computePopularPages(sessions, periodRange, tz, excludeAdmin = false) {
  const map = new Map();
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    if (t < periodRange.startMs || t >= periodRange.endMs) return;
    const path = s.entry_path || s.current_path || "/";
    if (excludeAdmin && (path.startsWith("/admin") || path === "/admin")) return;
    if (!map.has(path)) map.set(path, { path, name: getPageName(path), visitors: new Set(), sessions: 0, pageViews: 0, totalDuration: 0, bounceCount: 0, completedCount: 0, loginCount: 0 });
    const row = map.get(path);
    row.visitors.add(s.user_id || s.visitor_key);
    row.sessions++;
    row.pageViews += s.page_view_count || 1;
    row.totalDuration += s.duration_seconds || 0;
    row.completedCount++;
    if (s.is_authenticated) row.loginCount++;
    if ((s.page_view_count || 1) === 1 && (s.duration_seconds || 0) < 30) row.bounceCount++;
  });
  return [...map.values()]
    .map((r) => ({
      ...r, visitors: r.visitors.size,
      avgDuration: r.sessions > 0 ? Math.round(r.totalDuration / r.sessions) : 0,
      bounceRate: r.completedCount > 0 ? Math.round((r.bounceCount / r.completedCount) * 1000) / 10 : 0,
      loginRatio: r.sessions > 0 ? Math.round((r.loginCount / r.sessions) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.visitors - a.visitors || b.sessions - a.sessions);
}

export function classifyReferrer(referrerDomain, utmSource, utmMedium) {
  if (utmSource || utmMedium) {
    if (utmMedium === "cpc" || utmMedium === "paid") return "캠페인";
    if (utmMedium === "social" || utmMedium === "social-media") return "소셜";
    return "캠페인";
  }
  if (!referrerDomain) return "직접 방문";
  const searchDomains = ["google.", "naver.", "bing.", "yahoo.", "daum.", "duckduckgo.", "baidu."];
  const socialDomains = ["facebook.", "twitter.", "instagram.", "linkedin.", "youtube.", "tiktok.", "x.com", "reddit."];
  if (searchDomains.some((d) => referrerDomain.includes(d))) return "검색";
  if (socialDomains.some((d) => referrerDomain.includes(d))) return "소셜";
  const hostname = typeof window !== "undefined" && window.location ? window.location.hostname : "";
  if (hostname && referrerDomain.includes(hostname)) return "내부 이동";
  return "외부 링크";
}

export function computeReferrerAnalytics(sessions, periodRange) {
  const map = new Map();
  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    if (t < periodRange.startMs || t >= periodRange.endMs) return;
    const channel = classifyReferrer(s.referrer_domain, s.utm_source, s.utm_medium);
    if (!map.has(channel)) map.set(channel, { channel, visitors: new Set(), sessions: 0, totalDuration: 0, bounceCount: 0, completedCount: 0 });
    const row = map.get(channel);
    row.visitors.add(s.user_id || s.visitor_key);
    row.sessions++;
    row.totalDuration += s.duration_seconds || 0;
    row.completedCount++;
    if ((s.page_view_count || 1) === 1 && (s.duration_seconds || 0) < 30) row.bounceCount++;
  });
  const channels = ["직접 방문", "검색", "소셜", "외부 링크", "캠페인", "내부 이동"];
  return channels
    .filter((c) => map.has(c))
    .map((c) => {
      const r = map.get(c);
      return {
        channel: c, visitors: r.visitors.size, sessions: r.sessions,
        avgDuration: r.sessions > 0 ? Math.round(r.totalDuration / r.sessions) : 0,
        bounceRate: r.completedCount > 0 ? Math.round((r.bounceCount / r.completedCount) * 1000) / 10 : 0,
      };
    });
}

export function computeCountryDevice(sessions, periodRange) {
  const countryMap = new Map();
  const deviceMap = {
    mobile: { visitors: new Set(), sessions: 0 },
    tablet: { visitors: new Set(), sessions: 0 },
    desktop: { visitors: new Set(), sessions: 0 },
    unknown: { visitors: new Set(), sessions: 0 },
  };
  const browserMap = new Map();
  const osMap = new Map();

  sessions.forEach((s) => {
    const t = new Date(s.started_at).getTime();
    if (t < periodRange.startMs || t >= periodRange.endMs) return;
    const key = s.user_id || s.visitor_key;

    const cc = s.country_code || "";
    if (!countryMap.has(cc)) countryMap.set(cc, { countryCode: cc, country: getCountryName(cc), visitors: new Set(), loginVisitors: new Set(), sessions: 0, totalDuration: 0 });
    const cr = countryMap.get(cc);
    cr.visitors.add(key);
    if (s.is_authenticated) cr.loginVisitors.add(key);
    cr.sessions++;
    cr.totalDuration += s.duration_seconds || 0;

    const dt = s.device_type || "unknown";
    if (deviceMap[dt]) { deviceMap[dt].visitors.add(key); deviceMap[dt].sessions++; }

    const br = s.browser_name || "Unknown";
    if (!browserMap.has(br)) browserMap.set(br, { name: br, visitors: new Set(), sessions: 0 });
    browserMap.get(br).visitors.add(key);
    browserMap.get(br).sessions++;

    const os = s.operating_system || "Unknown";
    if (!osMap.has(os)) osMap.set(os, { name: os, visitors: new Set(), sessions: 0 });
    osMap.get(os).visitors.add(key);
    osMap.get(os).sessions++;
  });

  return {
    countries: [...countryMap.values()].map((r) => ({
      country: r.country, visitors: r.visitors.size,
      loginVisitors: r.loginVisitors.size, sessions: r.sessions,
      avgDuration: r.sessions > 0 ? Math.round(r.totalDuration / r.sessions) : 0,
    })).sort((a, b) => b.visitors - a.visitors),
    devices: Object.entries(deviceMap).map(([k, v]) => ({
      type: k, visitors: v.visitors.size, sessions: v.sessions,
    })).filter((d) => d.sessions > 0),
    browsers: [...browserMap.values()].map((r) => ({ name: r.name, visitors: r.visitors.size, sessions: r.sessions })).sort((a, b) => b.visitors - a.visitors),
    os: [...osMap.values()].map((r) => ({ name: r.name, visitors: r.visitors.size, sessions: r.sessions })).sort((a, b) => b.visitors - a.visitors),
  };
}

export function computeFunnel(visitorSessions, learningSessions, tz) {
  const todayStr = toLocalDate(new Date().toISOString(), tz);
  const todayStart = new Date(`${todayStr}T00:00:00+09:00`).getTime();
  const todayEnd = todayStart + 24 * 3600 * 1000;

  const todayVisitors = visitorSessions.filter((s) => {
    const t = new Date(s.started_at).getTime();
    return t >= todayStart && t < todayEnd;
  });

  const step1 = todayVisitors.length;
  const step2 = todayVisitors.filter((s) => s.is_authenticated).length;
  const step3 = todayVisitors.filter((s) => {
    const p = s.entry_path || s.current_path || "";
    return p.startsWith("/games");
  }).length;

  const todayLearning = learningSessions.filter((s) => {
    const t = new Date(s.started_at).getTime();
    return t >= todayStart && t < todayEnd;
  });
  const step5 = todayLearning.filter((s) => s.completion_status === "completed").length;
  const step6 = todayLearning.length;

  return [
    { step: "방문", count: step1, tracked: true },
    { step: "로그인", count: step2, tracked: true },
    { step: "게임 페이지 진입", count: step3, tracked: true },
    { step: "게임 시작", count: 0, tracked: false },
    { step: "게임 완료", count: step5, tracked: true },
    { step: "학습 이력 저장", count: step6, tracked: true },
  ];
}

export function formatDuration(seconds) {
  if (!seconds || seconds < 1) return "0초";
  if (seconds < 60) return `${seconds}초`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return s > 0 ? `${m}분 ${s}초` : `${m}분`;
  const h = Math.floor(m / 60);
  const rm = m % 60;
  return rm > 0 ? `${h}시간 ${rm}분` : `${h}시간`;
}

export function maskEmail(email) {
  if (!email) return "";
  const [name, domain] = email.split("@");
  if (!domain) return email;
  const masked = name.length <= 2
    ? name[0] + "*".repeat(Math.max(1, name.length - 1))
    : name.slice(0, 2) + "*".repeat(Math.min(name.length - 2, 4));
  return `${masked}@${domain}`;
}

export function filterSessions(sessions, filters) {
  return sessions.filter((s) => {
    if (filters.auth === "login" && !s.is_authenticated) return false;
    if (filters.auth === "guest" && s.is_authenticated) return false;
    if (filters.role === "admin" && s.user_role !== "admin") return false;
    if (filters.role === "student" && s.user_role !== "user") return false;
    if (filters.country && filters.country !== "all" && (s.country_code || "") !== filters.country) return false;
    if (filters.device && filters.device !== "all" && s.device_type !== filters.device) return false;
    if (filters.page && filters.page !== "all") {
      const p = s.entry_path || s.current_path || "";
      if (!p.startsWith(filters.page)) return false;
    }
    if (filters.referrer && filters.referrer !== "all") {
      const ch = classifyReferrer(s.referrer_domain, s.utm_source, s.utm_medium);
      if (ch !== filters.referrer) return false;
    }
    return true;
  });
}