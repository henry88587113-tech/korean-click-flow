/**
 * 회원가입 전환 Attribution 순수 집계 유틸 — 가짜 데이터 없이
 * VisitorSession / UserSignupAttribution / AttributionEvent 레코드만 사용.
 */

export const FEATURED_CAMPAIGNS = ["test01_malmoonclick_50k", "test01_battlelingo_50k"];

export const SIGNUP_SOURCE_LABELS = {
  meta: "Meta",
  google: "Google",
  naver: "Naver",
  tiktok: "TikTok",
  youtube: "YouTube",
  other_ads: "기타 광고",
  direct: "직접/기타",
};

export function signupSourceLabel(code) {
  if (!code) return "-";
  return SIGNUP_SOURCE_LABELS[code] || code;
}

export function deviceLabel(device) {
  return { mobile: "모바일", tablet: "태블릿", desktop: "데스크톱" }[device] || (device || "-");
}

export function isMetaSource(src) {
  const s = String(src || "").toLowerCase().trim();
  if (!s) return false;
  return (
    s === "meta" ||
    s === "fb" ||
    s === "ig" ||
    s.includes("facebook") ||
    s.includes("instagram") ||
    s.includes("meta")
  );
}

function inRange(ms, periodRange) {
  return ms >= periodRange.startMs && ms < periodRange.endMs;
}

function pct(part, total) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : null;
}

/**
 * 광고 유입 → 회원가입 전환 통계 (기간 필터 적용).
 * - 광고 방문자: UTM(utm_source)이 있는 방문자(고유 visitor_key)
 * - Meta 방문자: utm_source가 Meta계(meta/facebook/instagram)인 방문자
 * - 신규가입자: UserSignupAttribution 기록(signup_at 기준 기간 필터)
 */
export function computeAdConversionStats(sessions, attributions, periodRange) {
  const adKeys = new Set();
  const metaKeys = new Set();
  (sessions || []).forEach((s) => {
    if (!inRange(new Date(s.started_at || "").getTime(), periodRange)) return;
    const src = String(s.utm_source || "").trim();
    if (!src) return;
    adKeys.add(s.visitor_key);
    if (isMetaSource(src)) metaKeys.add(s.visitor_key);
  });

  const signups = (attributions || []).filter((a) =>
    inRange(new Date(a.signup_at || "").getTime(), periodRange),
  );
  const adSignups = signups.filter((a) => String(a.first_utm_source || "").trim() !== "");
  const metaSignups = signups.filter(
    (a) => a.signup_source === "meta" || isMetaSource(a.first_utm_source),
  );

  return {
    adVisitors: adKeys.size,
    metaVisitors: metaKeys.size,
    totalSignups: signups.length,
    adSignups: adSignups.length,
    metaSignups: metaSignups.length,
    adConversionRate: pct(adSignups.length, adKeys.size),
    metaConversionRate: pct(metaSignups.length, metaKeys.size),
  };
}

/**
 * 캠페인별 광고 전환 퍼널 (기간 필터 적용).
 * Visitors: 캠페인 UTM으로 유입된 고유 방문자(VisitorSession)
 * Game Starts / Completes / Signup Page Views / Clicks / Submits: AttributionEvent(고유 visitor_key).
 *   이벤트 레코드의 캠페인 UTM이 비어 있으면 같은 visitor_key의 VisitorSession 캠페인으로
 *   조인해 집계한다(직접 방문 이력이 있는 재방문자의 최초 유입 캡처 누락 보정).
 * Signups: UserSignupAttribution(해당 캠페인 최초 유입 가입자, 회원 ID 기준 unique)
 */
export function computeCampaignFunnel(sessions, events, attributions, periodRange) {
  const visitorsMap = new Map();
  const campaignByVisitorKey = new Map();
  (sessions || []).forEach((s) => {
    if (!inRange(new Date(s.started_at || "").getTime(), periodRange)) return;
    const c = String(s.utm_campaign || "").trim();
    if (!c) return;
    if (!visitorsMap.has(c)) visitorsMap.set(c, new Set());
    visitorsMap.get(c).add(s.visitor_key);
    if (!campaignByVisitorKey.has(s.visitor_key)) campaignByVisitorKey.set(s.visitor_key, c);
  });

  const eventTypes = [
    "game_start",
    "game_complete",
    "signup_page_view",
    "signup_click",
    "signup_submit",
  ];
  const eventMaps = Object.fromEntries(eventTypes.map((t) => [t, new Map()]));
  (events || []).forEach((e) => {
    if (!inRange(new Date(e.created_at || e.created_date || "").getTime(), periodRange)) return;
    // 이벤트 자체 UTM이 비어 있으면 같은 방문자의 세션 캠페인으로 보정 집계
    const c = String(e.utm_campaign || "").trim() || campaignByVisitorKey.get(e.visitor_key) || "";
    if (!c) return;
    const m = eventMaps[e.event_type];
    if (!m) return;
    if (!m.has(c)) m.set(c, new Set());
    m.get(c).add(e.visitor_key);
  });

  // Signups는 회원 ID(owner_user_id) 기준 unique로 계산한다.
  // UserSignupAttribution은 회원당 1레코드가 보장되지만, 회원 ID Set으로
  // 한 번 더 중복 제거해 signup_complete 이벤트와의 이중 집계 가능성을 원천 차단한다.
  const signupIdsByCampaign = new Map();
  (attributions || []).forEach((a) => {
    if (!inRange(new Date(a.signup_at || "").getTime(), periodRange)) return;
    const c = String(a.first_utm_campaign || "").trim();
    if (!c) return;
    const uid = String(a.owner_user_id || "");
    if (!uid) return;
    if (!signupIdsByCampaign.has(c)) signupIdsByCampaign.set(c, new Set());
    signupIdsByCampaign.get(c).add(uid);
  });

  const campaigns = new Set([
    ...visitorsMap.keys(),
    ...eventTypes.flatMap((t) => [...eventMaps[t].keys()]),
    ...signupIdsByCampaign.keys(),
  ]);

  const rows = [...campaigns].map((c) => {
    const visitors = visitorsMap.get(c)?.size || 0;
    const gameStarts = eventMaps.game_start.get(c)?.size || 0;
    const gameCompletes = eventMaps.game_complete.get(c)?.size || 0;
    const signupPageViews = eventMaps.signup_page_view.get(c)?.size || 0;
    const signupClicks = eventMaps.signup_click.get(c)?.size || 0;
    const signupSubmits = eventMaps.signup_submit.get(c)?.size || 0;
    const signups = signupIdsByCampaign.get(c)?.size || 0;
    return {
      campaign: c,
      visitors,
      gameStarts,
      gameCompletes,
      signupPageViews,
      signupClicks,
      signupSubmits,
      signups,
      visitorToGame: pct(gameStarts, visitors),
      gameToComplete: pct(gameCompletes, gameStarts),
      completeToSignupClick: pct(signupClicks, gameCompletes),
      signupClickToSignupComplete: pct(signups, signupClicks),
      visitorToSignup: pct(signups, visitors),
    };
  });

  rows.sort((a, b) => {
    const ai = FEATURED_CAMPAIGNS.indexOf(a.campaign);
    const bi = FEATURED_CAMPAIGNS.indexOf(b.campaign);
    if (ai !== -1 || bi !== -1) {
      const av = ai === -1 ? 99 : ai;
      const bv = bi === -1 ? 99 : bi;
      if (av !== bv) return av - bv;
    }
    return b.visitors - a.visitors;
  });

  return rows;
}