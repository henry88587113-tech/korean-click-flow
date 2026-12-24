/**
 * studyAlert.js — 🔔 초반 3주 이탈 방지: 미접속 1줄 알림 (순수 로직 · ₩0)
 *
 * 주 3회 약속 요일을 놓친 학생에게 보내는 한 줄 알림 문구를 만든다.
 * 실제 외부 발송(이메일·WhatsApp API)은 하지 않는다 — 관리자·학생 화면에서 [복사] · [메일 초안(mailto)]만 제공.
 */

export const ALERT_DAYS_KO = ["일", "월", "화", "수", "목", "금", "토"];
export const ALERT_DAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function formatStudyDays(days = [], lang = "ko") {
  const list = Array.isArray(days) ? days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  const names = lang === "ko" ? ALERT_DAYS_KO : ALERT_DAYS_EN;
  const sep = lang === "ko" ? "·" : "/";
  return [...new Set(list)].map((d) => names[d]).join(sep);
}

export const MISSED_ALERT_TEMPLATES = {
  ko: "안녕하세요 {name}님! 이번 주 약속한 학습 요일({days}) 중 {missed}일을 놓쳤어요. 오늘 15분 자동 코스로 다시 이어가요! {url}",
  en: "Hi {name}! You missed {missed} scheduled study day(s) this week ({days}). Jump back in with today's 15-min course: {url}",
};

export function fillAlertTemplate(template, vars = {}) {
  return String(template || "").replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

/** 한 줄 알림 문구 (지정 언어) */
export function buildMissedAlertLine({ name = "", days = [], missedDays = 0, lang = "ko", url = "" } = {}) {
  const key = lang === "en" ? "en" : "ko";
  const safeName = String(name || "").trim() || (key === "ko" ? "학생" : "there");
  return fillAlertTemplate(MISSED_ALERT_TEMPLATES[key], {
    name: safeName,
    days: formatStudyDays(days, key),
    missed: Math.max(0, Number(missedDays) || 0),
    url: String(url || "").trim(),
  }).replace(/\s+/g, " ").trim();
}

/** KO·EN 두 문장을 한 번에 — 복사 버튼용 */
export function buildMissedAlertLines({ name = "", days = [], missedDays = 0, url = "" } = {}) {
  return {
    ko: buildMissedAlertLine({ name, days, missedDays, lang: "ko", url }),
    en: buildMissedAlertLine({ name, days, missedDays, lang: "en", url }),
  };
}

/** 메일 초안 열기(mailto) 링크 — 실제 발송은 사용자가 메일 앱에서 직접 누른다 */
export function buildMailtoHref({ email = "", subject = "", body = "" } = {}) {
  const to = String(email || "").trim();
  const q = [];
  if (subject) q.push(`subject=${encodeURIComponent(String(subject))}`);
  if (body) q.push(`body=${encodeURIComponent(String(body))}`);
  return `mailto:${encodeURI(to)}${q.length ? `?${q.join("&")}` : ""}`;
}

/** 알림 대상 판정 — 이번 주 지나간 약속 요일을 1개 이상 놓친 학생(신호등 red) */
export function needsMissedAlert(week) {
  return !!(week && week.status === "red" && Array.isArray(week.missed) && week.missed.length > 0);
}
